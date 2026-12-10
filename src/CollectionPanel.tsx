import { STORAGE_CAPACITY } from './collection'
import type { CollectionSnapshot } from './collection'

export default function CollectionPanel({ data, total, canCollect, onCollect, running }: { data?: CollectionSnapshot; total: number; canCollect: boolean; onCollect: () => void; running: boolean }) {
  const items = data?.collected ?? []
  const percent = total ? Math.round(items.length / total * 100) : 0
  return <section className="panel collection-panel">
    <div className="panel-head"><h2>Waste collection</h2><span className="sensor-state">{data?.active ? running ? 'Collecting' : 'Paused' : items.length === total ? 'Complete' : 'Ready'}</span></div>
    <div className="control-body collection-layout">
      <div className="nav-metrics"><div><span>Collected</span><strong>{items.length}</strong></div><div><span>Remaining</span><strong>{total-items.length}</strong></div><div><span>Cleaned</span><strong>{percent}%</strong></div></div>
      <label>Onboard storage <strong>{data?.onboard ?? 0} / {data?.capacity ?? STORAGE_CAPACITY} items</strong></label>
      <progress className="collection-progress" aria-label="Virtual storage occupancy" max={data?.capacity ?? STORAGE_CAPACITY} value={data?.onboard ?? 0}/>
      <div className="collection-service-row">
        <div className="collection-service-item"><span>Unloaded at dock</span><strong>{data?.unloaded ?? 0} items</strong></div>
        <div className="collection-service-item collection-pickup-slot">
          <span>Pickup <strong>{data?.active?.label ?? 'Standby'}</strong></span>
          <progress className="collection-progress" aria-label="Pickup progress" max={1} value={data?.active ? data.progress : 0}/>
        </div>
      </div>
      <button className="vision-reset" disabled={!canCollect || !!data?.active} onClick={onCollect}>Collect nearby waste</button>
      <p className="hint collection-hint"><span className="collection-status-line" aria-live="polite">{data?.active ? 'Manipulator deployed' : data?.message ?? 'Ready'}.</span><span>Auto collects automatically; in Manual, press C or Collect.</span></p>
    </div>
  </section>
}
