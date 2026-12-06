import { overRoute, segmentSafe3D } from './verticalRoute'
import type { Waypoint, VerticalConfig } from './verticalRoute'

export type Point = { x: number; z: number }
export type Barrier = { x: number; z: number; radius: number }
export type Debris = { x: number; z: number; id: number; label: string }
export type NavigationStatus = 'Idle' | 'Searching' | 'Approaching' | 'Ascending' | 'Crossing above' | 'Descending' | 'Target reached' | 'Complete' | 'No safe route' | 'Search exhausted' | 'Returning to dock' | 'Docked' | 'Unloading' | 'Charging' | 'Dock route blocked' | 'Battery depleted'
export type NavigationSnapshot = {
  position: Point
  heading: number
  path: Waypoint[]
  obstacles: Barrier[]
  discovered: Debris[]
  inspected: number[]
  target: Debris | null
  targetSource: 'YOLO' | 'Sensor' | null
  status: NavigationStatus
  distance: number
  plans: number
  verticalRoutes?: number
}

export const NAV_BOUND = 90
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
// Fixed 20 m cells: counts are based only on detected or collected debris.
export const POLLUTION_CELL = 20
export type PollutionZone = { x: number; z: number; detected: number; collected: number; remaining: number }
const cellOrigin = (value: number) => Math.min(NAV_BOUND - POLLUTION_CELL, Math.max(-NAV_BOUND, Math.floor((value + NAV_BOUND) / POLLUTION_CELL) * POLLUTION_CELL - NAV_BOUND))
const zoneKey = (p: Point) => `${cellOrigin(p.x)},${cellOrigin(p.z)}`
export function pollutionZones(discovered: readonly Debris[], inspected: readonly number[]): PollutionZone[] {
  const zones = new Map<string, PollutionZone>()
  const collected = new Set(inspected), seen = new Set<number>()
  for (const item of discovered) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const key = zoneKey(item)
    const zone = zones.get(key) ?? { x: cellOrigin(item.x), z: cellOrigin(item.z), detected: 0, collected: 0, remaining: 0 }
    zone.detected++
    if (collected.has(item.id)) zone.collected++
    else zone.remaining++
    zones.set(key, zone)
  }
  return [...zones.values()].sort((a,b)=>a.z-b.z || a.x-b.x)
}
// Bounded density bonus balances known waste clusters against travel distance.
// A matched YOLO target remains the first priority in assisted mode.
export function rankWaste(position: Point, candidates: readonly Debris[], zones: readonly PollutionZone[], visionIds: ReadonlySet<number>): Debris[] {
  const counts = new Map(zones.map(zone=>[zoneKey(zone),zone.remaining]))
  const score = (item: Debris) => distance(position,item) - Math.min(20, 5 * Math.max(0,(counts.get(zoneKey(item)) ?? 0)-1))
  return [...candidates].sort((a,b)=>Number(visionIds.has(b.id))-Number(visionIds.has(a.id)) || score(a)-score(b) || a.id-b.id)
}
const step = 1
const size = NAV_BOUND * 2 + 1

export function safe(p: Point, barriers: Barrier[]) {
  return Math.abs(p.x) <= NAV_BOUND && Math.abs(p.z) <= NAV_BOUND && barriers.every((b) => distance(p, b) >= b.radius)
}
export function segmentSafe(a: Point, b: Point, barriers: Barrier[]) {
  if (!safe(a, barriers) || !safe(b, barriers)) return false
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = dx * dx + dz * dz
  return barriers.every((o) => {
    const t = len ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / len)) : 0
    return Math.hypot(a.x + t * dx - o.x, a.z + t * dz - o.z) >= o.radius
  })
}

