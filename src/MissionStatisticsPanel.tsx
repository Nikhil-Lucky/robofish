import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { MissionSample, PickupEvent } from './missionLog'
import { statisticPoints, statisticSummary, statisticDomain, statTime, type StatisticKey, type StatPoint } from './missionStatistics'
import './mission-statistics.css'

const EMPTY_SAMPLES: readonly MissionSample[] = []
const EMPTY_PICKUPS: readonly PickupEvent[] = []
const teal = '#79ded1', blue = '#82baf5', gold = '#f0c583', rose = '#f29ca9'
type Line = { key: StatisticKey; label: string; color: string; dashed?: boolean }
type ChartSpec = { title: string; unit: string; lines: readonly Line[]; digits: number; fixed?: readonly [number,number]; count?: boolean }
const collectionLines: readonly Line[] = [{key:'collected',label:'Collected',color:teal},{key:'unloadedCount',label:'Unloaded',color:blue,dashed:true}]
const charts: readonly ChartSpec[] = [
  {title:'Battery & hull integrity',unit:'%',digits:0,fixed:[0,100],lines:[{key:'batteryPercent',label:'Battery',color:teal},{key:'robotHealth',label:'Hull integrity',color:gold,dashed:true}]},
  {title:'Marine threat encounters',unit:'events',digits:0,count:true,lines:[{key:'threatEncounters',label:'Encounters',color:gold},{key:'defenceActivations',label:'Deterrent activations',color:rose,dashed:true}]},
  {title:'Water pH',unit:'pH',digits:2,lines:[{key:'ph',label:'pH',color:teal}]},
  {title:'Water turbidity',unit:'NTU',digits:1,lines:[{key:'turbidity',label:'Turbidity',color:gold}]},
  {title:'Water temperature',unit:'°C',digits:1,lines:[{key:'temperature',label:'Temperature',color:rose}]},
  {title:'Dissolved oxygen',unit:'mg/L',digits:2,lines:[{key:'oxygen',label:'Oxygen',color:blue}]},
]

const Plot = memo(function Plot({spec,samples}: {spec: ChartSpec; samples: readonly MissionSample[]}) {
  const series = useMemo(()=>spec.lines.map(line=>({...line,points:statisticPoints(samples,line.key)})),[samples,spec.lines])
  const [lo,hi] = statisticDomain(series.flatMap(s=>s.points),spec.fixed,spec.count)
  const start = samples[0]?.seconds ?? 0
  const end = Math.max(samples.at(-1)?.seconds ?? start,start+1)
  const duration = end-start
  const x = (p: StatPoint) => 53 + Math.max(0,Math.min(1,(p.seconds-start)/duration))*339
  const y = (v:number) => 130 - Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*110
  const latest = samples.at(-1)
  const hasData = series.some(s=>s.points.some(p=>p.value!==null))
  return <article className="panel statistics-card">
    <div className="statistics-card-head"><h3>{spec.title}</h3><span>{spec.unit}</span></div>
    <div className="statistics-legend">
      {series.map(s=>{const value=latest?.[s.key]; return <div key={s.key}><span className="statistics-series-label"><i style={{borderColor:s.color,borderTopStyle:s.dashed?'dashed':'solid'}}/>{s.label}</span><strong>{typeof value==='number'&&Number.isFinite(value)?value.toFixed(spec.digits):'-'}</strong></div>})}
    </div>
    <div className="statistics-chart">
      {hasData ? <svg viewBox="0 0 410 166" role="img" aria-label={`${spec.title}, plotted against active mission time`}>
        {[0,.5,1].map(f=>{const value=lo+(hi-lo)*f;return <g key={f}><line x1="53" x2="392" y1={y(value)} y2={y(value)} className="statistics-gridline"/><text x="46" y={y(value)+4} textAnchor="end">{value.toFixed(spec.digits)}</text></g>})}
        {(duration<2?[0,1]:[0,.5,1]).map(f=><g key={f}><line x1={53+f*339} x2={53+f*339} y1="20" y2="130" className="statistics-gridline"/><text x={53+f*339} y="151" textAnchor={f===0?'start':f===1?'end':'middle'}>{statTime(start+f*(end-start))}</text></g>)}
        {series.map(s=>{let pen=false;const path=s.points.map(p=>{if(p.value===null){pen=false;return ''}const cmd=pen?'L':'M';pen=true;return `${cmd}${x(p).toFixed(2)} ${y(p.value).toFixed(2)}`}).join(' '); const last=s.points.at(-1);return <g key={s.key}><path d={path} stroke={s.color} strokeDasharray={s.dashed?'6 4':undefined} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>{last&&last.value!==null&&<circle cx={x(last)} cy={y(last.value)} r="3.2" fill={s.color}/>}</g>})}
      </svg>:<div className="statistics-empty">Start a mission to record statistics.</div>}
    </div>
    <div className="statistics-axis-caption">Active mission time (mm:ss)</div>
  </article>
})

