import { distance, wrapAngle } from './navigation'
import type { Waypoint, SpatialPoint } from './verticalRoute'

export const DOCK = { x: 0, y: 2.8, z: 2.6 }
export const LOW_BATTERY = 30
export const UNLOAD_SECONDS = 3
export const CHARGE_RATE = 8
export type PowerState = 'Operating' | 'Returning to dock' | 'Docked' | 'Unloading' | 'Charging' | 'Dock route blocked' | 'Battery depleted'
export type ReturnReason = 'Low battery' | 'Storage full' | 'Manual request' | 'Mission complete' | 'Marine threat'
export type PowerSnapshot = { percent: number; state: PowerState; reason: ReturnReason | null; distanceToDock: number; path: Waypoint[]; serviceProgress: number; ready: boolean; dockVisits: number }
export type PowerAction = { heading: number; speed: number; verticalSpeed: number }
export class PowerManager {
  private percent = 100
  private state: PowerState = 'Operating'
  private reason: ReturnReason | null = null
  private path: Waypoint[] = []
  private serviceElapsed = 0
  private ready = false
  private visits = 0
  reset() { this.serviceElapsed = 0; this.ready = false; this.visits = 0; this.percent = 100; this.state = 'Operating'; this.reason = null; this.path = [] }
  get operating() { return this.state === 'Operating' }
  get returning() { return this.state === 'Returning to dock' }
  get atDock() { return this.state === 'Docked' || this.state === 'Unloading' || this.state === 'Charging' }
  get servicing() { return this.state === 'Unloading' || this.state === 'Charging' || (this.state === 'Docked' && !this.ready) }
  get low() { return this.percent <= LOW_BATTERY }
  consume(dt: number, metres: number, camera: boolean, vision: boolean, collecting: boolean, turning: boolean, deterrent = false) {
    if (!this.operating && !this.returning) return
    const rate = .006 + (camera ? .005 : 0) + (vision ? .004 : 0) + (collecting ? .035 : 0) + (turning ? .008 : 0) + (deterrent ? .12 : 0)
    this.percent = Math.max(0, this.percent - Math.max(0, dt) * rate - Math.max(0, metres) * .035)
    if (this.percent === 0) { this.state = 'Battery depleted'; this.path = [] }
  }
  request(reason: ReturnReason, route: Waypoint[] | null) {
    if (!this.operating) return false
    this.ready = false
    this.serviceElapsed = 0
    this.reason = reason
    this.path = route?.map(p=>({...p})) ?? []
    this.state = route ? 'Returning to dock' : 'Dock route blocked'
    return Boolean(route)
  }
  replan(route: Waypoint[] | null) {
    if (!this.returning && this.state !== 'Dock route blocked') return false
    this.path = route?.map(p=>({...p})) ?? []
    this.state = route ? 'Returning to dock' : 'Dock route blocked'
    return Boolean(route)
  }
  blocked() { if(this.returning){this.state='Dock route blocked';this.path=[]} }
  update(position: SpatialPoint, heading: number, dt: number): PowerAction {
    const idle = { heading, speed: 0, verticalSpeed: 0 }
    if (!this.returning || dt <= 0) return idle
    while(this.path.length && distance(position,this.path[0])<.015 && Math.abs(position.y-(this.path[0].y??DOCK.y))<.001) this.path.shift()
    if(!this.path.length) {
      this.state = Math.hypot(position.x-DOCK.x,position.y-DOCK.y,position.z-DOCK.z)<.04 ? 'Docked' : 'Dock route blocked'
      if (this.state === 'Docked') this.visits++
      return idle
    }
    const goal=this.path[0], dy=(goal.y??DOCK.y)-position.y
    if(Math.abs(dy)>=.001) return {...idle,verticalSpeed:Math.sign(dy)*Math.min(1.3,Math.abs(dy)/dt)}
    const delta=wrapAngle(Math.atan2(goal.x-position.x,goal.z-position.z)-heading)
    const turn=Math.max(-1.8*dt,Math.min(1.8*dt,delta))
    return {heading:heading+turn,speed:Math.abs(delta-turn)>.0001?0:Math.min(2.5,distance(position,goal)/dt),verticalSpeed:0}
  }
  // Called only while the simulation is running, after arrival at the dock.
  service(dt: number, onboard: number, unload: () => number, autoResume: boolean) {
    if (!this.servicing || dt <= 0) return
    if (this.state === 'Docked') this.state = onboard > 0 ? 'Unloading' : 'Charging'
    if (this.state === 'Unloading') {
      this.serviceElapsed = Math.min(UNLOAD_SECONDS, this.serviceElapsed + dt)
      if (this.serviceElapsed >= UNLOAD_SECONDS - 1e-8) {
        unload(); this.state = 'Charging'
      }
      return
    }
    if (this.state === 'Charging') {
      this.percent = Math.min(100, this.percent + CHARGE_RATE * dt)
      if (this.percent >= 100 - 1e-8) {
        this.percent = 100; this.state = 'Docked'; this.ready = true
        if (autoResume && this.reason !== 'Manual request' && this.reason !== 'Mission complete' && this.reason !== 'Marine threat') this.resume()
      }
    }
  }
  resume() {
    if (this.state !== 'Docked' || !this.ready || this.reason === 'Mission complete') return false
    this.state = 'Operating'; this.reason = null; this.ready = false; this.serviceElapsed = 0
    return true
  }
  snapshot(position: SpatialPoint): PowerSnapshot {
    return { percent: this.percent, state: this.state, reason: this.reason, distanceToDock: Math.hypot(position.x-DOCK.x,position.y-DOCK.y,position.z-DOCK.z), path:this.path.map(p=>({...p})), serviceProgress: this.state === 'Unloading' ? this.serviceElapsed / UNLOAD_SECONDS : this.state === 'Charging' ? this.percent / 100 : this.ready ? 1 : 0, ready: this.ready, dockVisits: this.visits }
  }
}
