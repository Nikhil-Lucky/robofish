import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Telemetry } from './ocean'
import type { EnvironmentId } from './environments'
import './backend-layout.css'
import { annotationColor } from './sceneAnnotations'
import type { SceneAnnotation, SceneAnnotationFrame } from './sceneAnnotations'

type Props = { telemetry: Telemetry; environment: EnvironmentId; total: number; camera: RefObject<HTMLCanvasElement | null>; cameraLive: boolean; frameAt:RefObject<number>; visible:boolean; sceneAnnotations:RefObject<SceneAnnotationFrame | null>; onCameraDemand:(enabled:boolean)=>void }
type Detection = { x:number; y:number; w:number; h:number; label:string; score:number; candidate:boolean }
type Stage = { name:string; detail:string; elapsed_ms:number; duration_ms?:number; outcome?:string }
type Analysis = { api_version?:string; request_id:string; timestamp:string; elapsed_ms:number; risk:string; advisory:string; completion:number; items_per_minute:number; model_status:string; runtime?:{python:string;opencv:string;device:string}; water?:{ph:number|null;turbidity:number|null;temperature:number|null;oxygen:number|null}; image:null|{width:number;height:number;image_ms:number;inference_ms:number;model_status:string;detections:Detection[];preview_jpeg?:string|null;preview_ms?:number;inference_pipeline_ms?:number;raw_edge_energy:number;enhanced_edge_energy:number}; stages:Stage[] }
type Event = { id:number; time:number; message:string; failed:boolean }
type Exchange = { roundTrip:number; bytes:number; responseBytes:number; status:number; input:Omit<ReturnType<typeof reading>,'frame'>; sentFrame:boolean; annotations:SceneAnnotation[] }
const configured = (import.meta.env.VITE_ROBOFISH_API_URL as string | undefined)?.trim().replace(/\/+$/, '')
const endpoint = import.meta.env.DEV ? '/robofish-api' : configured?.startsWith('https://') ? configured : ''
const remote = !import.meta.env.DEV && Boolean(endpoint)
const interval = remote ? 8000 : 4000
const previewInterval = remote ? 4000 : 1000

// Keep the original 640 × 360 pixels and stay within the Python JPEG limit.
function encodeCameraFrame(canvas:HTMLCanvasElement) {
  for(const quality of [.94,.88,.80,.65]) {
    const encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1]
    if(encoded && encoded.length <= 466664)return encoded
  }
  return undefined
}

function reading({telemetry:t,environment,total,camera,cameraLive,frameAt}:Props) {
  const w=t.waterSamples?.at(-1), threat=t.threat
  const canvas=camera.current
  const frame=cameraLive && performance.now()-frameAt.current < 2500 && canvas && canvas.width>0 && canvas.height>0 ? encodeCameraFrame(canvas) : undefined
  return {environment,seconds:t.missionSeconds??0,depth:t.depth,speed:Math.max(0,t.speed),collected:t.collection?.collected.length??0,total,battery:Math.max(0,Math.min(100,t.power?.percent??100)),hull:Math.max(0,Math.min(100,threat?.health??100)),nearest:threat?.nearest??null,closing_speed:threat?.approachSpeed??0,impact_seconds:threat?.impactSeconds??null,nearby:threat?.nearby??0,ph:w?.ph??null,turbidity:w?.turbidity??null,temperature:w?.temperature??null,oxygen:w?.oxygen??null,frame}
}

const format = (n:number|null|undefined, digits=1) => n == null || !Number.isFinite(n) ? '-' : n.toFixed(digits)
const milliseconds = (n:number|null|undefined) => n == null ? '-' : `${format(n)} ms`

