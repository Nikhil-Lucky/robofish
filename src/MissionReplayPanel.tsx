import { memo, useEffect, useMemo, useState } from 'react'
import type { MissionLogSnapshot } from './missionLog'
import type { EnvironmentId } from './environments'
import { generateWorld } from './worldLayout'
import { NAV_BOUND } from './navigation'
import { DOCK } from './power'
import { cleaningAnalytics, replayPoints, sampleAtTime } from './missionReplay'
import './replay.css'

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
function MissionReplay({ log, environment, total }: { log: MissionLogSnapshot; environment: EnvironmentId; total: number }) {
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(4)
  const samples = log.samples
  const duration = samples.at(-1)?.seconds ?? 0
  const start = samples[0]?.seconds ?? 0
  const cursor = Math.max(start, Math.min(duration, position))
  const active = playing && cursor < duration
  const stats = useMemo(() => cleaningAnalytics(samples, log.pickups, total), [samples, log.pickups, total])
  const points = useMemo(() => replayPoints(samples), [samples])
  const world = useMemo(() => generateWorld(environment), [environment])
  const route = useMemo(() => points.map(s => `${s.x},${s.z}`).join(' '), [points])
  const chart = useMemo(() => points.map(s => `${duration > start ? 100 * (s.seconds - start) / (duration - start) : 0},${100 - 100 * s.collected / Math.max(1, total)}`).join(' '), [points, duration, start, total])
  const sample = sampleAtTime(samples, cursor)
  useEffect(() => {
    if (!active) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = (now - last) / 1000 * rate
      last = now
      setPosition(p => Math.min(duration, Math.max(start, p) + delta))
    }, 100)
    return () => window.clearInterval(timer)
  }, [active, duration, rate, start])
  if (!sample) return null
  const pickups = log.pickups.filter(p => p.seconds <= cursor)
  return <div className="replay-content">
    <div className="replay-title"><strong>Mission replay</strong><span>Recorded route</span></div>
    <svg className="replay-map" viewBox={`${-NAV_BOUND} ${-NAV_BOUND} ${NAV_BOUND * 2} ${NAV_BOUND * 2}`} role="img" aria-label="Top-down recorded robot route, rocks, dock and collected debris">
      <rect x={-NAV_BOUND} y={-NAV_BOUND} width={NAV_BOUND*2} height={NAV_BOUND*2} fill="#0a2631" />
      {Array.from({length: 9}, (_, i) => -80 + i * 20).map(n => <path key={n} d={`M${n} ${-NAV_BOUND}V${NAV_BOUND} M${-NAV_BOUND} ${n}H${NAV_BOUND}`} stroke="#24434d" strokeWidth=".5" />)}
      {world.rocks.map(([x,z,r], i) => <circle key={i} cx={x} cy={z} r={r*1.45} fill="#5c6a68" opacity=".7" />)}
      <rect x={DOCK.x-2} y={DOCK.z-2} width="4" height="4" rx=".6" fill="#79baf5" />
      <polyline points={route} stroke="#75d8c9" strokeOpacity=".65" strokeWidth="1.1" strokeLinejoin="round" fill="none" />
      {pickups.map(p => <circle key={p.id} cx={p.x} cy={p.z} r="1.4" fill="#f5cb77" />)}
      <circle cx={sample.x} cy={sample.z} r="3" fill="#79ddce" stroke="#edfffa" strokeWidth=".8" />
    </svg>
    <div className="replay-legend"><span>● Robot</span><span>● Pickups</span><span>■ Dock</span></div>
    <div className="replay-title"><strong>{formatTime(cursor)} / {formatTime(duration)}</strong><span>{sample.collected} / {total} collected</span></div>
    <input aria-label="Replay time" type="range" min={start} max={Math.max(start + .001, duration)} step="any" value={cursor} disabled={duration <= start} onChange={e => {setPlaying(false);setPosition(Number(e.target.value))}} />
    <div className="replay-controls">
      <button className="vision-reset" disabled={duration <= start} onClick={() => {if(active){setPlaying(false)}else{if(cursor >= duration)setPosition(start);setPlaying(true)}}}>{active ? 'Pause' : 'Play'}</button>
      <button className="vision-reset" onClick={() => {setPlaying(false);setPosition(start)}}>Restart</button>
      <select aria-label="Playback speed" value={rate} onChange={e => setRate(Number(e.target.value))}>{[1,2,4,8,16].map(n => <option key={n} value={n}>{n}x</option>)}</select>
    </div>
    <div className="report-stats"><div><span>Recorded depth</span><strong>{sample.depth.toFixed(1)} m</strong></div><div><span>Battery</span><strong>{sample.batteryPercent == null ? 'N/A' : `${sample.batteryPercent.toFixed(0)}%`}</strong></div><div><span>Unloaded</span><strong>{sample.unloadedCount ?? 0}</strong></div><div><span>Dock visits</span><strong>{sample.dockVisits ?? 0}</strong></div></div>
    <div className="replay-title"><strong>Cleaning analytics</strong><span>{stats.cleaned.toFixed(0)}% cleaned</span></div>
    <svg className="replay-chart" viewBox="-2 -3 104 106" preserveAspectRatio="none" role="img" aria-label="Cumulative collected waste over recorded mission time">
      {[0,25,50,75,100].map(y => <path key={y} d={`M0 ${y}H100`} stroke="#34515b" strokeWidth=".5"/>)}
      <polyline points={chart} fill="none" stroke="#79ddce" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
    <div className="replay-title"><span>Start</span><span>Collection progress (0-100%)</span><span>End</span></div>
    <div className="report-stats"><div><span>Items / active min</span><strong>{stats.itemsPerMinute.toFixed(1)}</strong></div><div><span>Distance / item</span><strong>{stats.distancePerItem == null ? 'N/A' : `${stats.distancePerItem.toFixed(1)} m`}</strong></div><div><span>Lowest recorded battery</span><strong>{stats.minBattery == null ? 'N/A' : `${stats.minBattery.toFixed(0)}%`}</strong></div><div><span>Total unloaded</span><strong>{stats.unloaded}</strong></div></div>
    {Object.entries(stats.categories).map(([category,count]) => <div className="replay-category" key={category}><span>{category}</span><div><i style={{width:`${100*count/Math.max(1,stats.collected)}%`}} /></div><strong>{count}</strong></div>)}
    <p className="hint">Replay uses a snapshot of recorded positions (about one sample per simulation second). It does not control the live robot. Close and reopen to refresh.</p>
  </div>
}

export default memo(MissionReplay)
