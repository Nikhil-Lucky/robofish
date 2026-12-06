import { useState } from 'react'
import { NAV_BOUND, POLLUTION_CELL, pollutionZones, type NavigationSnapshot } from './navigation'
import { DOCK } from './power'

export default function NavigationPanel({ data, active, blocked, visionNavigation, onSourceChange }: { data?: NavigationSnapshot; active: boolean; blocked: boolean; visionNavigation:boolean; onSourceChange:(value:boolean)=>void }) {
  const [mapMode,setMapMode] = useState<'route'|'remaining'|'detected'>('remaining')
  const zones = pollutionZones(data?.discovered ?? [], data?.inspected ?? [])
  const hotspots = zones.filter(zone=>zone.remaining>=3).length
  const detected = zones.reduce((sum,zone)=>sum+zone.detected,0)
  const collected = zones.reduce((sum,zone)=>sum+zone.collected,0)
  const color = (count:number) => count===0?'#287c80':count===1?'#5bbd86':count===2?'#e6b64f':'#f06862'
  const position = data?.position ?? { x: 0, z: 2.6 }
  const path = [position, ...(data?.path ?? [])]
  const status = blocked ? 'Safety stop' : active ? data?.status ?? 'Searching' : 'Standby'
  const grid = Array.from({ length: 9 }, (_, i) => -NAV_BOUND + i * ((NAV_BOUND * 2) / 8))

  return (
    <section className="panel navigation-panel">
      <div className="panel-head"><h2>Autonomous navigation</h2><span className={`status ${active ? blocked ? 'warning' : 'active' : ''}`}><i />{status}</span></div>
      <div className="control-body">
        <div className="mode-switch navigation-source" role="group" aria-label="Navigation target source">
          <button type="button" aria-pressed={!visionNavigation} onClick={()=>onSourceChange(false)}>Sensor guided</button>
          <button type="button" aria-pressed={visionNavigation} onClick={()=>onSourceChange(true)}>YOLO assisted</button>
        </div>
        <div className="mode-switch pollution-switch" role="group" aria-label="Pollution map view">
          <button type="button" aria-pressed={mapMode==='route'} onClick={()=>setMapMode('route')}>Route</button>
          <button type="button" aria-pressed={mapMode==='remaining'} onClick={()=>setMapMode('remaining')}>Remaining</button>
          <button type="button" aria-pressed={mapMode==='detected'} onClick={()=>setMapMode('detected')}>Detected</button>
        </div>
        <div className="nav-map">
          <svg viewBox={`${-NAV_BOUND - 3} ${-NAV_BOUND - 3} ${NAV_BOUND * 2 + 6} ${NAV_BOUND * 2 + 6}`} role="img" aria-label={`Top-down navigation map, ${mapMode} view`}>
            {mapMode!=='route' && zones.map(zone=>{
              const count=mapMode==='detected'?zone.detected:zone.remaining
              return <rect key={`${zone.x},${zone.z}`} x={zone.x+.35} y={-zone.z-POLLUTION_CELL+.35} width={POLLUTION_CELL-.7} height={POLLUTION_CELL-.7} rx="1" fill={color(count)} fillOpacity={count===0?.25:.43} stroke={color(count)} strokeWidth=".25"><title>{`Detected: ${zone.detected}; collected: ${zone.collected}; remaining: ${zone.remaining}`}</title></rect>
            })}
            {grid.map((n) => <g key={n} stroke="#234551" strokeWidth=".14"><path d={`M${n} ${-NAV_BOUND}V${NAV_BOUND} M${-NAV_BOUND} ${n}H${NAV_BOUND}`} /></g>)}
            <rect x={-NAV_BOUND} y={-NAV_BOUND} width={NAV_BOUND * 2} height={NAV_BOUND * 2} fill="none" stroke="#4f6e76" strokeWidth=".22" />
            {data?.obstacles.map((o, i) => <circle key={i} cx={o.x} cy={-o.z} r={o.radius} fill="#d8a76b" fillOpacity=".12" stroke="#d8a76b" strokeDasharray=".7 .55" strokeWidth=".18" />)}
            <rect x={DOCK.x-1.9} y={-DOCK.z-1.9} width="3.8" height="3.8" rx=".6" stroke="#9bd1ff" strokeWidth=".4" fill="#286a91" />
            {path.length > 1 && <polyline points={path.map((p) => `${p.x},${-p.z}`).join(' ')} fill="none" stroke="#79ded1" strokeWidth=".45" strokeLinejoin="round" strokeDasharray="1.1 .65" />}
            {data?.discovered.map((d) => <circle key={d.id} cx={d.x} cy={-d.z} r={data.target?.id === d.id ? 1.45 : .95} fill={data.inspected.includes(d.id) ? '#688c91' : '#f2d589'} stroke={data.target?.id === d.id ? '#fff' : 'none'} strokeWidth=".25" />)}
            <g transform={`translate(${position.x} ${-position.z}) rotate(${(data?.heading ?? 0) * 180 / Math.PI})`}><path d="M0 -1.8 1.2 1.2 0 .5 -1.2 1.2Z" fill="#8af4e6" stroke="#0b2933" strokeWidth=".18" /></g>
          </svg>
        </div>
        <div className="nav-legend"><span><i className="nav-robot" /> Robot</span><span><i className="nav-route" /> Route</span><span><i className="nav-obstacle" /> Safety zone</span><span><i style={{background:'#9bd1ff'}}/> Dock</span><span><i className="nav-debris" /> Debris</span></div>
        {mapMode!=='route' && <div className="nav-legend pollution-legend"><span><i style={{background:'#287c80'}}/> Cleared known waste</span><span><i style={{background:'#5bbd86'}}/> 1</span><span><i style={{background:'#e6b64f'}}/> 2</span><span><i style={{background:'#f06862'}}/> 3+ items</span><span>Blank = unknown</span></div>}
        <div className="nav-metrics"><div><span>Located</span><strong>{data?.discovered.length ?? 0}</strong></div><div><span>Collected</span><strong>{data?.inspected.length ?? 0}</strong></div><div><span>Distance</span><strong>{(data?.distance ?? 0).toFixed(1)} m</strong></div></div>
        <div className="nav-target"><span>Target</span><strong>{data?.target ? `${data.target.label} · ${data.targetSource === 'YOLO' ? 'YOLO match' : 'Simulated sensor'}` : '-'}</strong></div>
        <div className="nav-target"><span>Known hotspots (3+ remaining)</span><strong>{hotspots}</strong></div>
        <div className="nav-target"><span>Detected waste removed</span><strong>{detected ? Math.round(collected/detected*100)+'%' : '-'}</strong></div>
        <div className="nav-target"><span>Vertical routes planned</span><strong>{data?.verticalRoutes ?? 0}</strong></div>
        <div className="nav-target"><span>Route plans</span><strong>{data?.plans ?? 0}</strong></div>
        <p className="hint">{visionNavigation?'YOLO matches take priority, then known waste density and distance. Simulated sensors fill detection gaps. Start detection to enable AI matches.':'Known waste density and distance guide targets. 3D avoidance with A* fallback. Simulated range sensing.'}</p>
        <p className="hint">Map uses 20 × 20 m cells and only discovered debris. Detected includes past pickups; Remaining shows known waste still present. Unknown cells are not assumed clean.</p>
        {blocked && active && <p className="hint">Switch to manual to clear the obstacle, then resume Auto.</p>}
      </div>
    </section>
  )
}
