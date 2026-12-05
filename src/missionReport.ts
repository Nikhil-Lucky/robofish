import type { CollectionSnapshot } from './collection'
import type { NavigationSnapshot } from './navigation'
import type { WaterSample } from './waterQuality'

export type MissionReportInput = {
  total: number
  running: boolean
  mode: 'manual' | 'auto' | 'cruise'
  visionNavigation: boolean
  visibility: number
  status: string
  missionSeconds?: number
  missionDistance?: number
  depth: number
  stops: number
  navigation?: NavigationSnapshot
  collection?: CollectionSnapshot
  waterSamples?: readonly WaterSample[]
}
const rounded = (n: number) => Math.round(n * 100) / 100
export function createMissionReport(input: MissionReportInput, exportedAt: string) {
  const items = input.collection?.collected ?? []
  const categories: Record<string, number> = {}
  for (const item of items) categories[item.label] = (categories[item.label] ?? 0) + 1
  const collected = items.length
  const remaining = Math.max(0, input.total - collected)
  const samples = input.waterSamples ?? []
  return {
    project: 'RoboFish',
    schemaVersion: 1,
    exportedAt,
    environment: 'Software simulation',
    mode: input.mode,
    navigationMode: input.visionNavigation ? 'YOLO assisted with simulated sensor fallback' : 'Simulated sensor guided',
    status: input.status,
    running: input.running,
    activeSimulationSeconds: rounded(input.missionSeconds ?? 0),
    distanceTravelledM: rounded(input.missionDistance ?? 0),
    depthM: rounded(input.depth),
    visibilityPercent: input.visibility,
    safetyStops: input.stops,
    routePlans: input.navigation?.plans ?? 0,
    locatedByAutonomousNavigation: input.navigation?.discovered.length ?? 0,
    totalWaste: input.total,
    collected,
    remaining,
    cleanedPercent: input.total > 0 ? rounded(100 * collected / input.total) : 0,
    collectionByCategory: categories,
    collectedItems: items.map(item => ({ id: item.id, category: item.label, xM: item.x, zM: item.z })),
    waterSampleSource: 'Simulated values, not physical measurements',
    waterSamples: samples.map(sample => ({ ...sample })),
    limitations: 'YOLOX COCO model; matched bottle detections only. Collection and localization use simulated hardware and may use sensor fallback. Sensor history contains at most 120 recent samples.',
  }
}
export type MissionReport = ReturnType<typeof createMissionReport>
const csvCell = (value: string | number | boolean) => `"${String(value).replace(/"/g, '""')}"`
export function missionCsv(report: MissionReport) {
  const rows: (string | number | boolean)[][] = [
    ['Section', 'Metric', 'Value', 'Unit'],
    ['Mission', 'Project', report.project, ''],
    ['Mission', 'Exported at (UTC)', report.exportedAt, ''],
    ['Mission', 'Environment', report.environment, ''],
    ['Mission', 'Movement mode', report.mode, ''],
    ['Mission', 'Navigation mode', report.navigationMode, ''],
    ['Mission', 'Status', report.status, ''],
    ['Mission', 'Running', report.running, ''],
    ['Mission', 'Active simulation time', report.activeSimulationSeconds, 's'],
    ['Mission', 'Total distance travelled', report.distanceTravelledM, 'm'],
    ['Mission', 'Depth', report.depthM, 'm'],
    ['Mission', 'Visibility', report.visibilityPercent, '%'],
    ['Mission', 'Safety stops', report.safetyStops, 'count'],
    ['Navigation', 'Route plans', report.routePlans, 'count'],
    ['Navigation', 'Located', report.locatedByAutonomousNavigation, 'items'],
    ['Collection', 'Total waste', report.totalWaste, 'items'],
    ['Collection', 'Collected', report.collected, 'items'],
    ['Collection', 'Remaining', report.remaining, 'items'],
    ['Collection', 'Cleaned', report.cleanedPercent, '%'],
  ]
  for (const [category, count] of Object.entries(report.collectionByCategory)) rows.push(['Waste category', category, count, 'items'])
  const latest = report.waterSamples.at(-1)
  if (latest) rows.push(
    ['Water quality (simulated)', 'Sample time', latest.seconds, 's'],
    ['Water quality (simulated)', 'pH', latest.ph, 'pH'],
    ['Water quality (simulated)', 'Turbidity', latest.turbidity, 'NTU'],
    ['Water quality (simulated)', 'Temperature', latest.temperature, '°C'],
    ['Water quality (simulated)', 'Dissolved oxygen', latest.oxygen, 'mg/L'],
  )
  rows.push(['Notes', 'Limitations', report.limitations, ''])
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