export function planPath(start: Point, goal: Point, barriers: Barrier[]): Point[] | null {
  if (!safe(start, barriers) || !safe(goal, barriers)) return null
  if (segmentSafe(start, goal, barriers)) return [goal]
  const id = (x: number, z: number) => (z + NAV_BOUND) * size + x + NAV_BOUND
  const point = (i: number): Point => ({ x: i % size - NAV_BOUND, z: Math.floor(i / size) - NAV_BOUND })
  const open = new Set<number>()
  const costs = new Map<number, number>()
  const parents = new Map<number, number>()
  const closed = new Set<number>()

  for (let z = Math.floor(start.z) - 1; z <= Math.ceil(start.z) + 1; z++) {
    for (let x = Math.floor(start.x) - 1; x <= Math.ceil(start.x) + 1; x++) {
      const p = { x, z }
      if (segmentSafe(start, p, barriers)) {
        const n = id(x, z)
        open.add(n)
        costs.set(n, distance(start, p))
        parents.set(n, -1)
      }
    }
  }

  while (open.size) {
    let current = -1
    let best = Infinity
    for (const n of open) {
      const f = costs.get(n)! + distance(point(n), goal)
      if (f < best) { best = f; current = n }
    }
    open.delete(current)
    closed.add(current)
    const p = point(current)

    if (segmentSafe(p, goal, barriers)) {
      const raw: Point[] = [goal]
      let n = current
      while (n !== -1) { raw.unshift(point(n)); n = parents.get(n) ?? -1 }
      const smoothed: Point[] = []
      let anchor = start
      while (raw.length) {
        let k = raw.length - 1
        while (k > 0 && !segmentSafe(anchor, raw[k], barriers)) k--
        anchor = raw[k]
        smoothed.push(anchor)
        raw.splice(0, k + 1)
      }
      return smoothed
    }

    for (const dx of [-step, 0, step]) {
      for (const dz of [-step, 0, step]) {
        if (!dx && !dz) continue
        const q = { x: p.x + dx, z: p.z + dz }
        if (!segmentSafe(p, q, barriers)) continue
        const n = id(q.x, q.z)
        const g = costs.get(current)! + Math.hypot(dx, dz)
        if (closed.has(n) || g >= (costs.get(n) ?? Infinity)) continue
        costs.set(n, g)
        parents.set(n, current)
        open.add(n)
      }
    }
  }
  return null
}

export function approachPath(start: Point, target: Point, barriers: Barrier[], sensorRocks: Barrier[] = []) {
  const candidates: Point[] = []
  for (const r of [1.4, 2.1, 2.8]) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8
      const p = { x: target.x + Math.cos(a) * r, z: target.z + Math.sin(a) * r }
      if (safe(p, barriers) && segmentSafe(p, target, sensorRocks)) candidates.push(p)
    }
  }
  candidates.sort((a, b) => distance(start, a) + distance(a, target) - distance(start, b) - distance(b, target))
  for (const goal of candidates) {
    const path = planPath(start, goal, barriers)
    if (path) return path
  }
  return null
}

export class Navigator {
  private patrol: Point[] = []
  private path: Waypoint[] = []
  private discovered = new Map<number, Debris>()
  private inspected = new Set<number>()
  private target: Debris | null = null
  private status: NavigationStatus = 'Idle'
  private plans = 0
  private verticalRoutes = 0
  private vertical?: VerticalConfig
  private traveled = 0
  private hold = 0
  private scanClock = 1
  private failed = new Set<number>()
  private visionAssisted = false
  private visionIds = new Set<number>()
  private visionFound = false

  private barriers: Barrier[]
  private sensorRocks: Barrier[]
  private debris: Debris[]

  constructor(barriers: Barrier[], sensorRocks: Barrier[], debris: Debris[], vertical?: VerticalConfig) {
    this.vertical = vertical
    this.barriers = barriers
    this.sensorRocks = sensorRocks
    this.debris = debris
    this.reset()
  }

  private resetPatrol() {
    this.patrol = []
    for (let z = -85; z <= 85; z += 10) {
      const row: Point[] = []
      for (let x = -85; x <= 85; x += 10) if (safe({ x, z }, this.barriers)) row.push({ x, z })
      if ((z + 85) % 20) row.reverse()
      this.patrol.push(...row)
    }
  }