const StatisticsGrid = memo(function StatisticsGrid({samples,pickups,total}: {samples:readonly MissionSample[]; pickups:readonly PickupEvent[]; total:number}) {
  const summary=useMemo(()=>statisticSummary(samples,pickups,total),[samples,pickups,total])
  const collectionSpec=useMemo<ChartSpec>(()=>({title:'Waste collection progress',unit:'items',digits:0,lines:collectionLines,fixed:[0,Math.max(1,total)]}),[total])
  const hasData=samples.length>0
  const max=Math.max(1,...summary.categories.map(([,n])=>n))
  return <>
    <div className="statistics-kpis">
      {[
        ['Waste collected',hasData?`${summary.collected} / ${total}`:'-'],
        ['Collection progress',hasData?`${summary.completion.toFixed(1)}%`:'-'],
        ['Items per minute',hasData?summary.perMinute.toFixed(2):'-'],
        ['Distance per item',summary.distancePerItem===null?'-':`${summary.distancePerItem.toFixed(1)} m`],
      ].map(([label,value])=><div className="metric statistics-kpi" key={label}><span>{label}</span><div><strong>{value}</strong></div></div>)}
    </div>
    <div className="statistics-grid">
      <Plot spec={collectionSpec} samples={samples}/>
      <Plot spec={charts[0]} samples={samples}/>
      <Plot spec={charts[1]} samples={samples}/>
      <article className="panel statistics-card statistics-category-card">
        <div className="statistics-card-head"><h3>Waste by category</h3><span>items</span></div>
        <div className="statistics-legend"><div><span>Recorded pickups</span><strong>{hasData?summary.categories.reduce((n,[,count])=>n+count,0):'-'}</strong></div></div>
        <div className="statistics-categories" aria-label="Waste category distribution">
          {summary.categories.length?summary.categories.map(([label,count])=><div className="statistics-category" key={label}><span>{label}</span><div className="statistics-bar" aria-hidden="true"><i style={{width:`${count/max*100}%`}}/></div><strong>{count}</strong></div>):<div className="statistics-empty">Collect waste to see the category breakdown.</div>}
        </div>
        <div className="statistics-axis-caption">Recorded pickup events</div>
      </article>
      {charts.slice(2).map(spec=><Plot key={spec.title} spec={spec} samples={samples}/>)}
    </div>
  </>
})

export default memo(function MissionStatisticsPanel({samples=EMPTY_SAMPLES,pickups=EMPTY_PICKUPS,total,running}: {samples?:readonly MissionSample[];pickups?:readonly PickupEvent[];total:number;running:boolean}) {
  const root=useRef<HTMLElement>(null)
  const [near,setNear]=useState(()=>typeof IntersectionObserver==='undefined')
  useEffect(()=>{
    const node=root.current
    if(!node||typeof IntersectionObserver==='undefined')return
    const observer=new IntersectionObserver(entries=>setNear(entries.some(e=>e.isIntersecting)),{rootMargin:'350px 0px'})
    observer.observe(node)
    return ()=>observer.disconnect()
  },[])
  return <section ref={root} className="mission-statistics" id="mission-statistics" aria-labelledby="statistics-heading">
    <div className="statistics-heading"><div><h2 id="statistics-heading">Mission statistics</h2><p>Live performance, marine safety and virtual water quality readings.</p></div><span className={`statistics-recording status ${running?'active':''}`}><i/>{running?'Recording':samples.length?'Recorded':'Standby'} · {samples.length.toLocaleString()} samples</span></div>
    {samples.length > 0 ? <StatisticsGrid samples={near?samples:EMPTY_SAMPLES} pickups={near?pickups:EMPTY_PICKUPS} total={total}/> : <div className="panel statistics-wait">Start a mission to record live graphs and collection statistics.</div>}
    <p className="statistics-note">Charts use recorded active mission samples (about once per simulation second). Long histories are condensed for display; CSV and JSON exports retain the original samples. All water quality, hull integrity and marine deterrent readings are simulated. Collection progress measures debris removed, not water chemistry improvement.</p>
  </section>
})
