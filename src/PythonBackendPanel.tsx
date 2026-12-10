import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Telemetry } from './ocean'
import type { EnvironmentId } from './environments'
import './backend-layout.css'

type Props = { telemetry: Telemetry; environment: EnvironmentId; total: number; camera: RefObject<HTMLCanvasElement | null>; cameraLive: boolean }
type Analysis = { request_id:string; timestamp:string; elapsed_ms:number; risk:string; advisory:string; completion:number; items_per_minute:number; model_status:string; image:null|{width:number;height:number;image_ms:number;inference_ms:number;model_status:string;detections:{label:string;score:number}[]}; stages:{name:string;detail:string;elapsed_ms:number}[] }
const configured = (import.meta.env.VITE_ROBOFISH_API_URL as string | undefined)?.trim().replace(/\/+$/, '')
const endpoint = configured || (import.meta.env.DEV ? '/robofish-api' : '')

function reading({telemetry:t,environment,total,camera,cameraLive}:Props) {
  const w=t.waterSamples?.at(-1), threat=t.threat
  const canvas=camera.current
  const frame=cameraLive && canvas && canvas.width>0 && canvas.height>0 ? canvas.toDataURL('image/jpeg',.65).split(',')[1] : undefined
  return {environment,seconds:t.missionSeconds??0,depth:t.depth,speed:Math.max(0,t.speed),collected:t.collection?.collected.length??0,total,battery:Math.max(0,Math.min(100,t.power?.percent??100)),hull:Math.max(0,Math.min(100,threat?.health??100)),nearest:threat?.nearest??null,closing_speed:threat?.approachSpeed??0,impact_seconds:threat?.impactSeconds??null,nearby:threat?.nearby??0,ph:w?.ph??null,turbidity:w?.turbidity??null,temperature:w?.temperature??null,oxygen:w?.oxygen??null,frame}
}

export default function PythonBackendPanel(props:Props) {
  const latest=useRef(props)
  useEffect(()=>{latest.current=props},[props])
  const [enabled,setEnabled]=useState(false)
  const [result,setResult]=useState<Analysis|null>(null)
  const [status,setStatus]=useState('Standby')
  const [error,setError]=useState('')
  useEffect(()=>{
    if(!enabled||!endpoint)return
    let stopped=false, timer:ReturnType<typeof setTimeout>|undefined, controller:AbortController|undefined
    async function tick(){
      if(stopped)return
      if(document.hidden){timer=setTimeout(tick,4000);return}
      controller=new AbortController()
      const timeout=setTimeout(()=>controller?.abort(),20000)
      try{
        const response=await fetch(`${endpoint}/analyze`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(reading(latest.current)),signal:controller.signal})
        if(!response.ok)throw new Error(`HTTP ${response.status}`)
        const payload=await response.json() as Analysis
        if(!payload.request_id||!Array.isArray(payload.stages))throw new Error('Invalid backend response')
        if(!stopped){setResult(payload);setStatus('Connected');setError('')}
      }catch(e){if(!stopped){setStatus('Unavailable');setError(e instanceof Error?e.message:'Connection failed')}}
      finally{clearTimeout(timeout);if(!stopped)timer=setTimeout(tick,4000)}
    }
    void tick()
    return ()=>{stopped=true;controller?.abort();if(timer)clearTimeout(timer)}
  },[enabled])
  const state=!endpoint?'Not configured':enabled?status:'Standby'
  return <section className="panel control python-backend-panel">
    <div className="panel-head"><h2>Python processing</h2><span className={`status ${enabled&&state==='Connected'?'active':''}`}><i/>{state}</span></div>
    <div className="control-body backend-body">
      <p className="backend-description">FastAPI · OpenCV · ONNX Runtime CPU</p>
      <div className="backend-metrics">
        <div><span>API processing</span><strong>{result?`${result.elapsed_ms.toFixed(1)} ms`:'-'}</strong></div>
        <div><span>Python YOLOX</span><strong>{result?.model_status??'-'}</strong></div>
        <div><span>Risk assessment</span><strong>{result?.risk??'-'}</strong></div>
        <div><span>Detected objects</span><strong>{result?.image?.model_status==='ready'?result.image.detections.length:'-'}</strong></div>
      </div>
      {result&&<><p className="hint">Last response: {new Date(result.timestamp).toLocaleTimeString()} · {result.advisory}</p><p className="hint">{result.image?`OpenCV ${result.image.image_ms} ms · ${result.image.width} × ${result.image.height}`:'Telemetry only - camera unavailable or paused'}</p></>}
      <button className="vision-reset" disabled={!endpoint} onClick={()=>{setEnabled(v=>!v);setStatus(enabled?'Standby':'Connecting');setError('')}}>{enabled?'Stop Python processing':'Start Python processing'}</button>
      {error&&<p className="hint backend-error">{error}. Start the Python service and retry. Browser control remains available.</p>}
      <p className="hint">{!endpoint?'Configure VITE_ROBOFISH_API_URL for the deployed backend.':'Sends simulation telemetry and a compressed virtual camera frame about every 4 seconds after each response. No webcam or real sensor input.'} Python returns advisory decisions; browser safety controls remain authoritative. Results are last received values.</p>
    </div>
  </section>
}
