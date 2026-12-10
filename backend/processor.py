"""Actual CPU image processing and optional pretrained YOLOX Nano inference."""
import base64
import binascii
import os
from pathlib import Path
from threading import Lock
from time import perf_counter

import cv2
import numpy as np

SIZE = 416
LABELS = 'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(',')
CANDIDATES = {'bottle','cup','wine glass','fork','knife','spoon','bowl','handbag','toothbrush'}
MODEL_PATH = Path(os.environ.get('ROBOFISH_MODEL', Path(__file__).resolve().parents[1] / 'public/models/yolox_nano.onnx'))
_lock = Lock()
_session = None
_failure = None
cv2.setNumThreads(1)


def model_status():
    return 'ready' if _session is not None else 'error' if _failure else 'available' if MODEL_PATH.is_file() else 'missing'


def decode_frame(encoded):
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError('Invalid base64 frame') from exc
    if len(raw) > 350_000 or not raw.startswith(b'\xff\xd8'):
        raise ValueError('Expected a JPEG of at most 350 KB')
    # Read JPEG dimensions before decoding to bound allocation.
    i = 2
    while i + 4 <= len(raw):
        if raw[i] != 255:
            raise ValueError('Invalid JPEG header')
        while i < len(raw) and raw[i] == 255:
            i += 1
        if i >= len(raw): break
        marker = raw[i]; i += 1
        if marker in (0xd8, 0xd9, 0xda): break
        if marker == 1 or 0xd0 <= marker <= 0xd7: continue
        if i + 2 > len(raw): break
        length = int.from_bytes(raw[i:i+2], 'big')
        if length < 2 or i + length > len(raw): break
        if marker in (0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf):
            if length < 8: break
            height = int.from_bytes(raw[i+3:i+5], 'big')
            width = int.from_bytes(raw[i+5:i+7], 'big')
            if not (1 <= width <= 1280 and 1 <= height <= 720): raise ValueError('Frame dimensions exceed 1280 × 720')
            frame = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
            if frame is None or frame.shape[:2] != (height,width): raise ValueError('Invalid JPEG image')
            return frame
        i += length
    raise ValueError('JPEG dimensions unavailable')


def enhance(frame):
    # Preserve fine reef texture: blend mild local contrast into luminance,
    # rather than median filtering away small features on every frame.
    lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
    luminance = lab[:,:,0]
    contrast = cv2.createCLAHE(clipLimit=1.6,tileGridSize=(8,8)).apply(luminance)
    mixed = cv2.addWeighted(luminance, .65, contrast, .35, 0)
    soft = cv2.GaussianBlur(mixed, (3,3), .7)
    lab[:,:,0] = cv2.addWeighted(mixed, 1.15, soft, -.15, 0)
    return cv2.cvtColor(lab,cv2.COLOR_LAB2BGR)


def edge_energy(frame):
    return float(cv2.Laplacian(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY),cv2.CV_64F).var())


def decode_yolox(output, width, height, threshold=.25):
    rows = np.asarray(output).reshape(-1,85)
    if rows.shape != (3549,85): raise ValueError('Unexpected YOLOX Nano output shape')
    grid, strides = [], []
    for s in (8,16,32):
        yy,xx = np.meshgrid(np.arange(SIZE//s),np.arange(SIZE//s),indexing='ij')
        grid.append(np.stack((xx,yy),axis=-1).reshape(-1,2)); strides.extend([s]*(SIZE//s)**2)
    stride=np.asarray(strides)[:,None]
    cls=np.argmax(rows[:,5:],axis=1); scores=rows[:,4]*rows[np.arange(len(rows)),5+cls]
    valid=np.isfinite(scores)&(scores>=threshold)&np.isfinite(rows[:,:4]).all(axis=1)
    scale=min(SIZE/width,SIZE/height)
    centers=(rows[:,:2]+np.concatenate(grid))*stride
    sizes=np.exp(np.clip(rows[:,2:4],-20,15))*stride
    a=np.clip((centers-sizes/2)/scale,0,[width,height]); b=np.clip((centers+sizes/2)/scale,0,[width,height])
    boxes=np.concatenate((a,b-a),axis=1)
    selected=[]
    for c in np.unique(cls[valid]):
        ids=np.where(valid&(cls==c)&(boxes[:,2]>1)&(boxes[:,3]>1))[0]
        if len(ids)==0: continue
        keep=cv2.dnn.NMSBoxes(boxes[ids].tolist(),scores[ids].tolist(),float(threshold),.45)
        for k in np.asarray(keep).reshape(-1):
            j=ids[int(k)]; x,y,w,h=boxes[j]; label=LABELS[int(c)]
            selected.append(dict(x=float(x),y=float(y),w=float(w),h=float(h),label=label,score=round(float(scores[j]),4),candidate=label in CANDIDATES))
    return sorted(selected,key=lambda d:d['score'],reverse=True)[:30]


def infer(frame):
    global _session,_failure
    if not MODEL_PATH.is_file(): return 'missing',[],0.0
    with _lock:
        if _failure: return 'error',[],0.0
        if _session is None:
            try:
                import onnxruntime as ort
                options=ort.SessionOptions(); options.intra_op_num_threads=1; options.inter_op_num_threads=1
                _session=ort.InferenceSession(str(MODEL_PATH),sess_options=options,providers=['CPUExecutionProvider'])
            except Exception:
                _failure=True
                return 'error',[],0.0
        h,w=frame.shape[:2]; scale=min(SIZE/w,SIZE/h)
        padded=np.full((SIZE,SIZE,3),114,dtype=np.uint8)
        resized=cv2.resize(frame,(max(1,int(w*scale)),max(1,int(h*scale))))
        padded[:resized.shape[0],:resized.shape[1]]=resized
        tensor=np.ascontiguousarray(padded.transpose(2,0,1)[None],dtype=np.float32)
        start=perf_counter()
        try:
            output=_session.run(None,{_session.get_inputs()[0].name:tensor})[0]
            return 'ready',decode_yolox(output,w,h),round((perf_counter()-start)*1000,2)
        except Exception:
            _failure=True; _session=None
            return 'error',[],0.0


def process_image(encoded):
    start=perf_counter(); raw=decode_frame(encoded); enhanced=enhance(raw)
    before=edge_energy(raw); after=edge_energy(enhanced)
    image_ms=round((perf_counter()-start)*1000,2)
    infer_start=perf_counter()
    state,detections,inference_ms=infer(enhanced)
    inference_pipeline_ms=round((perf_counter()-infer_start)*1000,2)
    preview_start=perf_counter()
    preview_jpeg=None
    # Retain original dimensions for matching scene annotations. Reduce JPEG
    # quality only when a high-detail image exceeds the response budget.
    for quality in (94,88,80,72,55,40,25):
        ok, preview=cv2.imencode('.jpg',enhanced,[cv2.IMWRITE_JPEG_QUALITY,quality])
        if ok and preview.nbytes<=350_000:
            preview_jpeg=base64.b64encode(preview).decode('ascii')
            break
    preview_ms=round((perf_counter()-preview_start)*1000,2)
    return dict(preview_jpeg=preview_jpeg,preview_ms=preview_ms,inference_pipeline_ms=inference_pipeline_ms,width=int(raw.shape[1]),height=int(raw.shape[0]),raw_edge_energy=round(before,2),enhanced_edge_energy=round(after,2),image_ms=image_ms,model_status=state,inference_ms=inference_ms,detections=detections)
