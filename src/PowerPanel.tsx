import { LOW_BATTERY } from './power'
import type { PowerSnapshot } from './power'
import './power.css'

export default function PowerPanel({data,running,onReturn,onResume,remaining}:{data?:PowerSnapshot;running:boolean;onReturn:()=>void;onResume:()=>void;remaining:number}) {
  const percent=data?.percent??100
  const state=data?.state??'Operating'
  const warning=percent<=LOW_BATTERY||state==='Dock route blocked'||state==='Battery depleted'
  return <section className="panel power-panel">
    <div className="panel-head"><h2>Battery and docking</h2><span className={`status ${warning?'warning':running?'active':''}`}><i/>{state==='Operating'&&!running?'Standby':state==='Docked'&&data?.ready?'Ready':state}</span></div>
    <div className="control-body">
      <div className="power-level"><strong>{percent.toFixed(1)}%</strong><span>Simulated battery</span></div>
      <div className="power-meter" role="progressbar" aria-label="Battery charge" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><div data-low={warning} style={{width:`${percent}%`}}/></div>
      <div className="nav-target"><span>Distance to dock</span><strong>{(data?.distanceToDock??0).toFixed(1)} m</strong></div>
      <div className="nav-target"><span>Return reason</span><strong>{data?.reason??'Not requested'}</strong></div>
      <div className="nav-target"><span>Dock visits</span><strong>{data?.dockVisits ?? 0}</strong></div>
      {state==='Unloading' && <><label>Unloading <strong>{Math.round((data?.serviceProgress??0)*100)}%</strong></label><progress className="collection-progress" aria-label="Unloading progress" max={1} value={data?.serviceProgress??0}/></>}
      <button type="button" className="vision-reset power-return" disabled={!running||state!=='Operating'} onClick={onReturn}>Return to dock</button>
      {state==='Docked' && data?.ready && remaining>0 && data.reason!=='Mission complete' && <button type="button" className="vision-reset" disabled={!running} onClick={onResume}>Resume mission</button>}
      <p className="hint">Returns at {LOW_BATTERY}% battery or full storage, unloads and recharges. Auto resumes after automatic returns; manual dock requests stay docked. Final mission return stays at base.</p>
    </div>
  </section>
}
