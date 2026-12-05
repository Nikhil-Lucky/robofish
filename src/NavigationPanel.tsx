import type { NavigationSnapshot } from './navigation'
export default function NavigationPanel({data,active,blocked}:{data?:NavigationSnapshot;active:boolean;blocked:boolean}){
  const position=data?.position??{x:0,z:2.6}
  const path=[position,...(data?.path??[])]
  const status=blocked?'Safety stop':active?data?.status??'Searching':'Standby'
  const grid=Array.from({length:9},(_,i)=>-24+i*6)
  return <section className="panel navigation-panel">
    <div className="panel-head"><h2>Autonomous navigation</h2><span className={`status ${active?blocked?'warning':'active':''}`}><i/>{status}</span></div>
    <div className="control-body">
      <div className="nav-map"><svg viewBox="-27 -27 54 54" role="img" aria-label="Top-down map of planned path, robot, detected debris and obstacle safety zones">
        {grid.map(n=><g key={n} stroke="#234551" strokeWidth=".08"><path d={`M${n} -26V26 M-26 ${n}H26`}/></g>)}
        <rect x="-26" y="-26" width="52" height="52" fill="none" stroke="#4f6e76" strokeWidth=".14"/>
        {data?.obstacles.map((o,i)=><circle key={i} cx={o.x} cy={-o.z} r={o.radius} fill="#d8a76b" fillOpacity=".12" stroke="#d8a76b" strokeDasharray=".4 .35" strokeWidth=".12"/>)}
        {path.length>1&&<polyline points={path.map(p=>`${p.x},${-p.z}`).join(' ')} fill="none" stroke="#79ded1" strokeWidth=".35" strokeLinejoin="round" strokeDasharray=".75 .4"/>}
        {data?.discovered.map(d=><circle key={d.id} cx={d.x} cy={-d.z} r={data.target?.id===d.id?1.05:.65} fill={data.inspected.includes(d.id)?'#688c91':'#f2d589'} stroke={data.target?.id===d.id?'#fff':'none'} strokeWidth=".2"/>)}
        <g transform={`translate(${position.x} ${-position.z}) rotate(${(data?.heading??0)*180/Math.PI})`}><path d="M0 -1.5 1 1 0 .5 -1 1Z" fill="#8af4e6" stroke="#0b2933" strokeWidth=".15"/></g>
      </svg></div>
      <div className="nav-legend"><span><i className="nav-robot"/> Robot</span><span><i className="nav-route"/> Route</span><span><i className="nav-obstacle"/> Safety zone</span><span><i className="nav-debris"/> Debris</span></div>
      <div className="nav-metrics"><div><span>Located</span><strong>{data?.discovered.length??0}</strong></div><div><span>Approached</span><strong>{data?.inspected.length??0}</strong></div><div><span>Distance</span><strong>{(data?.distance??0).toFixed(1)} m</strong></div></div>
      <div className="nav-target"><span>Target</span><strong>{data?.target?.label??'—'}</strong></div>
      <div className="nav-target"><span>Route plans</span><strong>{data?.plans??0}</strong></div>
      <p className="hint">A* planner · simulated range and location sensors. Approached debris remains in the scene until collection is implemented.</p>
      {blocked&&active&&<p className="hint">Switch to manual to clear the obstacle, then resume Auto.</p>}
    </div>
  </section>
}
