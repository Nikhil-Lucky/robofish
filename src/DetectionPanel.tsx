import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { SIZE } from './detection'
import type { Scan, DetectorModel } from './detection'
import { matchWaste, isFresh } from './visionNavigation'
import type { VisionFrame, VisionEvidence } from './visionNavigation'

type Props = { source: RefObject<HTMLCanvasElement | null>; live: boolean; frame: RefObject<VisionFrame | null>; onEvidence: (value: VisionEvidence | null)=>void; onCameraDemand: (enabled:boolean)=>void }
type Status = 'Off'|'Loading'|'Ready'|'Scanning'|'Error'
export default function DetectionPanel({source,live,frame,onEvidence,onCameraDemand}:Props) {
  const [model,setModel]=useState<DetectorModel>('coco')
  const [enabled,setEnabled]=useState(false)
  const [status,setStatus]=useState<Status>('Off')
  const [error,setError]=useState('')
  const [threshold,setThreshold]=useState(25)
  const [matched,setMatched]=useState(0)
  const [scan,setScan]=useState<Scan|null>(null)
  const [photo,setPhoto]=useState<HTMLImageElement|null>(null)
  const [photoName,setPhotoName]=useState('')
  const output=useRef<HTMLCanvasElement>(null)
  const options=useRef({live,threshold,photo})
  useEffect(()=>{options.current={live,threshold,photo}},[live,threshold,photo])
  useEffect(()=>{onCameraDemand(enabled && !photo);return ()=>onCameraDemand(false)},[enabled,photo,onCameraDemand])
  useEffect(()=>{
    if(!enabled) return
    const worker=new Worker(new URL('./detector.worker.ts',import.meta.url),{type:'module'})
    const snapshot=document.createElement('canvas'), input=document.createElement('canvas')
    input.width=input.height=SIZE
    const ctx=input.getContext('2d',{willReadFrequently:true}), snap=snapshot.getContext('2d')
    let ready=false,busy=false,failed=false,alive=true
    let pendingFrame: VisionFrame | null = null
    let lastPhoto: HTMLImageElement|null=null, lastThreshold=-1
    const fail=(message:string)=>{if(!alive)return;failed=true;busy=false;onEvidence(null);setMatched(0);setStatus('Error');setError(message)}
    worker.onerror=e=>fail(e.message||'AI worker failed to load')
    worker.onmessage=(event:MessageEvent<{kind:string;message?:string}&Scan>)=>{
      if(!alive)return
      const result=event.data
      if(result.kind==='ready'){ready=true;setStatus('Ready');return}
      if(result.kind==='error'){fail(result.message||'Model inference failed');return}
      if(result.kind!=='result')return
      busy=false
      const captured=pendingFrame
      pendingFrame=null
      const current=options.current
      if (current.photo!==lastPhoto || current.threshold!==lastThreshold) return
      const latest=frame.current
      const matches=model==='coco' && captured && latest && !current.photo && current.live && isFresh(captured,performance.now(),latest.reset,latest.epoch)
        ? matchWaste(result.detections,captured,snapshot.width,snapshot.height) : []
      setMatched(matches.length)
      onEvidence(captured && matches.length ? {frame:captured,matches} : null)
      const canvas=output.current
      if(canvas){canvas.width=snapshot.width;canvas.height=snapshot.height;const c=canvas.getContext('2d');if(c){c.drawImage(snapshot,0,0);const font=Math.max(12,canvas.width/45);c.font=`600 ${font}px system-ui`;c.lineWidth=Math.max(2,canvas.width/300);for(const d of result.detections){c.strokeStyle=d.candidate?'#66f2b1':'#73cafa';c.strokeRect(d.x,d.y,d.w,d.h);const text=`${d.label} ${Math.round(d.score*100)}%`;const y=Math.max(0,d.y-font-5);c.fillStyle='#08232d';c.fillRect(d.x,y,Math.min(canvas.width-d.x,c.measureText(text).width+8),font+5);c.fillStyle='#e6fff4';c.fillText(text,d.x+4,y+font)}}}
      setScan({detections:result.detections,ms:result.ms});setStatus('Ready')
    }
    worker.postMessage({kind:'init',model})
    const timer=window.setInterval(()=>{
      const current=options.current
      const image=current.photo||source.current
      // No new inference work while the page is hidden; resume on the next tick.
      if(document.hidden||!ready||busy||failed||!ctx||!snap||!image||(!current.photo&&!current.live))return
      if(current.photo && current.photo===lastPhoto && current.threshold===lastThreshold)return
      try {
        const w=image.width,h=image.height
        if(!w||!h)return
        const ratio=Math.min(1,960/Math.max(w,h));snapshot.width=Math.max(1,Math.round(w*ratio));snapshot.height=Math.max(1,Math.round(h*ratio));snap.drawImage(image,0,0,snapshot.width,snapshot.height)
        const scale=Math.min(SIZE/snapshot.width,SIZE/snapshot.height)
        ctx.fillStyle='rgb(114,114,114)';ctx.fillRect(0,0,SIZE,SIZE);ctx.drawImage(snapshot,0,0,Math.floor(snapshot.width*scale),Math.floor(snapshot.height*scale))
        const rgba=ctx.getImageData(0,0,SIZE,SIZE).data, area=SIZE*SIZE, pixels=new Float32Array(area*3)
        for(let i=0;i<area;i++){pixels[i]=rgba[i*4+2];pixels[i+area]=rgba[i*4+1];pixels[i+area*2]=rgba[i*4]}
        pendingFrame=current.photo ? null : frame.current;busy=true;lastPhoto=current.photo;lastThreshold=current.threshold;setStatus('Scanning');worker.postMessage({kind:'scan',pixels,width:snapshot.width,height:snapshot.height,threshold:current.threshold/100},[pixels.buffer])
      }catch(e){fail(e instanceof Error?e.message:String(e))}
    },750)
    return()=>{alive=false;window.clearInterval(timer);worker.terminate();onEvidence(null)}
  },[enabled,source,frame,onEvidence,model])
  function toggle(){setEnabled(v=>!v);setStatus(enabled?'Off':'Loading');setError('');setScan(null);setMatched(0);onEvidence(null)}
  function loadPhoto(file:File|undefined){if(!file)return;const url=URL.createObjectURL(file);const image=new Image();image.onload=()=>{URL.revokeObjectURL(url);setPhoto(image);setPhotoName(file.name);setScan(null);setMatched(0);onEvidence(null)};image.onerror=()=>{URL.revokeObjectURL(url);setError('Unable to open image')};image.src=url}
  return <section className="panel detection-panel">
    <div className="panel-head"><h2>AI object detection</h2><span className={`status ${status==='Ready'||status==='Scanning'?'active':status==='Error'?'warning':''}`}><i/>{status}</span></div>
    <div className="control-body detection-body">
      <div className="detection-model"><strong>YOLOX Nano</strong><span>{model==='coco'?'COCO - browser inference':'Custom marine debris - evaluation mode'}</span></div>
      <div className="vision-tabs" role="group" aria-label="Detector model">
        <button disabled={enabled} aria-pressed={model==='coco'} onClick={()=>{setModel('coco');setError('')}}>COCO</button>
        <button disabled={enabled} aria-pressed={model==='marine'} onClick={()=>{setModel('marine');setError('')}}>Underwater</button>
      </div>
      <div className="detection-preview" hidden={!scan}><canvas ref={output} aria-label="Latest AI-annotated frame"/></div>
      {scan&&<><div className="detection-metrics"><div><span>Objects</span><strong>{scan.detections.length}</strong></div><div><span>Waste candidates</span><strong>{scan.detections.filter(d=>d.candidate).length}</strong></div><div><span>Inference</span><strong>{Math.round(scan.ms)} ms</strong></div></div><div className="detection-results">{scan.detections.length===0?<p className="hint">No objects above confidence threshold.</p>:scan.detections.map((d,i)=><div key={i}><span>{d.label}{d.candidate?' · candidate':''}</span><strong>{Math.round(d.score*100)}%</strong></div>)}</div></>}
      <div className="nav-target"><span>Latest frame · navigation matches</span><strong>{matched}</strong></div>
      <label htmlFor="ai-confidence">Confidence threshold <strong>{threshold}%</strong></label><input id="ai-confidence" type="range" min="10" max="90" step="5" value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/>
      <button className="vision-reset" onClick={toggle}>{enabled?'Stop detection':'Start detection'}</button>
      <div className="detection-source"><label className="photo-upload">Test with image<input type="file" accept="image/*" onChange={e=>{loadPhoto(e.target.files?.[0]);e.target.value=''}}/></label><button className="vision-reset" disabled={!photo} onClick={()=>{setPhoto(null);setPhotoName('');setScan(null);setMatched(0);onEvidence(null)}}>Live camera</button></div>
      <p className="hint detection-source-name">Source: {photoName||'Enhanced camera'}{!photo&&!live?' (paused)':''}</p>
      {error&&<p className="detection-error" role="alert">{error}</p>}
      <p className="hint">{model==='coco'?'COCO model. Only matched bottle detections from the forward camera can seed YOLO-assisted navigation. Test images never control RoboFish.':'Custom model requires public/models/robofish_marine.onnx from the training pipeline. Evaluation only; sensor-guided navigation remains available.'}</p>
    </div>
  </section>
}
