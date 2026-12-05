import type { WaterSample } from './waterQuality'
import { waterCsv } from './waterQuality'
import './water-quality.css'

const metrics = [
  { key: 'ph', label: 'pH', unit: 'pH', digits: 2 },
  { key: 'turbidity', label: 'Turbidity', unit: 'NTU', digits: 1 },
  { key: 'temperature', label: 'Temperature', unit: '°C', digits: 1 },
  { key: 'oxygen', label: 'Dissolved oxygen', unit: 'mg/L', digits: 2 },
] as const

function sparkline(samples: readonly WaterSample[], key: typeof metrics[number]['key']) {
  if (samples.length < 2) return ''
  const values = samples.map(s => s[key])
  const lo = Math.min(...values), hi = Math.max(...values)
  const span = Math.max(hi - lo, .1)
  return values.map((v, i) => `${(i / (values.length - 1) * 116 + 2).toFixed(2)},${(27 - (v - lo) / span * 22).toFixed(2)}`).join(' ')
}

export default function WaterQualityPanel({ samples }: { samples?: readonly WaterSample[] }) {
  const history = samples ?? []
  const current = history.at(-1)
  function download() {
    if (!history.length) return
    const url = URL.createObjectURL(new Blob([waterCsv(history)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `robofish-water-samples-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <section className="panel water-panel" aria-label="Water quality monitoring">
    <div className="panel-head"><h2>Water quality</h2><span className={`status ${current ? 'active' : ''}`}><i />{current ? 'Simulated live' : 'Waiting'}</span></div>
    <div className="control-body">
      <div className="water-metrics">
        {metrics.map(metric => {
          const points = sparkline(history, metric.key)
          return <article key={metric.key} className="water-reading">
            <span>{metric.label}</span>
            <div className="water-value"><strong>{current ? current[metric.key].toFixed(metric.digits) : '-'}</strong><small>{metric.unit}</small></div>
            <svg viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true" className="water-trend"><path d="M2 27H118" stroke="#37525b" strokeWidth=".8" fill="none" />{points && <polyline points={points} stroke="#79ded1" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}</svg>
          </article>
        })}
      </div>
      <div className="water-details"><span>Sample depth</span><strong>{current ? `${current.depth.toFixed(1)} m` : '-'}</strong></div>
      <div className="water-details"><span>Recent samples</span><strong>{history.length} / 120</strong></div>
      <button className="vision-reset" disabled={!current} onClick={download}>Download sensor data</button>
      <p className="hint">Virtual readings sampled once per simulation second, including in standby. Values are illustrative, not measured water chemistry.</p>
    </div>
  </section>
}
