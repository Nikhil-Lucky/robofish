export type Point = { x: number; z: number }
export type Barrier = { x: number; z: number; radius: number }
export type Debris = { x: number; z: number; id: number; label: string }
export type NavigationStatus = 'Idle' | 'Searching' | 'Approaching' | 'Target reached' | 'Complete' | 'No safe route' | 'Search exhausted'
export type NavigationSnapshot = {
  position: Point
  heading: number
  path: Point[]
  obstacles: Barrier[]
  discovered: Debris[]
  inspected: number[]
  target: Debris | null
  targetSource: 'YOLO' | 'Sensor' | null
  status: NavigationStatus
  distance: number
  plans: number
}

export const NAV_BOUND = 90
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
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
  private path: Point[] = []
  private discovered = new Map<number, Debris>()
  private inspected = new Set<number>()
  private target: Debris | null = null
  private status: NavigationStatus = 'Idle'
  private plans = 0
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

  constructor(barriers: Barrier[], sensorRocks: Barrier[], debris: Debris[]) {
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
      discovered: [...this.discovered.values()],
      inspected: [...this.inspected],
      target: this.target,
      targetSource: this.target ? this.visionAssisted && this.visionIds.has(this.target.id) ? 'YOLO' : 'Sensor' : null,
      status: this.status,
      distance: this.traveled,
      plans: this.plans,
    }
  }

  update(position: Point, heading: number, dt: number, visibility: number): { heading: number; speed: number; pickup?: Debris } {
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
    if (found && !this.target && this.status === 'Searching') this.path = []
    if (this.target && this.inspected.has(this.target.id)) { this.target = null; this.path = []; this.status = 'Searching' }
    if (!this.path.length && this.target) {
      const delta = wrapAngle(Math.atan2(this.target.x - position.x, this.target.z - position.z) - heading)
      if (Math.abs(delta) > .08) return { heading: heading + Math.max(-1.8 * dt, Math.min(1.8 * dt, delta)), speed: 0 }
      this.status = 'Target reached'
      this.hold = .25
      return { heading, speed: 0, pickup: this.target }
    }
    if (this.inspected.size === this.debris.length) { this.status = 'Complete'; return { heading, speed: 0 } }
    if (!this.path.length) {
      const targets = [...this.discovered.values()]
        .filter((d) => !this.inspected.has(d.id) && !this.failed.has(d.id))
        .sort((a, b) => (this.visionAssisted ? Number(this.visionIds.has(b.id)) - Number(this.visionIds.has(a.id)) : 0) || distance(position, a) - distance(position, b))
      for (const item of targets) {
        const path = approachPath(position, item, this.barriers, this.sensorRocks)
        this.plans++
        if (path) { this.path = path; this.target = item; this.status = 'Approaching'; break }
        this.failed.add(item.id)
      }
      if (!this.path.length) {
        this.target = null
        this.patrol.sort((a,b)=>distance(position,a)-distance(position,b))
        while (this.patrol.length) {
          const goal = this.patrol.shift()!
          const path = planPath(position, goal, this.barriers)
          this.plans++
          if (path) { this.path = path; this.status = 'Searching'; break }
        }
      }
      if (!this.path.length) { this.status = this.inspected.size === this.debris.length ? 'Complete' : 'Search exhausted'; return { heading, speed: 0 } }
    }
    while (this.path.length && distance(position, this.path[0]) < .015) this.path.shift()
    if (!this.path.length) return { heading, speed: 0 }
    const goal = this.path[0]
    const delta = wrapAngle(Math.atan2(goal.x - position.x, goal.z - position.z) - heading)
    const turn = Math.max(-1.8 * dt, Math.min(1.8 * dt, delta))
    return { heading: heading + turn, speed: Math.abs(delta - turn) > .0001 ? 0 : Math.min(2.5, distance(position, goal) / Math.max(dt, .001)) }
  }
}
