import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { environments, environmentIds, type EnvironmentId } from './environments'
import { createOcean, sceneCounts } from './ocean'
import type { OceanSettings, OnboardView, Telemetry, ViewMode } from './ocean'
import type { Drive, JoystickInput } from './movement'
import Joystick from './Joystick'
import './joystick.css'
import { defaultVision, processCameraFrame } from './vision'
import type { VisionSettings, VisionStats } from './vision'
import DetectionPanel from './DetectionPanel'
import NavigationPanel from './NavigationPanel'
import CollectionPanel from './CollectionPanel'
import './power.css'
import WaterQualityPanel from './WaterQualityPanel'
import './collection.css'
import './App.css'
import './mission-layout.css'
import type { VisionFrame, VisionEvidence } from './visionNavigation'
import './vision-navigation.css'
import MissionReportPanel from './MissionReportPanel'
import { downloadMissionReport } from './missionReport'
import type { MissionReportInput } from './missionReport'
import './final-layout.css'
import ThreatPanel from './ThreatPanel'
import MissionStatisticsPanel from './MissionStatisticsPanel'
import PythonBackendPanel from './PythonBackendPanel'
import './dashboard-compact.css'
import { drawSceneAnnotations } from './sceneAnnotations'
import type { SceneAnnotationFrame } from './sceneAnnotations'

const dashboardTabs = [
  ['mission', 'Mission control'], ['navigation', 'Navigation & sensors'], ['safety', 'Marine safety'], ['statistics', 'Statistics'],
] as const
type DashboardTab = typeof dashboardTabs[number][0]

const StableWaterQualityPanel = memo(WaterQualityPanel)
const StableDetectionPanel = memo(DetectionPanel)

const views: { id: ViewMode; label: string }[] = [
  { id: 'orbit', label: 'Orbit' },
  { id: 'follow', label: 'Follow' },
  { id: 'top', label: 'Top' },
]
const keys: Record<string, Drive> = { w: 'forward', s: 'reverse', a: 'left', d: 'right', q: 'rise', e: 'dive' }
const moves: { id: Drive; label: string; glyph: string; key: string }[] = [
  { id: 'forward', label: 'Forward', glyph: '↑', key: 'W' },
  { id: 'left', label: 'Turn left', glyph: '↶', key: 'A' },
  { id: 'reverse', label: 'Reverse', glyph: '↓', key: 'S' },
  { id: 'right', label: 'Turn right', glyph: '↷', key: 'D' },
  { id: 'rise', label: 'Ascend', glyph: '⇡', key: 'Q' },
  { id: 'dive', label: 'Descend', glyph: '⇣', key: 'E' },
]
const initial: Telemetry = { depth: 9.2, speed: 0, clearance: null, blocked: false, stops: 0 }

