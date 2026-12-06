import { LOW_BATTERY } from './power'
import type { PowerSnapshot } from './power'
import './power.css'

export default function PowerPanel({data,running,onReturn}:{data?:PowerSnapshot;running:boolean;onReturn:()=>void}) {
  const percent=data?.percent??100
  const state=data?.state??'Operating'
  const warning=percent<=LOW_BATTERY||state==='Dock route blocked'||state==='Battery depleted'
  return <section className="panel power-panel">
    <div className="panel-head"><h2>Battery and docking</h2><span className={`status ${warning?'warning':running?'active':''}`}><i/>{state==='Operating'&&!running?'Standby':state}</span></div>
    <div className="control-body">
      <div className="power-level"><strong>{percent.toFixed(1)}%</strong><span>Simulated battery</span></div>
      <div className="power-meter" role="progressbar" aria-label="Battery charge" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><div data-low={warning} style={{width:`${percent}%`}}/></div>
      <div className="nav-target"><span>Distance to dock</span><strong>{(data?.distanceToDock??0).toFixed(1)} m</strong></div>
      <div className="nav-target"><span>Return reason</span><strong>{data?.reason??'Not requested'}</strong></div>
      <button type="button" className="vision-reset power-return" disabled={!running||state!=='Operating'} onClick={onReturn}>Return to dock</button>
      <p className="hint">Automatic return at {LOW_BATTERY}% or when Auto finishes. Docked robots hold position. Recharge and unloading are planned for the next update.</p>
    </div>
  </section>
}
