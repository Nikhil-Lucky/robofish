import { useEffect, useRef, useState } from 'react'
import { createOcean, sceneCounts } from './ocean'
import type { OceanSettings, ViewMode } from './ocean'
import './App.css'

const phases = ['3D environment', 'Robotic fish movement', 'Collision & sensors', 'Virtual camera', 'Image processing', 'YOLO detection', 'Autonomous navigation', 'Waste collection']
const views: { id: ViewMode; label: string }[] = [{id:'orbit',label:'Orbit'},{id:'follow',label:'Follow'},{id:'top',label:'Top view'}]

function App() {
  const [running, setRunning] = useState(false)
  const [visibility, setVisibility] = useState(85)
  const [view, setView] = useState<ViewMode>('orbit')
  const [reset, setReset] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const settings = useRef<OceanSettings>({running:false, visibility:85, view:'orbit',reset:0})
  useEffect(()=>{settings.current={running,visibility,view,reset}},[running,visibility,view,reset])
  useEffect(()=>{
    const node=host.current
    if(!node)return
    try { return createOcean(node,()=>settings.current) }
    catch (error) {
      console.error('RoboFish WebGL initialization failed',error)
      const fallback=document.createElement('p');fallback.className='webgl-error';fallback.textContent='3D view is unavailable. Enable WebGL and hardware acceleration in your browser, then reload.';node.appendChild(fallback)
      return ()=>fallback.remove()
    }
  },[])
  function resetScene(){setRunning(false);setVisibility(85);setView('orbit');setReset(n=>n+1)}
  return (
    <div className="app-shell">
      <header className="topbar"><div className="brand"><div className="brand-icon"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M6 20 2 13v14l4-7Zm1 0c6-11 19-11 28 0-9 11-22 11-28 0Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><circle cx="27" cy="18" r="2" fill="currentColor"/><path d="M17 11l5-5 4 7M17 29l5 5 4-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div><div><strong>Robo<span>Fish</span></strong><small>UNDERWATER ROBOTICS LAB</small></div></div><div className="header-right"><span className="version">PROTOTYPE / 02</span><span className="live"><i/> Simulation</span></div></header>
      <main>
        <section className="intro"><div><p className="eyebrow">MISSION CONTROL / ENVIRONMENT 01</p><h1>Explore beneath the surface.</h1><p className="subtitle">An Intelligent Underwater Waste Detection and Cleaning System using Computer Vision</p></div><div className="intro-tag">DSATM · PBL · COMPUTER VISION</div></section>
        <section className="metrics" aria-label="Scene statistics">
          {[['Waste in scene',String(sceneCounts.waste).padStart(2,'0'),'Placed virtual debris'],['Obstacles',String(sceneCounts.obstacles).padStart(2,'0'),'Static rock formations'],['Collected','00','Collection not enabled'],['Visibility',`${visibility}%`,'Simulated clarity setting']].map(([label,value,desc])=><article className="metric" key={label}><span>{label}</span><strong>{value}</strong><small>{desc}</small></article>)}
        </section>
        <div className="workspace">
          <section className="panel simulation"><div className="panel-head"><div><h2>Underwater environment</h2><p>Interactive 3D simulation</p></div><span className="status"><i className={running?'active':''}/>{running?'Swimming preview':'Standby'}</span></div><div className="viewport"><div ref={host} className="ocean"/><div className="view-label"><i/> ENVIRONMENT 01 <span>·</span> {view.toUpperCase()}</div><div className="scene-note">Drag to rotate · Scroll to zoom</div></div><div className="toolbar"><div className="actions"><button className="primary" onClick={()=>setRunning(v=>!v)}>{running?'Ⅱ  Pause preview':'▶  Start preview'}</button><button onClick={resetScene}>↺ Reset</button></div><div className="views" aria-label="Camera view">{views.map(v=><button key={v.id} aria-pressed={view===v.id} className={view===v.id?'selected':''} onClick={()=>setView(v.id)}>{v.label}</button>)}</div></div></section>
          <aside className="side"><section className="panel control"><div className="panel-head"><div><h2>Environment controls</h2><p>Virtual test conditions</p></div></div><div className="control-body"><label htmlFor="clarity">Water visibility <strong>{visibility}%</strong></label><input id="clarity" type="range" min="10" max="100" value={visibility} onChange={e=>setVisibility(Number(e.target.value))}/><div className="scale"><span>Murky</span><span>Clear</span></div><div className="divider"/><div className="legend"><span><i className="fish-dot"/> Robotic fish</span><span><i className="waste-dot"/> Plastic / metal debris</span><span><i className="rock-dot"/> Rock obstacles</span></div></div></section><section className="panel control"><div className="panel-head"><div><h2>System modules</h2><p>Prototype development</p></div></div><div className="modules">{phases.map((p,i)=><div key={p}><span><i className={i<2?'ready':''}/>{p}</span><small>{i===0?'Available':i===1?'Preview':'Planned'}</small></div>)}</div></section></aside>
        </div>
        <footer><span>RoboFish / PBL 5th semester</span><span>Simulation only · AI detection and autonomous navigation not yet connected</span></footer>
      </main>
    </div>
  )
}
export default App
