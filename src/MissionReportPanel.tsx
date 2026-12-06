import { useState } from 'react'
import MissionReplay from './MissionReplayPanel'
import type { MissionLogSnapshot } from './missionLog'
import { downloadMissionReport } from './missionReport'
import type { MissionReportInput } from './missionReport'

export default function MissionReportPanel({ data }: { data: MissionReportInput }) {
  const [replay, setReplay] = useState<MissionLogSnapshot | null>(null)
  const seconds = Math.floor(data.missionSeconds ?? 0)
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const samples = data.missionLog?.samples.length ?? 0
  const collected = data.collection?.collected.length ?? 0
  const canExport = samples > 0
  return <section className="panel report-panel" id="mission-report">
    <div className="panel-head"><h2>Mission data</h2><span className="sensor-state">{data.running ? 'Recording' : samples ? 'Recorded' : 'Standby'}</span></div>
    <div className="control-body">
      <div className="report-stats">
        <div><span>Active time</span><strong>{time}</strong></div>
        <div><span>Distance travelled</span><strong>{(data.missionDistance ?? 0).toFixed(1)} m</strong></div>
        <div><span>Sensor samples</span><strong>{samples}</strong></div>
        <div><span>Waste collected</span><strong>{collected} / {data.total}</strong></div>
      </div>
      <div className="report-actions">
        <button className="vision-reset" disabled={!canExport} onClick={() => downloadMissionReport(data,'csv')}>Export CSV</button>
        <button className="vision-reset" disabled={!canExport} onClick={() => downloadMissionReport(data,'json')}>Export JSON</button>
      </div>
      <button className="vision-reset replay-open" disabled={!canExport} aria-expanded={Boolean(replay)} onClick={() => setReplay(replay ? null : data.missionLog ?? null)}>{replay ? 'Close replay' : 'Replay mission and analytics'}</button>
      {replay && <MissionReplay log={replay} environment={data.environment ?? 'ocean'} total={data.total} />}
      <p className="hint">Full active mission history, simulated sensor readings and individual pickups. Export before resetting or reloading.</p>
    </div>
  </section>
}
