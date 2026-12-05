import { useEffect, useRef, useState } from 'react'
import { createOcean, sceneCounts } from './ocean'
import type { Drive, OceanSettings, Telemetry, ViewMode } from './ocean'
import './App.css'

const views: { id: ViewMode; label: string }[] = [{ id: 'orbit', label: 'Orbit' }, { id: 'follow', label: 'Follow' }, { id: 'top', label: 'Top' }]
const keys: Record<string, Drive> = { w:'forward', s:'reverse', a:'left', d:'right', q:'rise', e:'dive' }
const moves: { id: Drive; label: string; glyph: string; key: string }[] = [
  {id:'forward',label:'Forward',glyph:'↑',key:'W'}, {id:'left',label:'Turn left',glyph:'↶',key:'A'},
  {id:'reverse',label:'Reverse',glyph:'↓',key:'S'}, {id:'right',label:'Turn right',glyph:'↷',key:'D'},
  {id:'rise',label:'Ascend',glyph:'⇡',key:'Q'}, {id:'dive',label:'Descend',glyph:'⇣',key:'E'},
]
const initial: Telemetry = { depth: 9.2, speed: 0, clearance: null, blocked: false, stops: 0 }

function App() {
  const [running, setRunning] = useState(false)
  const [visibility, setVisibility] = useState(85)
  const [view, setView] = useState<ViewMode>('orbit')
  const [mode, setMode] = useState<'manual' | 'cruise'>('manual')
  const [drive, setDrive] = useState<Drive>('idle')
  const [reset, setReset] = useState(0)
  const [telemetry, setTelemetry] = useState<Telemetry>(initial)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [cameraReady, setCameraReady] = useState(false)
  const feed = useRef<HTMLCanvasElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const settings = useRef<OceanSettings>({ running:false, visibility:85, view:'orbit', reset:0, mode:'manual', drive:'idle', cameraEnabled:true })
  useEffect(() => { settings.current = { running, visibility, view, reset, mode, drive, cameraEnabled } }, [running, visibility, view, reset, mode, drive, cameraEnabled])
  useEffect(() => {
    const node = host.current
    const cameraCanvas = feed.current
    if (!node || !cameraCanvas) return
    try { return createOcean(node, () => settings.current, setTelemetry, cameraCanvas, () => setCameraReady(true)) }
    catch (error) {
      console.error('RoboFish WebGL initialization failed', error)
      const fallback = document.createElement('p')
      fallback.className = 'webgl-error'
      fallback.textContent = '3D view unavailable. Enable WebGL and reload.'
      node.appendChild(fallback)
      return () => fallback.remove()
    }
  }, [])
  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return
      const command = keys[event.key.toLowerCase()]
      if (command && running && mode === 'manual') { event.preventDefault(); setDrive(command) }
    }
    function up(event: KeyboardEvent) {
      const command = keys[event.key.toLowerCase()]
      if (command) setDrive(current => current === command ? 'idle' : current)
    }
    function stop() { setDrive('idle') }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', stop); document.removeEventListener('visibilitychange', stop) }
  }, [running, mode])
  function resetScene() { setRunning(false); setDrive('idle'); setVisibility(85); setView('orbit'); setMode('manual'); setCameraEnabled(true); setReset(n => n + 1) }
  function toggleRunning() { setDrive('idle'); setRunning(v => !v) }
  function saveFrame() {
    feed.current?.toBlob(blob => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `robofish-frame-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }
  const status = !running ? 'Standby' : telemetry.blocked ? 'Safety stop' : mode === 'manual' ? 'Manual control' : 'Preset cruise'
  return (
    <div className="app-shell">
      <header className="topbar"><div className="brand"><div className="brand-icon"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M6 20 2 13v14l4-7Zm1 0c6-11 19-11 28 0-9 11-22 11-28 0Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/><circle cx="27" cy="18" r="2" fill="currentColor"/><path d="M17 11l5-5 4 7M17 29l5 5 4-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></div><strong>Robo<span>Fish</span></strong></div><span className="simulation-tag"><i/> Simulation</span></header>
      <main>
        <section className="intro"><h1>Mission Control</h1><p>Autonomous underwater waste detection &amp; collection</p></section>
        <section className="metrics" aria-label="Simulation telemetry">
          {[['Depth',telemetry.depth.toFixed(1),'m'],['Speed',telemetry.speed.toFixed(1),'m/s'],['Waste in scene',String(sceneCounts.waste),'items'],['Clearance',telemetry.clearance === null ? '—' : telemetry.clearance.toFixed(1),'m']].map(([label,value,unit]) => <article className="metric" key={label}><span>{label}</span><div><strong>{value}</strong><small>{unit}</small></div></article>)}
        </section>
        <div className="workspace">
          <section className="panel simulation">
            <div className="panel-head"><h2>Underwater environment</h2><span className={`status ${telemetry.blocked && running ? 'warning' : running ? 'active' : ''}`}><i/>{status}</span></div>
            <div className="viewport"><div ref={host} className="ocean"/><div className="view-label">{views.find(v=>v.id===view)?.label} view</div>{view !== 'follow' && <div className="scene-note">Drag to rotate <span className="desktop-hint">· Scroll to zoom</span><span className="touch-hint">· Pinch to zoom</span></div>}</div>
            <div className="toolbar"><div className="actions"><button className="primary" onClick={toggleRunning}>{running ? 'Ⅱ  Pause' : '▶  Start'}</button><button onClick={resetScene}>↺ Reset</button></div><div className="views" role="group" aria-label="Camera view">{views.map(v=><button key={v.id} aria-pressed={view===v.id} onClick={()=>setView(v.id)}>{v.label}</button>)}</div></div>
          </section>
          <aside className="side">
            <section className="panel control"><div className="panel-head"><h2>Movement</h2></div><div className="control-body">
              <div className="mode-switch" role="group" aria-label="Movement mode">{(['manual','cruise'] as const).map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{setDrive('idle');setMode(m)}}>{m==='manual'?'Manual':'Cruise'}</button>)}</div>
              {mode === 'manual' ? <><div className="drive-grid" role="group" aria-label="Fish movement controls">{moves.map(m=><button key={m.id} className={`drive-${m.id}`} disabled={!running} data-held={drive===m.id} aria-label={m.label} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);setDrive(m.id)}} onPointerUp={()=>setDrive(current=>current===m.id?'idle':current)} onPointerCancel={()=>setDrive('idle')} onLostPointerCapture={()=>setDrive(current=>current===m.id?'idle':current)} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();setDrive(m.id)}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();setDrive('idle')}}} onBlur={()=>setDrive(current=>current===m.id?'idle':current)}><span aria-hidden="true">{m.glyph}</span><small>{m.label}</small><kbd>{m.key}</kbd></button>)}</div><p className="hint">{running?'Hold a control to move.':'Start the simulation to move.'}</p></> : <p className="hint cruise-hint">Follows a preset curved route with collision protection. AI navigation is not connected.</p>}
            </div></section>
            <section className="panel camera-panel">
              <div className="panel-head"><h2>Onboard camera</h2><span className={`status ${cameraReady && cameraEnabled ? 'active' : ''}`}><i/>{!cameraEnabled ? 'Paused' : cameraReady ? 'Live' : 'Connecting'}</span></div>
              <div className="camera-screen">
                <canvas ref={feed} width={640} height={360} aria-label="Virtual forward-facing underwater camera feed"/>
                {!cameraReady && <span className="camera-wait">Waiting for camera frame</span>}
                <span className="camera-label">CAM 01</span>
                <svg className="camera-crosshair" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 5v7m0 6v7M5 15h7m6 0h7" stroke="currentColor" strokeWidth="1.3" fill="none"/></svg>
              </div>
              <div className="camera-meta"><span>640 × 360</span><span>Raw feed · 8 fps max</span></div>
              <div className="camera-actions"><button aria-pressed={!cameraEnabled} onClick={()=>setCameraEnabled(v=>!v)}>{cameraEnabled?'Pause feed':'Resume feed'}</button><button disabled={!cameraReady} onClick={saveFrame}>Save frame</button></div>
            </section>
            <section className="panel control"><div className="panel-head"><h2>Environment</h2></div><div className="control-body"><label htmlFor="clarity">Water visibility <strong>{visibility}%</strong></label><input id="clarity" type="range" min="10" max="100" value={visibility} onChange={e=>setVisibility(Number(e.target.value))}/><div className="scale"><span>Murky</span><span>Clear</span></div><div className="legend"><span><i className="fish-dot"/> Robotic fish</span><span><i className="waste-dot"/> Debris</span><span><i className="rock-dot"/> Obstacles</span></div></div></section>
            <section className="panel control"><div className="panel-head"><h2>Collision protection</h2><span className="sensor-state">{telemetry.blocked && running ? 'Blocked' : 'Enabled'}</span></div><div className="control-body safety"><span>Obstacles <strong>{sceneCounts.obstacles}</strong></span><span>Safety stops <strong>{telemetry.stops}</strong></span><p className="hint">Simulated proximity and collision checks.</p></div></section>
          </aside>
        </div>
        <footer><span>RoboFish · DSATM</span><span>Simulated hardware · AI detection and collection pending</span></footer>
      </main>
    </div>
  )
}
export default App
