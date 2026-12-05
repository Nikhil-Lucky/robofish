import { createMissionReport, missionCsv } from './missionReport'
import type { MissionReportInput } from './missionReport'

function downloadReport(content: string, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function MissionReportPanel({ data }: { data: MissionReportInput }) {
  const seconds = Math.floor(data.missionSeconds ?? 0)
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  function save(format: 'csv' | 'json') {
    const now = new Date().toISOString()
    const report = createMissionReport(data, now)
    const filename = `robofish-mission-${now.replace(/[:.]/g, '-')}.${format}`
    if (format === 'csv') downloadReport('\uFEFF' + missionCsv(report), 'text/csv;charset=utf-8', filename)
    else downloadReport(JSON.stringify(report, null, 2), 'application/json', filename)
  }
  return <section className="panel report-panel">
    <div className="panel-head"><h2>Mission report</h2><span className="sensor-state">Session</span></div>
    <div className="control-body">
      <div className="report-stats">
        <div><span>Active time</span><strong>{time}</strong></div>
        <div><span>Distance travelled</span><strong>{(data.missionDistance ?? 0).toFixed(1)} m</strong></div>
      </div>
      <div className="report-actions">
        <button className="vision-reset" onClick={() => save('csv')}>Download CSV</button>
        <button className="vision-reset" onClick={() => save('json')}>Download JSON</button>
      </div>
      <p className="hint">Current session results. JSON includes collected items and recent sensor samples.</p>
    </div>
  </section>
}