function App() {
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('mission')
  const cameraPanel = useRef<HTMLElement>(null)
  const cameraVisible = useRef(true)
  const detectorDemand = useRef(false)
  const pythonDemand = useRef(false)
  const onDetectorDemand = useCallback((enabled: boolean) => { detectorDemand.current = enabled }, [])
  const onPythonDemand = useCallback((enabled: boolean) => { pythonDemand.current = enabled }, [])
  useEffect(() => {
    const node = cameraPanel.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => { cameraVisible.current = entry.isIntersecting }, { rootMargin: '100px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const [visionNavigation,setVisionNavigation] = useState(true)
  const [visionEpoch,setVisionEpoch] = useState(0)
  const visionFrame = useRef<VisionFrame | null>(null)
  const evidence = useRef<VisionEvidence | null>(null)
  const receiveEvidence = useCallback((value: VisionEvidence | null) => { evidence.current=value }, [])
  function invalidateVision() {
    visionFrame.current=null
    evidence.current=null
    setVisionEpoch(n=>n+1)
  }
  function changeNavigationSource(enabled: boolean) {
    if (enabled===visionNavigation) return
    invalidateVision()
    setVisionNavigation(enabled)
  }
  const [environment, setEnvironment] = useState<EnvironmentId>('ocean')
  const [running, setRunning] = useState(false)
  const [visibility, setVisibility] = useState(85)
  const [currentStrength, setCurrentStrength] = useState(35)
  const [view, setView] = useState<ViewMode>('orbit')
  const [mode, setMode] = useState<OceanSettings['mode']>('manual')
  const [drive, setDrive] = useState<Drive[]>([])
  const [joystick,setJoystick] = useState<JoystickInput>({x:0,y:0})
  const heldInputs = useRef(new Map<string, Drive>())
  const holdInput = useCallback((source: string, command: Drive) => {
    if (heldInputs.current.get(source) === command) return
    heldInputs.current.set(source, command)
    setDrive([...new Set(heldInputs.current.values())])
  }, [])
  const releaseInput = useCallback((source: string) => {
    if (heldInputs.current.delete(source)) setDrive([...new Set(heldInputs.current.values())])
  }, [])
  const clearInputs = useCallback(() => { heldInputs.current.clear(); setDrive([]); setJoystick({x:0,y:0}) }, [])
  const [reset, setReset] = useState(0)
  const [collectRequest, setCollectRequest] = useState(0)
  const [dockRequest, setDockRequest] = useState(0)
  const [resumeRequest, setResumeRequest] = useState(0)
  const [telemetry, setTelemetry] = useState<Telemetry>(initial)
  const cameraEnabled = true
  const [cameraReady, setCameraReady] = useState(false)
  const [onboardView, setOnboardView] = useState<OnboardView>('forward')
  const [vision, setVision] = useState<VisionSettings>(defaultVision)
  const [cameraView, setCameraView] = useState<'raw' | 'enhanced' | 'compare'>('enhanced')
  const [visionStats, setVisionStats] = useState<VisionStats | null>(null)
  const [visionError, setVisionError] = useState(false)
  const visionRef = useRef(vision)
  const frameReady = useRef(false)
  const cameraFrameAt = useRef(-Infinity)
  const sceneAnnotations = useRef<SceneAnnotationFrame | null>(null)
  const annotationCanvas = useRef<HTMLCanvasElement>(null)
  const lastStats = useRef(-Infinity)
  const capturedFeed = useRef<HTMLCanvasElement>(null)
  const feed = useRef<HTMLCanvasElement>(null)
  const enhancedFeed = useRef<HTMLCanvasElement>(null)

  function changeVision(next: VisionSettings) {
    visionRef.current = next
    setVision(next)
    if(frameReady.current && capturedFeed.current && feed.current && enhancedFeed.current) {
      try {
        const stats=processCameraFrame(capturedFeed.current,feed.current,enhancedFeed.current,next)
        if(stats){setVisionStats(stats);setVisionError(false)}
      } catch(error) { console.error('Frame enhancement failed',error);setVisionError(true) }
    }
  }

  const host = useRef<HTMLDivElement>(null)
  const settings = useRef<OceanSettings>({ running: false, visibility: 85, view: 'orbit', reset: 0, mode: 'manual', drive: [], cameraEnabled: true, collectRequest: 0, visionNavigation:true, visionEpoch:0 })
  useEffect(() => {
    settings.current = { running, visibility, view, reset, mode, drive, joystick, cameraEnabled, collectRequest, visionNavigation, visionEpoch, dockRequest, resumeRequest, currentStrength }
  }, [running, visibility, view, reset, mode, drive, joystick, cameraEnabled, collectRequest, visionNavigation, visionEpoch, dockRequest, resumeRequest, currentStrength])

  useEffect(() => {
    const node = host.current
    const cameraCanvas = capturedFeed.current
    const rawCanvas = feed.current
    const enhancedCanvas = enhancedFeed.current
    if (!node || !cameraCanvas || !rawCanvas || !enhancedCanvas) return
    cameraFrameAt.current = -Infinity
    sceneAnnotations.current = null
    drawSceneAnnotations(annotationCanvas.current,[])
    frameReady.current = false
    lastStats.current = -Infinity
    try {
      return createOcean(
        node,
        () => {
          settings.current.cameraDemand = cameraVisible.current || detectorDemand.current || pythonDemand.current
          settings.current.cameraBackgroundOnly = !cameraVisible.current && (detectorDemand.current || pythonDemand.current)
          return settings.current
        },
        setTelemetry,
        cameraCanvas,
        () => { frameReady.current = true; setCameraReady(true) },
        (capturedView, capturedFrame, annotations) => {
          setOnboardView(capturedView)
          visionFrame.current=null
          try {
            const stats = processCameraFrame(cameraCanvas, rawCanvas, enhancedCanvas, visionRef.current)
            if(stats) { visionFrame.current=capturedFrame; cameraFrameAt.current=performance.now(); sceneAnnotations.current=annotations; drawSceneAnnotations(annotationCanvas.current,annotations.objects) }
            const now = performance.now()
            if (stats && now - lastStats.current >= 500) {
              lastStats.current = now
              setVisionStats(stats)
              setVisionError(false)
            }
          } catch (error) {
            console.error('Frame enhancement failed', error)
            setVisionError(true)
          }
        },
        () => evidence.current,
        environment,
      )
    } catch (error) {
      console.error('RoboFish WebGL initialization failed', error)
      const fallback = document.createElement('p')
      fallback.className = 'webgl-error'
      fallback.textContent = '3D view unavailable. Enable WebGL and reload.'
      node.appendChild(fallback)
      return () => fallback.remove()
    }
  }, [environment])

  const requestCollection = useCallback(() => { setCollectRequest((n) => n + 1) }, [])

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return
      if (dashboardTab === 'mission' && event.key.toLowerCase() === 'c' && running && mode === 'manual' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        if (!event.repeat) requestCollection()
        return
      }
      const command = keys[event.key.toLowerCase()]
      if (dashboardTab === 'mission' && command && running && mode === 'manual' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        holdInput(`key:${event.code}`, command)
      }
    }
    function up(event: KeyboardEvent) {
      releaseInput(`key:${event.code}`)
    }
    function stop() { clearInputs() }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [dashboardTab, running, mode, holdInput, releaseInput, clearInputs, requestCollection])

  function switchDashboard(next: DashboardTab) {
    if (next === dashboardTab) return
    clearInputs()
    // Keep the WebGL scene and camera canvases mounted; only change their visibility.
    setDashboardTab(next)
    window.scrollTo({top:0,behavior:'auto'})
  }

  function resetScene() {
    setRunning(false)
    invalidateVision()
    setVisionNavigation(true)
    clearInputs()
    setVisibility(environments[environment].visibility)
    setCurrentStrength(environments[environment].current)
    setView('orbit')
    setMode('manual')
    cameraFrameAt.current = -Infinity
    sceneAnnotations.current = null
    drawSceneAnnotations(annotationCanvas.current,[])
    frameReady.current = false
    lastStats.current = -Infinity
    setCameraReady(false)
    setVisionStats(null)
    setVisionError(false)
    setOnboardView('forward')
    changeVision(defaultVision)
    setCameraView('enhanced')
    setTelemetry(initial)
    setReset((n) => n + 1)
  }

  function changeEnvironment(next: EnvironmentId) {
    if (next === environment) return
    if ((running || (telemetry.missionSeconds ?? 0) > 0 || (telemetry.collection?.collected.length ?? 0) > 0) &&
        !window.confirm('Switch environment and reset the current mission? Export mission data first if you need to keep it.')) return
    resetScene()
    frameReady.current=false
    setCameraReady(false)
    setVisionStats(null)
    setVisionError(false)
    setEnvironment(next)
    setVisibility(environments[next].visibility)
    setCurrentStrength(environments[next].current)
  }

  function toggleRunning() {
    invalidateVision()
    clearInputs()
    setRunning((v) => !v)
  }

  function saveFrame(kind: 'raw' | 'enhanced') {
    const canvas = kind === 'raw' ? feed.current : enhancedFeed.current
    canvas?.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `robofish-${kind}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }

  const powerOperating = !telemetry.power || telemetry.power.state === 'Operating'
  const canCollect = powerOperating && !telemetry.threat?.emergency && running && mode === 'manual' && !telemetry.collection?.active && (telemetry.collection?.onboard ?? 0) < (telemetry.collection?.capacity ?? 12) && (telemetry.collection?.collected.length ?? 0) < sceneCounts.waste
  const collectionMessage = telemetry.collection?.active ? `Collecting ${telemetry.collection.active.label.toLowerCase()}` : telemetry.collection?.message
  const status = !running
    ? 'Standby'
    : telemetry.threat?.emergency && powerOperating
      ? telemetry.threat.action
    : !powerOperating && telemetry.power
      ? telemetry.power.state
    : telemetry.collection?.active
      ? 'Collecting waste'
      : telemetry.blocked
      ? 'Safety stop'
      : mode === 'manual'
        ? 'Manual control'
        : mode === 'auto'
          ? telemetry.navigation?.status || 'Searching'
          : 'Preset cruise'
  const reportData: MissionReportInput = {
    environment, total: sceneCounts.waste, running: running && (powerOperating || telemetry.power?.state === 'Returning to dock' || telemetry.power?.state === 'Unloading' || telemetry.power?.state === 'Charging'), mode, visionNavigation, visibility, status,
    missionSeconds: telemetry.missionSeconds, missionDistance: telemetry.missionDistance,
    depth: telemetry.depth, speed: telemetry.speed, clearance: telemetry.clearance,
    stops: telemetry.stops, navigation: telemetry.navigation, collection: telemetry.collection,
    waterSamples: telemetry.waterSamples, missionLog: telemetry.missionLog, power: telemetry.power, threat: telemetry.threat,
  }
  const hasMissionData = Boolean(telemetry.missionLog?.samples.length)
  const powerState = telemetry.power?.state ?? 'Operating'
  const remaining = sceneCounts.waste - (telemetry.collection?.collected.length ?? 0)
  const canResume = !telemetry.threat?.emergency && (telemetry.threat?.health ?? 100) >= 80 && powerState === 'Docked' && telemetry.power?.ready === true && remaining > 0 && telemetry.power.reason !== 'Mission complete'
  const dockActionLabel = canResume ? 'Resume mission' : powerState === 'Operating' ? 'Return to dock' : powerState === 'Docked' && telemetry.power?.ready ? 'Docked' : powerState
  const dockActionEnabled = running && (powerState === 'Operating' || canResume)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <path d="M6 20 2 13v14l4-7Zm1 0c6-11 19-11 28 0-9 11-22 11-28 0Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
              <circle cx="27" cy="18" r="2" fill="currentColor" />
              <path d="M17 11l5-5 4 7M17 29l5 5 4-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <strong>Robo<span>Fish</span></strong>
        </div>
        <div className="topbar-status">
          <div className={`header-power${telemetry.power?.state === 'Charging' && running ? ' is-charging' : ''}${(telemetry.power?.percent ?? 100) <= 30 ? ' is-low' : ''}`} role="img" aria-label={`Battery ${(telemetry.power?.percent ?? 100).toFixed(1)}%, ${telemetry.power?.state ?? 'Standby'}`}>
            <svg viewBox="0 0 36 22" aria-hidden="true" className="header-battery">
              <rect x="1.5" y="3" width="29" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6"/>
              <rect x="32" y="7.5" width="2.5" height="7" rx="1" fill="currentColor"/>
              <rect className="header-battery-fill" x="4" y="5.5" width="24" height="11" rx="1.4" style={{transform:`scaleX(${(telemetry.power?.percent ?? 100)/100})`}} fill="currentColor"/>
              {telemetry.power?.state === 'Charging' && <path className="charge-bolt" d="M17 1l-7 11h6l-1 9 8-12h-6z" fill="#f7df83" stroke="#10242c" strokeWidth="1" strokeLinejoin="round"/>}
            </svg>
            <span className="header-power-reading"><strong>{Math.round(telemetry.power?.percent ?? 100)}%</strong>{telemetry.power?.state === 'Charging' && <small>{running ? 'Charging' : 'Paused'}</small>}</span>
          </div>
          <span className="simulation-tag"><i /> Simulation</span>
        </div>
      </header>

      <main>
        <section className="intro mission-intro">
          <h1>Mission Control</h1>
          <div className="mission-actions">
            <button type="button" className="mission-dock" disabled={!dockActionEnabled} onClick={() => { clearInputs(); if (canResume) setResumeRequest(n => n + 1); else if (powerState === 'Operating') setDockRequest(n => n + 1) }} title={!running ? 'Start or resume the simulation first' : dockActionLabel}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{canResume ? <path d="m9 5 11 7-11 7V5Z"/> : <path d="M3 10 12 3l9 7M5 9v11h14V9M9 20v-7h6v7"/>}</svg>
              <span>{dockActionLabel}</span>
            </button>
          <button className="mission-export" disabled={!hasMissionData} onClick={() => downloadMissionReport(reportData, 'csv')} title={hasMissionData ? 'Download complete mission CSV' : 'Start the simulation to record mission data'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
            Export data
          </button>
          </div>
        </section>

        <section className="metrics" aria-label="Simulation telemetry">
          {[
            ['Depth', telemetry.depth.toFixed(1), 'm'],
            ['Speed', telemetry.speed.toFixed(1), 'm/s'],
            ['Waste remaining', String(sceneCounts.waste - (telemetry.collection?.collected.length ?? 0)), 'items'],
            ['Clearance', telemetry.clearance === null ? '-' : telemetry.clearance.toFixed(1), 'm'],
          ].map(([label, value, unit]) => (
            <article className="metric" key={label}>
              <span>{label}</span>
              <div><strong>{value}</strong><small>{unit}</small></div>
            </article>
          ))}
        </section>

        <nav className="dashboard-tabs" aria-label="Dashboard sections">
          <div className="dashboard-tab-list" role="group" aria-label="Dashboard view">
            {dashboardTabs.map(([id, label]) => <button key={id} type="button" aria-pressed={dashboardTab === id} aria-controls={`dashboard-${id}`} onClick={() => switchDashboard(id)}>{label}</button>)}
          </div>
          <div className="dashboard-tab-status"><span className={`status ${running ? 'active' : ''}`}><i />{status}</span>{dashboardTab !== 'mission' && <button type="button" className="tab-run" onClick={toggleRunning}>{running ? 'Pause' : 'Start'}</button>}</div>
        </nav>
        {telemetry.threat?.emergency && <button type="button" className="dashboard-threat-alert" onClick={() => switchDashboard('safety')}>Marine safety alert - {telemetry.threat.action} · View protection</button>}
        <div className="dashboard-page" id="dashboard-mission" hidden={dashboardTab !== 'mission'}>
          <div className="mission-hero-grid">
            <section className="panel simulation hero-panel">
              <div className="panel-head">
                <h2>Underwater environment</h2>
                <span className={`status ${telemetry.blocked && running ? 'warning' : running ? 'active' : ''}`}><i />{status}</span>
              </div>
              <div className="viewport viewport-large">
                <div ref={host} className="ocean" />
                <div className="view-label">{views.find((v) => v.id === view)?.label} view</div>
                <div className="quick-collection">
                  <button type="button" className="quick-collect" disabled={!canCollect} onClick={requestCollection} aria-keyshortcuts="C" title="Collect reachable waste in manual mode">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v9m-4-4 4 4 4-4M5 14l2 7h10l2-7M4 14h16" /></svg>
                    <span>{telemetry.collection?.active ? 'Collecting' : 'Collect'}</span><kbd>C</kbd>
                  </button>
                  {collectionMessage && collectionMessage !== 'Ready' && (mode === 'manual' || mode === 'auto') && <span className="quick-feedback" role="status">{collectionMessage}</span>}
                </div>
                {powerOperating && mode === 'manual' && running && <div className="mobile-pilot">
                  <Joystick value={joystick} onChange={setJoystick} disabled={!running || !powerOperating}/>
                  <div className="depth-pad" aria-label="Touch depth controls">
                    {moves.filter(m=>m.id==='rise'||m.id==='dive').map(m=><button key={m.id} type="button" aria-label={m.label} data-held={drive.includes(m.id)} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);holdInput(`depth:${e.pointerId}`,m.id)}} onPointerUp={e=>releaseInput(`depth:${e.pointerId}`)} onPointerCancel={e=>releaseInput(`depth:${e.pointerId}`)} onLostPointerCapture={e=>releaseInput(`depth:${e.pointerId}`)} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();holdInput(`depthkey:${m.id}`,m.id)}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();releaseInput(`depthkey:${m.id}`)}}} onBlur={()=>releaseInput(`depthkey:${m.id}`)}><span aria-hidden="true">{m.id==='rise'?'↑':'↓'}</span><small>{m.label}</small></button>)}
                  </div>
                </div>}
                {view !== 'follow' && (
                  <div className="scene-note">
                    Drag to rotate
                    <span className="desktop-hint"> · Scroll to zoom</span>
                    <span className="touch-hint"> · Pinch to zoom</span>
                  </div>
                )}
              </div>
              <div className="toolbar">
                <div className="actions">
                  <button className="primary" onClick={toggleRunning}>{running ? 'Ⅱ Pause' : '▶ Start'}</button>
                  <button onClick={resetScene}>↺ Reset</button>
                </div>
                <div className="views" role="group" aria-label="Camera view">
                  {views.map((v) => <button key={v.id} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.label}</button>)}
                </div>
              </div>
            </section>

            <section ref={cameraPanel} className="panel camera-panel full-span-mobile">
              <div className="panel-head">
                <h2>Onboard camera</h2>
                <span className={`status ${cameraReady && cameraEnabled ? 'active' : ''}`}><i />{!cameraEnabled ? 'Paused' : cameraReady ? onboardView === 'collection' ? 'Collection view' : 'Forward view' : 'Connecting'}</span>
              </div>
              <canvas ref={capturedFeed} width={640} height={360} hidden aria-hidden="true"/>
              <div className={`vision-frames ${cameraView === 'compare' ? 'is-compare' : ''}`}>
                <div className="camera-screen" hidden={cameraView === 'enhanced'}>
                  <canvas ref={feed} width={640} height={360} aria-label="Raw underwater camera frame" />
                  {!cameraReady && <span className="camera-wait">Waiting for camera frame</span>}
                  <span className="camera-label">{vision.blur>0?`RAW - BLUR ${vision.blur}`:'RAW'}</span>
                </div>
                <div className="camera-screen" hidden={cameraView === 'raw'}>
                  <canvas ref={enhancedFeed} width={640} height={360} aria-label="Enhanced underwater camera frame" />
                  <canvas ref={annotationCanvas} className="scene-annotation-overlay" aria-hidden="true" />
                  {(!cameraReady || visionError) && <span className="camera-wait">{visionError ? 'Enhancement unavailable' : 'Waiting for camera frame'}</span>}
                  <span className="camera-label">ENHANCED · SIM LABELS</span>
                </div>
              </div>
              <div className="vision-tabs" role="group" aria-label="Camera output">
                {(['raw', 'enhanced', 'compare'] as const).map((v) => (
                  <button key={v} aria-pressed={cameraView === v} onClick={() => setCameraView(v)}>{v === 'raw' ? 'Raw' : v === 'enhanced' ? 'Enhanced' : 'Compare'}</button>
                ))}
              </div>
              <div className="camera-meta"><span>640 × 360 · Adaptive feed</span><span>{visionStats && cameraEnabled && !visionError ? `${visionStats.milliseconds.toFixed(1)} ms` : '-'}</span></div>
              <div className="camera-actions">
                <button disabled={!cameraReady} onClick={() => saveFrame('raw')}>Save raw</button>
                <button disabled={!cameraReady || visionError} onClick={() => saveFrame('enhanced')}>Save enhanced</button>
              </div>
            </section>
          </div>
          <div className="mission-controls-grid">
            <section className="panel control movement-panel">
              <div className="panel-head"><h2>Movement</h2></div>
              <div className="control-body movement-layout">
                <div className="movement-group movement-mode-group">
                  <span className="movement-group-label">Control mode</span>
                <div className="mode-switch" role="group" aria-label="Movement mode">
                  {(['manual', 'auto', 'cruise'] as const).map((m) => (
                    <button key={m} aria-pressed={mode === m} onClick={() => { if (m!==mode) { invalidateVision(); clearInputs(); setMode(m) } }}>
                      {m === 'manual' ? 'Manual' : m === 'auto' ? 'Auto' : 'Cruise'}
                    </button>
                  ))}
                </div>
                </div>
                {mode === 'manual' ? (
                  <div className="movement-group movement-key-group">
                    <span className="movement-group-label">Manual controls</span>
                    <div className="drive-grid" role="group" aria-label="Fish movement controls">
                      {moves.map((m) => (
                        <button
                          key={m.id}
                          className={`drive-${m.id}`}
                          disabled={!running || !powerOperating}
                          data-held={drive.includes(m.id)}
                          aria-label={m.label}
                          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); holdInput(`pointer:${e.pointerId}`, m.id) }}
                          onPointerUp={(e) => releaseInput(`pointer:${e.pointerId}`)}
                          onPointerCancel={(e) => releaseInput(`pointer:${e.pointerId}`)}
                          onLostPointerCapture={(e) => releaseInput(`pointer:${e.pointerId}`)}
                          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); holdInput(`button:${m.id}:${e.code}`, m.id) } }}
                          onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); releaseInput(`button:${m.id}:${e.code}`) } }}
                          onBlur={() => { releaseInput(`button:${m.id}:Space`); releaseInput(`button:${m.id}:Enter`) }}
                        >
                          <span aria-hidden="true">{m.glyph}</span>
                          <span className="movement-key-caption"><small>{m.label}</small><kbd>{m.key}</kbd></span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="movement-group movement-auto-group">
                    <span className="movement-group-label">{mode === 'auto' ? 'Autonomous control' : 'Cruise control'}</span>
                    <p className="hint cruise-hint">{mode === 'auto' ? visionNavigation ? 'Prioritizes YOLO-matched bottles, avoids rocks in 3D and collects other debris using simulated sensors.' : 'Searches, swims above or around rocks, and collects debris using simulated sensors.' : 'Follows a preset curved route with collision protection.'}</p>
                  </div>
                )}
                {mode === 'manual' && <p className="hint movement-hint">Combine movement keys. Press C to collect nearby waste.</p>}
              </div>
            </section>
            <section className="panel control">
              <div className="panel-head"><h2>Environment</h2></div>
              <div className="control-body">
                <div className="environment-presets" role="group" aria-label="Water environment">
                  {environmentIds.map(id => <button type="button" key={id} aria-pressed={environment === id} onClick={() => changeEnvironment(id)}>{environments[id].label}</button>)}
                </div>
                <label htmlFor="clarity">Water visibility <strong>{visibility}%</strong></label>
                <input id="clarity" type="range" min="10" max="100" value={visibility} onChange={(e) => setVisibility(Number(e.target.value))} />
                <div className="scale"><span>Murky</span><span>Clear</span></div>
                <label htmlFor="current-strength">Water current <strong>{currentStrength}%</strong></label>
                <input id="current-strength" type="range" min="0" max="100" value={currentStrength} onChange={(e)=>setCurrentStrength(Number(e.target.value))}/>
                <div className="scale"><span>Still</span><span>Strong</span></div>
                <div className="scale"><span>Flow {telemetry.current?.speed.toFixed(2) ?? '0.00'} m/s</span><span>Heading {Math.round(telemetry.current?.heading ?? 0)}° (+Z = 0°)</span></div>
                <div className="legend"><span><i className="fish-dot" /> Robotic fish</span><span><i className="waste-dot" /> Debris</span><span><i className="rock-dot" /> Obstacles</span></div>
              </div>
            </section>
            <CollectionPanel data={telemetry.collection} total={sceneCounts.waste} canCollect={canCollect} running={running} onCollect={requestCollection} />
          </div>
          <section className="mission-vision-section" aria-label="Vision and Python processing">
            <div className="mission-vision-heading"><h2>Vision &amp; Python</h2><span className="status"><i/>Auto-start enabled</span></div>
            <div className="vision-detail-grid vision-compact-stack">
          <StableDetectionPanel source={enhancedFeed} live={cameraReady && cameraEnabled && !visionError} frame={visionFrame} onEvidence={receiveEvidence} onCameraDemand={onDetectorDemand} key={reset} />
          <section className="panel vision-panel">
              <div className="panel-head"><h2>Image processing</h2><span className="sensor-state">{visionError ? 'Unavailable' : !cameraEnabled ? 'Paused' : visionStats ? 'Active' : 'Waiting'}</span></div>
              <div className="control-body"><div className="vision-summary"><span>{[vision.correction, vision.denoise, vision.contrast, vision.sharpen].filter(Boolean).length} / 4 enhancements enabled</span><span>Strength <strong>{vision.strength}%</strong></span><span>Edge clarity <strong>{visionStats?visionStats.clarityAfter.toFixed(1):'-'}</strong></span></div><details className="vision-settings-details"><summary>Image enhancement settings</summary><div className="vision-settings-grid">
                <div className="vision-options">
                  {([
                    { id: 'correction', label: 'Colour correction' },
                    { id: 'denoise', label: 'Noise reduction' },
                    { id: 'contrast', label: 'Contrast enhancement' },
                    { id: 'sharpen', label: 'Image sharpening' },
                  ] as const).map((option) => (
                    <label className="vision-toggle" key={option.id}>
                      <span>{option.label}</span>
                      <input type="checkbox" checked={vision[option.id]} onChange={(e) => changeVision({ ...vision, [option.id]: e.target.checked })} />
                    </label>
                  ))}
                </div>
                <div className="vision-sliders"><label htmlFor="vision-strength">Enhancement strength <strong>{vision.strength}%</strong></label>
                <input id="vision-strength" type="range" min="0" max="100" value={vision.strength} onChange={(e) => changeVision({ ...vision, strength: Number(e.target.value) })} />
                <div className="blur-settings">
                  <label htmlFor="camera-blur">Simulated camera blur <strong>{vision.blur} px</strong></label>
                  <input id="camera-blur" type="range" min="0" max="8" step="1" value={vision.blur} onChange={e=>changeVision({...vision,blur:Number(e.target.value)})}/>
                  <div className="scale"><span>Clear</span><span>Severe blur</span></div>
                  <div className="clarity-metrics"><div><span>Raw edge clarity</span><strong>{visionStats?visionStats.clarityBefore.toFixed(1):'-'}</strong></div><div><span>Enhanced edge clarity</span><strong>{visionStats?visionStats.clarityAfter.toFixed(1):'-'}</strong></div></div>
                  {visionStats && <p className="hint" role="status">{visionStats.clarityBefore<12?'Low edge detail - possible blur or low-texture scene':'Edge detail present'}</p>}
                  <p className="hint">Relative edge scores (0-100), not detection accuracy. Sharpening cannot recover lost detail. YOLO uses the enhanced feed; sensor-guided collection remains available.</p>
                </div>
                </div></div><button className="vision-reset enhancement-reset" onClick={() => changeVision(defaultVision)}>Reset enhancement</button>
                </details>
              </div>
            </section>
            </div>
          <PythonBackendPanel key={`${environment}:${reset}`} telemetry={telemetry} environment={environment} total={sceneCounts.waste} visible={dashboardTab === 'mission'} sceneAnnotations={sceneAnnotations} onCameraDemand={onPythonDemand} frameAt={cameraFrameAt} camera={feed} cameraLive={cameraReady && cameraEnabled} />
          </section>
        </div>
        <div className="dashboard-page" id="dashboard-navigation" hidden={dashboardTab !== 'navigation'}>
          {dashboardTab === 'navigation' && <div className="dashboard-pair-grid navigation-detail-grid">
          <NavigationPanel data={telemetry.navigation} active={running && (mode === 'auto' || !powerOperating)} blocked={telemetry.blocked} visionNavigation={visionNavigation} onSourceChange={changeNavigationSource} />
          <StableWaterQualityPanel samples={telemetry.waterSamples} />
          </div>}
        </div>
        <div className="dashboard-page" id="dashboard-safety" hidden={dashboardTab !== 'safety'}>
          {dashboardTab === 'safety' && <div className="dashboard-safety-grid" aria-label="Marine safety">
            <ThreatPanel data={telemetry.threat} />
            <section className="panel control collision-panel">
              <div className="panel-head"><h2>Collision protection</h2><span className="sensor-state">{telemetry.blocked && running ? 'Blocked' : 'Enabled'}</span></div>
              <div className="control-body safety">
                <span>Obstacles <strong>{sceneCounts.obstacles}</strong></span>
                <span>Safety stops <strong>{telemetry.stops}</strong></span>
                <span>Marine life nearby <strong>{telemetry.marine?.nearby ?? 0}</strong></span>
                <span>Nearest marine life <strong>{telemetry.marine?.nearest == null ? '-' : `${telemetry.marine.nearest.toFixed(1)} m`}</strong></span>
                <span>Marine safety holds <strong>{telemetry.marine?.holds ?? 0}</strong></span>
                <p className="hint" role="status">{telemetry.marine?.waiting ? 'Waiting for marine life to clear' : 'Marine life protection enabled - simulated proximity sensing.'}</p>
              </div>
            </section>
          </div>}
        </div>
        <div className="dashboard-page" id="dashboard-statistics" hidden={dashboardTab !== 'statistics'}>
          {dashboardTab === 'statistics' && <>
          <MissionReportPanel key={`${environment}:${reset}`} data={reportData} />
            <MissionStatisticsPanel samples={telemetry.missionLog?.samples} pickups={telemetry.missionLog?.pickups} total={sceneCounts.waste} running={reportData.running} />
          </>}
        </div>

        <footer className="project-footer">
          <div className="footer-project">
            <strong>RoboFish - 5th Semester PBL Project</strong>
            <span>Dayananda Sagar Academy of Technology and Management (DSATM)</span>
            <span>Department of CSE (Artificial Intelligence) - Computer Vision (BCA506)</span>
          </div>
          <div className="footer-team">
            <strong>Team members</strong>
            <span>Nikhil K</span>
            <span>Suhas PR</span>
            <span>Sunay Venkatesh Naik</span>
            <span>Syed Masood Ahmed</span>
          </div>
          <div className="footer-links">
            <strong>Project links</strong>
            <a href="https://github.com/Nikhil-Lucky/robofish" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-13-4 16"/></svg> GitHub repository</a>
            <span className="footer-meta">Project timeline · December 2026</span>
            <span className="footer-meta">Software simulation · virtual sensors</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
