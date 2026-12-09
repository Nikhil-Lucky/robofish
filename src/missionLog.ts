import type { WaterSample } from './waterQuality'
import type { PowerState } from './power'

export type MissionSample = WaterSample & {
  threatLevel?: import('./threatProtection').ThreatLevel
  robotHealth?: number
  threatEncounters?: number
  defenceActive?: boolean
  lockdown?: boolean
  defenceActivations?: number
  onboardCount?: number
  unloadedCount?: number
  dockVisits?: number
  batteryPercent?: number
  powerState?: PowerState
  distanceM: number
  speedMps: number
  clearanceM: number
  visibilityPercent: number
  headingDeg: number
  blocked: boolean
  safetyStops: number
  routePlans: number
  located: number
  collected: number
  remaining: number
  mode: 'manual' | 'auto' | 'cruise'
  navigationMode: 'sensor-guided' | 'yolo-assisted'
}
export type PickupEvent = {
  id: number
  category: string
  seconds: number
  x: number
  z: number
  depth: number
  source: 'Manual' | 'YOLO' | 'Simulated sensor'
}

// Keep the full active mission, independent of the rolling chart history.
export class MissionLog {
  private samples: MissionSample[] = []
  private pickups: PickupEvent[] = []
  private lastSample = -Infinity
  due(seconds: number) { return seconds - this.lastSample >= .9999 }
  record(sample: MissionSample, force = false) {
    if (!force && sample.seconds - this.lastSample < .9999) return false
    const previous = this.samples.at(-1)
    if (previous && previous.seconds === sample.seconds) {
      this.samples = [...this.samples.slice(0, -1), { ...sample }]
    } else {
      this.samples = [...this.samples, { ...sample }]
    }
    this.lastSample = sample.seconds
    return true
  }
  pickup(event: PickupEvent) {
    if (this.pickups.some(item => item.id === event.id)) return false
    this.pickups = [...this.pickups, { ...event }]
    return true
  }
  snapshot() { return { samples: this.samples as readonly MissionSample[], pickups: this.pickups as readonly PickupEvent[] } }
  reset() { this.samples = []; this.pickups = []; this.lastSample = -Infinity }
}
export type MissionLogSnapshot = ReturnType<MissionLog['snapshot']>