export default function PythonBackendPanel(props:Props) {
  const latest=useRef(props)
  useEffect(()=>{latest.current=props},[props])
  const enabled=true
  const {onCameraDemand,visible}=props
  useEffect(()=>{onCameraDemand(enabled && Boolean(endpoint));return ()=>onCameraDemand(false)},[enabled,onCameraDemand])
  const [result,setResult]=useState<Analysis|null>(null)
  const [exchange,setExchange]=useState<Exchange|null>(null)
  const [status,setStatus]=useState(remote?'Connecting / waking backend':'Connecting')
  const [error,setError]=useState('')
  const [pending,setPending]=useState(false)
  const [events,setEvents]=useState<Event[]>([])
  const [counts,setCounts]=useState({success:0,failed:0})
  const eventId=useRef(0)
  const monitorRef=useRef<HTMLElement>(null)
  const monitorOnscreen=useRef(false)
  useEffect(()=>{
    monitorOnscreen.current=false
    const node=monitorRef.current
    if(!visible || !node)return
    if(typeof IntersectionObserver==='undefined'){monitorOnscreen.current=true;return}
    const observer=new IntersectionObserver(([entry])=>{monitorOnscreen.current=entry.isIntersecting},{rootMargin:'100px 0px',threshold:0})
    observer.observe(node)
    return ()=>{observer.disconnect();monitorOnscreen.current=false}
  },[visible])
  useEffect(()=>{
    if(!enabled||!endpoint)return
    let stopped=false, timer:ReturnType<typeof setTimeout>|undefined, controller:AbortController|undefined
    function log(message:string,failed=false){
      const event={id:++eventId.current,time:Date.now(),message,failed}
      setEvents(old=>[event,...old].slice(0,24))
    }
    async function tick(){
      if(stopped)return
      if(document.hidden){timer=setTimeout(tick,interval);return}
      controller=new AbortController()
      const timeout=setTimeout(()=>controller?.abort(),remote?90000:20000)
      setPending(true)
      const started=performance.now()
      let retryDelay=monitorOnscreen.current?previewInterval:interval
      try{
        const {frame,...input}=reading(latest.current)
        const annotations=frame ? [...(latest.current.sceneAnnotations.current?.objects??[])] : []
        const body=JSON.stringify({...input,frame})
        const bytes=new TextEncoder().encode(body).byteLength
        const response=await fetch(`${endpoint}/analyze`,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:controller.signal})
        if(!response.ok)throw new Error(`HTTP ${response.status}${response.status===429||response.status===503?' · service busy':''}`)
        const raw=await response.text()
        const payload=JSON.parse(raw) as Analysis
        if(!payload.request_id||!Array.isArray(payload.stages)||!Number.isFinite(payload.elapsed_ms))throw new Error('Invalid backend response')
        if(!stopped){
          const roundTrip=performance.now()-started
          setResult(payload);setExchange({roundTrip,bytes,responseBytes:new TextEncoder().encode(raw).byteLength,status:response.status,input,sentFrame:Boolean(frame),annotations})
          setCounts(old=>({...old,success:old.success+1}));setStatus('Connected');setError('')
          log(`POST /analyze · HTTP ${response.status} · ${format(roundTrip)} ms client round trip · ${payload.risk} risk`)
        }
      }catch(e){retryDelay=remote?15000:interval;if(!stopped){const message=e instanceof Error?e.message:'Connection failed';setStatus('Unavailable');setError(message);setCounts(old=>({...old,failed:old.failed+1}));log(`POST /analyze failed · ${message}`,true)}}
      finally{clearTimeout(timeout);if(!stopped){setPending(false);timer=setTimeout(tick,document.hidden?interval:retryDelay)}}
    }
    timer=setTimeout(tick,200)
    return ()=>{stopped=true;controller?.abort();if(timer)clearTimeout(timer)}
  },[enabled])
  const state=!endpoint?'Not configured':enabled?status:'Standby'
  const image=result?.image
  const inferenceReady=image?.model_status==='ready'
  const preview=image?.preview_jpeg
  const outdated=Boolean(result && ((image && !('preview_jpeg' in image)) || result.stages.some(stage=>stage.duration_ms==null)))
  const source=exchange?.input
  if(!visible)return null
  return <section ref={monitorRef} className="panel control python-backend-panel python-monitor" aria-label="Live Python system monitor">
    <div className="panel-head python-monitor-heading"><div><h2>Live Python system monitor</h2><p className="hint">FastAPI · OpenCV · YOLOX Nano · ONNX Runtime CPU</p></div><span className={`status ${enabled&&state==='Connected'?'active':''}`}><i/>{state}{enabled&&pending?' · Processing':''}</span></div>
    <div className="control-body backend-body">
      <div className="python-monitor-actions"><span className="status"><i/>Automatic processing</span><span className="hint">{result?`Last response ${new Date(result.timestamp).toLocaleTimeString()}${status!=='Connected'?' · retained result':''}`:'Awaiting first response'}</span></div>
      {error&&<p className="hint backend-error" role="status">{error}. Check the Python service. A free hosted service may be waking up; automatic retry is enabled. Browser control remains available.</p>}
      {outdated&&<p className="hint backend-error" role="status">Older Python API response detected. Restart the local Python server or redeploy the Render service to enable the processed camera and stage timings.</p>}
      {result&&!outdated&&result.api_version!=='1.5'&&<p className="hint backend-error" role="status">Camera quality update requires Python API 1.5. Restart the local service or check the Render deployment.</p>}
      <div className="backend-metrics python-monitor-metrics">
        <div><span>API processing</span><strong>{milliseconds(result?.elapsed_ms)}</strong></div>
        <div><span>Client round trip</span><strong>{milliseconds(exchange?.roundTrip)}</strong></div>
        <div><span>Python YOLOX</span><strong>{result?.model_status??'-'}</strong></div>
        <div><span>Risk assessment</span><strong>{result?.risk??'-'}</strong></div>
        <div><span>Raw YOLO predictions</span><strong>{inferenceReady?image.detections.length:'-'}</strong></div>
        <div><span>Successful / failed requests</span><strong>{counts.success} / {counts.failed}</strong></div>
      </div>
      {result && <><div className="python-monitor-grid">
        <article className="python-monitor-card">
          <h3>Python processed camera</h3>
          <p className="hint">Sampled frames · simulated scene labels · not a live video stream</p>
          <div className={`python-preview${preview?'':' is-empty'}`} style={{aspectRatio:image?`${image.width} / ${image.height}`:'16 / 9'}}>
            {preview&&image?<><img src={`data:image/jpeg;base64,${preview}`} alt="Actual OpenCV processed virtual camera frame"/><svg viewBox="0 0 640 360" aria-hidden="true">{(exchange?.annotations??[]).map((d,i)=><g key={i}><rect x={d.x*640} y={d.y*360} width={d.w*640} height={d.h*360} fill="none" stroke={annotationColor(d.kind)} strokeWidth="1.5" vectorEffect="non-scaling-stroke"/><text x={d.x*640+2} y={Math.max(12,d.y*360-4)}>{d.label}</text></g>)}</svg></>:<span>{image?(outdated?'Python preview requires the updated backend.':'Python did not return a preview for this frame.'):result?'No camera frame in this response.':'Awaiting automatic Python camera processing.'}</span>}
          </div>
          {preview&&image&&<p className="hint python-frame-caption">{image.width} × {image.height} · {result?.timestamp?new Date(result.timestamp).toLocaleTimeString():''} · {status==='Connected'?'Latest processed snapshot':'Last successful snapshot'}</p>}
          <div className="backend-metrics python-image-metrics"><div><span>OpenCV processing</span><strong>{milliseconds(image?.image_ms)}</strong></div><div><span>YOLO inference + decoding</span><strong>{inferenceReady?milliseconds(image.inference_ms):'-'}</strong></div></div>
          <details className="vision-settings-details"><summary>Raw YOLO predictions (unverified)</summary><div className="python-detection-list" aria-label="Latest Python object detections">
            {inferenceReady&&image.detections.length?image.detections.map((d,i)=><div className="python-data-row" key={i}><span>{d.label}{d.candidate?' · debris candidate':''}</span><strong>{format(d.score*100)}%</strong></div>):<p className="hint">{inferenceReady?'No objects above the model confidence threshold (25%).':`Inference ${image?.model_status??'not yet run'}.`}</p>}
          </div>
          </details>
          <p className="hint">Overlay labels are projected simulator objects, not YOLO classifications. COCO predictions are unverified. Edge energy raw / enhanced: {format(image?.raw_edge_energy)} / {format(image?.enhanced_edge_energy)}.</p>
        </article>
        <article className="python-monitor-card python-pipeline-compact">
          <h3>Python processing pipeline</h3>
          <table className="python-pipeline-table">
            <thead><tr><th scope="col">Stage</th><th scope="col">Time (ms)</th></tr></thead>
            <tbody>{result.stages.map((stage,i)=><tr key={`${i}:${stage.name}`}><th scope="row">{stage.name}{stage.outcome&&stage.outcome!=='complete'&&<span className="python-stage-exception">{stage.outcome}</span>}</th><td>{stage.duration_ms==null?(Number.isFinite(stage.elapsed_ms)?`${milliseconds(stage.elapsed_ms)} elapsed`:'-'):format(stage.duration_ms,stage.duration_ms<1?2:1)}</td></tr>)}</tbody>
          </table>
          <div className="python-advisory-compact"><span>Navigation advisory</span><strong>{result.advisory}</strong></div>
          <p className="hint">Browser safety controls remain authoritative.</p>
          <details className="vision-settings-details python-pipeline-details"><summary>Stage details</summary><dl>{result.stages.map((stage,i)=><div key={`${i}:${stage.name}`}><dt>{stage.name}</dt><dd>{stage.detail}</dd></div>)}</dl></details>
        </article>
      </div>
      <details className="python-advanced">
        <summary>API details & activity log</summary>
        <div className="python-monitor-grid">
        <article className="python-monitor-card">
          <h3>API request & sensor data</h3>
          <div className="python-data-row"><span>Request</span><strong>POST /analyze</strong></div>
          <div className="python-data-row"><span>HTTP response</span><strong>{exchange?.status??'-'}</strong></div>
          <div className="python-data-row"><span>Payload / response</span><strong>{exchange?`${format(exchange.bytes/1024)} / ${format(exchange.responseBytes/1024)} KiB`:'-'}</strong></div>
          <div className="python-data-row"><span>Camera frame sent</span><strong>{exchange?(exchange.sentFrame?'JPEG':'No'):'-'}</strong></div>
          <div className="python-data-row"><span>Python / OpenCV</span><strong>{result?.runtime?`${result.runtime.python} / ${result.runtime.opencv}`:'-'}</strong></div>
          <div className="python-data-row"><span>API version</span><strong>{result?.api_version??'Legacy / not reported'}</strong></div>
          <div className="python-data-row"><span>Environment / depth</span><strong>{source?`${source.environment} / ${format(source.depth)} m`:'-'}</strong></div>
          <div className="python-data-row"><span>Battery / hull</span><strong>{source?`${format(source.battery)}% / ${format(source.hull)}%`:'-'}</strong></div>
          <div className="python-data-row"><span>Threat clearance</span><strong>{source?.nearest!=null?`${format(source.nearest)} m`:'-'}</strong></div>
          <div className="python-data-row"><span>Closing speed</span><strong>{source?`${format(source.closing_speed)} m/s`:'-'}</strong></div>
          <div className="python-data-row"><span>pH / turbidity</span><strong>{source?`${format(source.ph,2)} / ${format(source.turbidity)} NTU`:'-'}</strong></div>
          <div className="python-data-row"><span>Temperature / oxygen</span><strong>{source?`${format(source.temperature)} °C / ${format(source.oxygen,2)} mg/L`:'-'}</strong></div>
          <div className="python-data-row"><span>Python calculated progress</span><strong>{result?`${format(result.completion)}%`:'-'}</strong></div>
          <p className="hint python-request-id">Request ID: {result?.request_id??'-'}</p>
        </article>
        <article className="python-monitor-card">
          <h3>Live API activity</h3>
          <button type="button" className="vision-reset" onClick={()=>setEvents([])} disabled={!events.length}>Clear activity log</button>
          <p className="hint">Latest 24 actual requests and failures in this browser session.</p>
          <div className="python-event-log" role="log" aria-live="off">{events.length?events.map(event=><div key={event.id} className={event.failed?'backend-error':''}><time>{new Date(event.time).toLocaleTimeString()}</time><span>{event.message}</span></div>):<p className="hint">No activity yet.</p>}</div>
        </article>
        </div>
      </details></>}
      {!result && <p className="hint">{enabled ? "Waiting for the first backend response. The cloud service may be waking up." : "Automatic processing is unavailable."}</p>}
      {!result && events.length > 0 && <details className="python-advanced"><summary>API activity ({events.length})</summary><div className="python-event-log" role="log" aria-live="off">{events.map(event=><div key={event.id} className={event.failed?'backend-error':''}><time>{new Date(event.time).toLocaleTimeString()}</time><span>{event.message}</span></div>)}</div></details>}
      <p className="hint">{!endpoint?'Configure VITE_ROBOFISH_API_URL for the deployed backend.':`Sends virtual telemetry and a compressed camera frame about every ${previewInterval/1000} seconds while this monitor is visible, or ${interval/1000} seconds elsewhere, after each response. Python output is a sampled snapshot; the onboard camera is the live feed. Processing pauses when the browser page is hidden.${remote?' Hosted service may sleep between sessions.':''}`} No webcam or physical sensor input. Displayed results are the last successful response; the activity log records failures separately. Detailed request data is under API details.</p>
    </div>
  </section>
}
