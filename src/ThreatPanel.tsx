import type { ThreatSnapshot } from './threatProtection'
import { largeProfiles } from './largeMarine'
import './threat-panel.css'

export default function ThreatPanel({data}:{data?:ThreatSnapshot}) {
  const level=data?.level??'Low', health=data?.health??100
  return <section className="panel control threat-panel" data-risk={level.toLowerCase()}>
    <div className="panel-head"><h2>Marine threat protection</h2><span className="threat-level"><i/>{level} risk</span></div>
    <div className="control-body">
      <div className="threat-action" role="status"><strong>{data?.action??'Monitoring'}</strong><span>{data?.species?largeProfiles[data.species].label:'No large animal in range'}{data?.nearest!=null?` · ${data.nearest.toFixed(1)} m hull clearance`:''}</span></div>
      <div className="defence-status" data-active={Boolean(data?.fieldActive)}><strong>{data?.fieldActive?'Simulated electric-field deterrent active':'Deterrent standby'}</strong><span>{data?.lockdown?'Protective lockdown':data?.impactSeconds!=null?`Predicted safety-zone entry in ${data.impactSeconds.toFixed(1)} s`:'Passive monitoring'} · Closing speed {(data?.approachSpeed??0).toFixed(1)} m/s</span></div>
      <div className="threat-health"><label>Simulated hull integrity <strong>{health.toFixed(0)}%</strong></label><div className="health-track" role="meter" aria-label="Simulated hull integrity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(health)}><span style={{width:`${health}%`}}/></div></div>
      <div className="threat-stats">{[['Large animals nearby',data?.nearby],['Encounters',data?.encounters],['High risk encounters',data?.highEncounters],['Safe retreats',data?.retreats],['Emergency dock requests',data?.returns],['Hull contacts',data?.contacts],['Deterrent activations',data?.fieldActivations],['Protective lockdowns',data?.lockdowns]].map(([name,value])=><div key={name}><span>{name}</span><strong>{value??0}</strong></div>)}</div>
      <h3>Safety event log</h3>
      <div className="threat-events">{data?.events.length?data.events.slice(-8).reverse().map((e,i)=><div key={`${e.seconds}-${i}`}><time>{Math.floor(e.seconds/60)}:{String(Math.floor(e.seconds%60)).padStart(2,'0')}</time><span>{e.message}</span></div>):<p>No recorded encounters.</p>}</div>
      <p className="hint">Virtual proximity sensing. Collection pauses during high risk; movement is restricted to safe escape routes. Persistent danger requests docking. Blue rings visualize an experimental simulated shark response, not real electricity. Lockdown holds propulsion and retracts collection when escape is unsafe. Hull damage and recovery are simulated.</p>
    </div>
  </section>
}
