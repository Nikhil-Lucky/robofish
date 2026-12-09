import { environments, type EnvironmentId } from './environments'
import type { CollectionSnapshot } from './collection'
import { POLLUTION_CELL, pollutionZones, type NavigationSnapshot } from './navigation'
import type { WaterSample } from './waterQuality'
import type { MissionLogSnapshot } from './missionLog'
import type { PowerSnapshot } from './power'
import type { ThreatSnapshot } from './threatProtection'

export type MissionReportInput = {
  environment?: EnvironmentId
  power?: PowerSnapshot
  threat?: ThreatSnapshot
  total: number
  running: boolean
  mode: 'manual' | 'auto' | 'cruise'
  visionNavigation: boolean
  visibility: number
  status: string
  missionSeconds?: number
  missionDistance?: number
  depth: number
  speed?: number
  clearance?: number | null
  stops: number
  navigation?: NavigationSnapshot
  collection?: CollectionSnapshot
  waterSamples?: readonly WaterSample[]
  missionLog?: MissionLogSnapshot
}
const rounded = (n: number) => Math.round(n * 100) / 100
export function createMissionReport(input: MissionReportInput, exportedAt: string) {
  const items = input.collection?.collected ?? []
  const categories: Record<string, number> = {}
  for (const item of items) categories[item.label] = (categories[item.label] ?? 0) + 1
  const collected = items.length
  const remaining = Math.max(0, input.total - collected)
  const samples = input.missionLog?.samples ?? []
  const pickups = input.missionLog?.pickups ?? []
  const eventById = new Map(pickups.map(p => [p.id, p]))
  const latest = input.waterSamples?.at(-1) ?? samples.at(-1) ?? null
  const zones = pollutionZones(input.navigation?.discovered ?? items,input.navigation?.inspected ?? items.map(item=>item.id))
  return {
    pollutionMap: { cellSizeM: POLLUTION_CELL, source: 'Discovered debris only; blank cells are unknown', zones, remainingHotspots: zones.filter(zone=>zone.remaining>=3).length },
    project: 'RoboFish', schemaVersion: 6, exportedAt,
    marineThreat: input.threat ?? null,
    batteryPercent: input.power ? rounded(input.power.percent) : null, powerState: input.power?.state ?? null, dockReturnReason: input.power?.reason ?? null,
    onboardWaste: input.collection?.onboard ?? null, unloadedWaste: input.collection?.unloaded ?? null, storageCapacity: input.collection?.capacity ?? null, dockVisits: input.power?.dockVisits ?? null,
    environment: 'Software simulation', waterEnvironment: environments[input.environment ?? 'ocean'].label, mode: input.mode,
    navigationMode: input.visionNavigation ? 'YOLO assisted with simulated sensor fallback' : 'Simulated sensor guided',
    status: input.status, running: input.running,
    activeSimulationSeconds: rounded(input.missionSeconds ?? 0),
    distanceTravelledM: rounded(input.missionDistance ?? 0),
    depthM: rounded(input.depth), speedMps: rounded(input.speed ?? 0),
    clearanceM: input.clearance == null ? null : rounded(input.clearance),
    visibilityPercent: input.visibility, safetyStops: input.stops,
    routePlans: input.navigation?.plans ?? 0,
    locatedByAutonomousNavigation: input.navigation?.discovered.length ?? 0,
    totalWaste: input.total, collected, remaining,
    cleanedPercent: input.total > 0 ? rounded(100 * collected / input.total) : 0,
    collectionByCategory: categories,
    collectedItems: items.map(item => ({ id: item.id, category: item.label, xM: item.x, zM: item.z, collectedAtSeconds: eventById.get(item.id)?.seconds ?? null, source: eventById.get(item.id)?.source ?? 'Not recorded', itemDepthM: eventById.has(item.id) ? rounded(eventById.get(item.id)!.depth) : null })),
    waterSampleSource: 'Simulated values, not physical measurements',
    latestWaterReading: latest ? { seconds: latest.seconds, x: latest.x, z: latest.z, depth: latest.depth, ph: latest.ph, turbidity: latest.turbidity, temperature: latest.temperature, oxygen: latest.oxygen } : null,
    sampleCount: samples.length,
    missionSamples: samples.map(sample => ({ ...sample, distanceM: rounded(sample.distanceM), speedMps: rounded(sample.speedMps), clearanceM: rounded(sample.clearanceM), headingDeg: rounded(sample.headingDeg) })),
    limitations: 'YOLOX COCO model; matched bottle detections only. Hardware and sensor values are simulated. Active mission samples are recorded about once per simulation second and at pickup/start/pause transitions. History is kept in this browser session until reset or reload; no physical water measurements.',
  }
}
export type MissionReport = ReturnType<typeof createMissionReport>
const csvCell = (value: string | number | boolean | null | undefined) => {
  const str = String(value ?? '')
  return `"${str.replace(/"/g, '""')}"`
}
// A single rectangular table: summary, category totals, sensor history and individual pickups.
const columns = ['record_type','metric','value','unit','mission_time_s','x_m','z_m','depth_m','speed_m_s','clearance_m','visibility_percent','ph','turbidity_ntu','temperature_c','dissolved_oxygen_mg_l','distance_m','safety_stops','route_plans','located_count','collected_count','remaining_count','mode','navigation_mode','item_id','item_category','collection_source','blocked','heading_deg','battery_percent','power_state','onboard_count','unloaded_count','dock_visits','zone_detected_count','zone_collected_count','zone_remaining_count','threat_level','robot_health_percent','threat_encounters','defence_active','lockdown','defence_activations'] as const
type Row = Partial<Record<typeof columns[number], string | number | boolean | null>>
export function missionCsv(r: MissionReport) {
  const rows: Row[] = []
  const summary = (metric: string, value: Row['value'], unit = '') => rows.push({record_type:'summary',metric,value,unit})
  summary('Project',r.project); summary('Exported at UTC',r.exportedAt); summary('Environment',r.environment); summary('Water environment',r.waterEnvironment)
  summary('Battery',r.batteryPercent,'%'); summary('Power state',r.powerState); summary('Dock return reason',r.dockReturnReason);
  summary('Onboard waste',r.onboardWaste,'items'); summary('Unloaded waste',r.unloadedWaste,'items'); summary('Storage capacity',r.storageCapacity,'items'); summary('Dock visits',r.dockVisits,'count');
  if(r.marineThreat){const t=r.marineThreat;summary('Robot hull health',rounded(t.health),'%');summary('Marine encounters',t.encounters,'count');summary('High risk encounters',t.highEncounters,'count');summary('Emergency retreats',t.retreats,'count');summary('Emergency dock requests',t.returns,'count');summary('Simulated hull contacts',t.contacts,'count');summary('Simulated deterrent activations',t.fieldActivations,'count');summary('Deterrent active time',rounded(t.fieldSeconds),'s');summary('Protective lockdowns',t.lockdowns,'count');for(const e of t.events)rows.push({record_type:'marine_event',mission_time_s:e.seconds,metric:e.message,threat_level:e.level})}
  summary('Movement mode',r.mode); summary('Navigation mode',r.navigationMode); summary('Status',r.status); summary('Running',r.running)
  summary('Active mission time',r.activeSimulationSeconds,'s'); summary('Distance travelled',r.distanceTravelledM,'m')
  summary('Depth',r.depthM,'m'); summary('Speed',r.speedMps,'m/s'); summary('Clearance',r.clearanceM,'m'); summary('Visibility',r.visibilityPercent,'%')
  summary('Safety stops',r.safetyStops,'count'); summary('Route plans',r.routePlans,'count'); summary('Located',r.locatedByAutonomousNavigation,'items')
  summary('Total waste',r.totalWaste,'items'); summary('Collected',r.collected,'items'); summary('Remaining',r.remaining,'items'); summary('Cleaned',r.cleanedPercent,'%'); summary('Mission samples',r.sampleCount,'count')
  summary('Pollution map source',r.pollutionMap.source); summary('Pollution cell size',r.pollutionMap.cellSizeM,'m'); summary('Known remaining hotspots',r.pollutionMap.remainingHotspots,'count');
  for(const zone of r.pollutionMap.zones) rows.push({record_type:'pollution_zone',x_m:zone.x,z_m:zone.z,zone_detected_count:zone.detected,zone_collected_count:zone.collected,zone_remaining_count:zone.remaining});
  summary('Sensor source',r.waterSampleSource); summary('Limitations',r.limitations)
  for (const [category,count] of Object.entries(r.collectionByCategory)) rows.push({record_type:'category_total',metric:category,value:count,unit:'items',item_category:category})
  if (r.latestWaterReading) {
    const s=r.latestWaterReading
    rows.push({record_type:'latest_water_reading',x_m:s.x,z_m:s.z,depth_m:s.depth,ph:s.ph,turbidity_ntu:s.turbidity,temperature_c:s.temperature,dissolved_oxygen_mg_l:s.oxygen})
  }
  for (const s of r.missionSamples) rows.push({record_type:'sensor_sample',mission_time_s:s.seconds,x_m:s.x,z_m:s.z,depth_m:s.depth,speed_m_s:s.speedMps,clearance_m:s.clearanceM,visibility_percent:s.visibilityPercent,ph:s.ph,turbidity_ntu:s.turbidity,temperature_c:s.temperature,dissolved_oxygen_mg_l:s.oxygen,distance_m:s.distanceM,safety_stops:s.safetyStops,route_plans:s.routePlans,located_count:s.located,collected_count:s.collected,remaining_count:s.remaining,mode:s.mode,navigation_mode:s.navigationMode,blocked:s.blocked,heading_deg:s.headingDeg,battery_percent:s.batteryPercent===undefined?undefined:rounded(s.batteryPercent),power_state:s.powerState,onboard_count:s.onboardCount,unloaded_count:s.unloadedCount,dock_visits:s.dockVisits,threat_level:s.threatLevel,robot_health_percent:s.robotHealth===undefined?undefined:rounded(s.robotHealth),threat_encounters:s.threatEncounters,defence_active:s.defenceActive,lockdown:s.lockdown,defence_activations:s.defenceActivations})
  for (const item of r.collectedItems) rows.push({record_type:'collected_item',mission_time_s:item.collectedAtSeconds,x_m:item.xM,z_m:item.zM,depth_m:item.itemDepthM,item_id:item.id,item_category:item.category,collection_source:item.source})
  return [columns.join(','), ...rows.map(row => columns.map(key => csvCell(row[key])).join(','))].join('\r\n') + '\r\n'
}
export function downloadMissionReport(data: MissionReportInput, format: 'csv' | 'json') {
  const now = new Date().toISOString()
  const report = createMissionReport(data, now)
  const content = format === 'csv' ? '\uFEFF' + missionCsv(report) : JSON.stringify(report, null, 2)
  const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = `robofish-mission-${now.replace(/[:.]/g, '-')}.${format}`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