  reset() {
    this.resetPatrol()
    this.visionFound = false
    this.visionIds.clear()
    this.path = []
    this.discovered.clear()
    this.inspected.clear()
    this.failed.clear()
    this.target = null
    this.status = 'Idle'
    this.plans = 0
    this.verticalRoutes = 0
    this.traveled = 0
    this.hold = 0
    this.scanClock = 1
  }

  interrupt() {
    this.path = []
    this.target = null
    this.status = 'Idle'
    this.hold = 0
    this.scanClock = 1
    this.failed.clear()
  }

  setVisionAssisted(enabled: boolean) {
    if (enabled === this.visionAssisted) return
    this.visionAssisted = enabled
    this.interrupt()
    this.resetPatrol()
    this.visionIds.clear()
    this.visionFound = false
  }

  observeVision(ids: readonly number[]) {
    if (!this.visionAssisted) return
    for (const id of ids) {
      const item = this.debris.find(d => d.id === id)
      if (item && !this.inspected.has(id) && !this.visionIds.has(id)) {
        this.discovered.set(id, item)
        this.visionIds.add(id)
        this.visionFound = true
      }
    }
  }

  recordCollection(item: Debris) {
    this.discovered.set(item.id, item)
    this.inspected.add(item.id)
  }

  addDistance(n: number) { this.traveled += n }
  blocked() { this.path = []; if (this.target) this.failed.add(this.target.id); this.target = null; this.status = 'No safe route' }

  snapshot(position: Point, heading: number): NavigationSnapshot {
    return {
      position: { x: position.x, z: position.z },
      heading,
      path: this.path.map((p) => ({ ...p })),
      obstacles: this.barriers,
      discovered: [...this.discovered.values()].map(d=>({...d})),
      inspected: [...this.inspected],
      target: this.target ? {...this.target} : null,
      targetSource: this.target ? this.visionAssisted && this.visionIds.has(this.target.id) ? 'YOLO' : 'Sensor' : null,
      status: this.status,
      distance: this.traveled,
      plans: this.plans,
      verticalRoutes: this.verticalRoutes,
    }
  }

  routeTo(position: Waypoint, goal: Point): Waypoint[] | null {
    const config = this.vertical
    if (!config || position.y === undefined) return planPath(position, goal, this.barriers)
    const start = { x: position.x, z: position.z, y: position.y }
    const end = { ...goal, y: config.cruiseY }
    const low = { ...start, y: config.cruiseY }
    if (!safe(goal, this.barriers)) return null
    if (Math.abs(start.y - config.cruiseY) < .001 && segmentSafe(position, goal, this.barriers) && segmentSafe3D(start, end, config)) return [end]
    const over = overRoute(start, goal, config)
    if (over) return over
    if (!segmentSafe3D(start, low, config)) return null
    const around = planPath(low, goal, this.barriers)
    if (!around) return null
    return [...(Math.abs(start.y-low.y)>.001?[low]:[]), ...around.map(p=>({...p,y:config.cruiseY}))]
  }

  private routeToWaste(position: Waypoint, item: Debris): Waypoint[] | null {
    if (!this.vertical || position.y === undefined) return approachPath(position, item, this.barriers, this.sensorRocks)
    const candidates: Point[] = []
    for (const r of [1.4, 2.1, 2.8]) for(let i=0;i<16;i++) {
      const a=i*Math.PI/8, p={x:item.x+Math.cos(a)*r,z:item.z+Math.sin(a)*r}
      if (safe(p,this.barriers)&&segmentSafe(p,item,this.sensorRocks)) candidates.push(p)
    }
    candidates.sort((a,b)=>distance(position,a)+distance(a,item)-distance(position,b)-distance(b,item))
    for(const goal of candidates){const route=this.routeTo(position,goal);if(route)return route}
    return null
  }

  private assignRoute(path: Waypoint[]) {
    this.path=path
    if(this.vertical && path.some(p=>p.y!==undefined && p.y>this.vertical!.cruiseY+.05)) this.verticalRoutes++
  }

