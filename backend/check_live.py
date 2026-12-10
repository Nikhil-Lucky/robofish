"""Smoke test the running HTTP service, including actual returned JPEG and timings."""
import argparse
import base64
import json
from urllib.request import Request, urlopen
import cv2
import numpy as np


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:8000')
    parser.add_argument('--require-model', action='store_true')
    args=parser.parse_args()
    url=args.url.rstrip('/')
    headers={'Origin':'https://robofish.vercel.app'} if url.startswith('https://') else {}
    def fetch(path, data=None):
        h=dict(headers)
        if data is not None: h['Content-Type']='application/json'
        with urlopen(Request(url+path,data=json.dumps(data).encode() if data is not None else None,headers=h),timeout=100) as response:
            return json.load(response)
    health=fetch('/health')
    if health.get('api_version')!='1.5': raise SystemExit('Wrong Python API version. Stop the old server and restart/redeploy Update 39.')
    frame=np.zeros((360,640,3),np.uint8); frame[:,320:]=(80,150,200)
    ok,jpeg=cv2.imencode('.jpg',frame)
    if not ok: raise SystemExit('Test frame encoding failed')
    result=fetch('/analyze',dict(environment='ocean',seconds=1,depth=9.2,speed=0,collected=0,total=48,battery=100,hull=100,nearby=0,closing_speed=0,frame=base64.b64encode(jpeg).decode('ascii')))
    image=result.get('image') or {}
    if result.get('api_version')!='1.5' or not image.get('preview_jpeg'): raise SystemExit('Backend did not return an actual OpenCV preview')
    preview=cv2.imdecode(np.frombuffer(base64.b64decode(image['preview_jpeg']),np.uint8),cv2.IMREAD_COLOR)
    if preview is None or preview.shape!=frame.shape: raise SystemExit('Preview dimensions invalid')
    if not result.get('stages') or any(s.get('duration_ms') is None for s in result['stages']): raise SystemExit('Stage durations missing')
    if args.require_model and image.get('model_status')!='ready': raise SystemExit('YOLOX not ready: '+str(image.get('model_status')))
    print(f"PASS HTTP API {result['api_version']} | actual OpenCV JPEG {preview.shape[1]}x{preview.shape[0]} | {len(result['stages'])} measured stages | YOLOX {image.get('model_status')}")

if __name__=='__main__': main()
