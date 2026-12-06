import { STORAGE_CAPACITY } from './collection'
import type { CollectionSnapshot } from './collection'

export default function CollectionPanel({ data, total, canCollect, onCollect, running }: { data?: CollectionSnapshot; total: number; canCollect: boolean; onCollect: () => void; running: boolean }) {
  const items = data?.collected ?? []
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item.label, (counts.get(item.label) ?? 0) + 1)
  const percent = total ? Math.round(items.length / total * 100) : 0
  return <section className="panel collection-panel">
    <div className="panel-head"><h2>Waste collection</h2><span className="sensor-state">{data?.active ? running ? 'Collecting' : 'Paused' : items.length === total ? 'Complete' : 'Ready'}</span></div>
    <div className="control-body">
      <div className="nav-metrics"><div><span>Collected</span><strong>{items.length}</strong></div><div><span>Remaining</span><strong>{total-items.length}</strong></div><div><span>Cleaned</span><strong>{percent}%</strong></div></div>
      <label>Onboard storage <strong>{data?.onboard ?? 0} / {data?.capacity ?? STORAGE_CAPACITY} items</strong></label>
      <progress className="collection-progress" aria-label="Virtual storage occupancy" max={data?.capacity ?? STORAGE_CAPACITY} value={data?.onboard ?? 0}/>
      <div className="nav-target"><span>Unloaded at dock</span><strong>{data?.unloaded ?? 0} items</strong></div>
      {data?.active && <><div className="nav-target"><span>Picking up</span><strong>{data.active.label}</strong></div><progress className="collection-progress" aria-label="Pickup progress" max={1} value={data.progress}/></>}
      {Array.from(counts, ([name,count]) => <div className="nav-target" key={name}><span>{name}</span><strong>{count}</strong></div>)}
      <button className="vision-reset" disabled={!canCollect || !!data?.active} onClick={onCollect}>Collect nearby waste</button>
      <p className="hint" aria-live="polite">{data?.active ? 'Manipulator deployed' : data?.message ?? 'Ready'}. Auto mode collects waste at each target; in Manual, press C or Collect to pick up reachable waste.</p>
    </div>
  </section>
}