  update(position: Waypoint, heading: number, dt: number, visibility: number): { heading: number; speed: number; verticalSpeed?: number; pickup?: Debris } {
    this.scanClock += dt
    let found = this.visionFound
    this.visionFound = false
    if (this.scanClock >= .25) {
      this.scanClock = 0
      const range = 6 + visibility * .09
      for (const item of this.debris) {
        if (this.discovered.has(item.id) || distance(position, item) > range) continue
        // Simulated 360-degree range sensing; rocks still occlude debris.
        if (!segmentSafe(position, item, this.sensorRocks)) continue
        this.discovered.set(item.id, item)
        found = true
      }
    }
    if (this.hold > 0) {
      this.hold -= dt
      if (this.hold > 0) return { heading, speed: 0 }
      this.target = null
      this.status = 'Searching'
    }
    if (found && !this.target && this.status === 'Searching' && !this.path.some(p=>p.y!==undefined && this.vertical && p.y>this.vertical.cruiseY+.05)) this.path = []
    if (this.target && this.inspected.has(this.target.id)) { this.target = null; this.path = []; this.status = 'Searching' }
    // A target can drift while the robot travels. Replan from the current pose if
    // the old approach no longer reaches it; do not mark it permanently failed.
    if (!this.path.length && this.target && (distance(position,this.target)>3 || !segmentSafe(position,this.target,this.sensorRocks))) {
      this.target=null;this.status='Searching'
    }
    if (!this.path.length && this.target) {
      const delta = wrapAngle(Math.atan2(this.target.x - position.x, this.target.z - position.z) - heading)
      if (Math.abs(delta) > .08) return { heading: heading + Math.max(-1.8 * dt, Math.min(1.8 * dt, delta)), speed: 0 }
      this.status = 'Target reached'
      this.hold = .25
      return { heading, speed: 0, pickup: this.target }
    }
    if (this.inspected.size === this.debris.length) { this.status = 'Complete'; return { heading, speed: 0 } }
    if (!this.path.length) {
      const known = [...this.discovered.values()]
      const targets = rankWaste(position, known.filter(d=>!this.inspected.has(d.id) && !this.failed.has(d.id)), pollutionZones(known,[...this.inspected]), this.visionAssisted ? this.visionIds : new Set<number>())
      for (const item of targets) {
        const path = this.routeToWaste(position, item)
        this.plans++
        if (path) { this.assignRoute(path); this.target = item; this.status = 'Approaching'; break }
        this.failed.add(item.id)
      }
      if (!this.path.length) {
        this.target = null
        this.patrol.sort((a,b)=>distance(position,a)-distance(position,b))
        while (this.patrol.length) {
          const goal = this.patrol.shift()!
          const path = this.routeTo(position, goal)
          this.plans++
          if (path) { this.assignRoute(path); this.status = 'Searching'; break }
        }
      }
      if (!this.path.length) { this.status = this.inspected.size === this.debris.length ? 'Complete' : 'Search exhausted'; return { heading, speed: 0 } }
    }
    while (this.path.length && distance(position, this.path[0]) < .015 && Math.abs((position.y??0)-(this.path[0].y??position.y??0))<.001) this.path.shift()
    if (!this.path.length) return { heading, speed: 0 }
    const goal = this.path[0]
    if (this.vertical && position.y!==undefined && goal.y!==undefined) {
      const dy=goal.y-position.y
      if (Math.abs(dy)>=.001) {
        this.status=dy>0?'Ascending':'Descending'
        return {heading,speed:0,verticalSpeed:Math.sign(dy)*Math.min(1.3,Math.abs(dy)/Math.max(dt,.001))}
      }
      this.status=position.y>this.vertical.cruiseY+.05?'Crossing above':this.target?'Approaching':'Searching'
    }
    const delta = wrapAngle(Math.atan2(goal.x - position.x, goal.z - position.z) - heading)
    const turn = Math.max(-1.8 * dt, Math.min(1.8 * dt, delta))
    return { heading: heading + turn, speed: Math.abs(delta - turn) > .0001 ? 0 : Math.min(2.5, distance(position, goal) / Math.max(dt, .001)) }
  }
}
