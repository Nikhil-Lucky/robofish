import { segmentSafe } from './navigation'
import type { Barrier, Point } from './navigation'

export type WaterCurrent = Point & { speed: number; heading: number }
export const DEFAULT_CURRENT = 35
export const MAX_DRIFT = .9
const mobility = [.85, .25, 1, .08, .48, .7]
export function waterCurrent(seconds: number, strength: number): WaterCurrent {
  const level = Math.max(0, Math.min(100, Number.isFinite(strength) ? strength : 0)) / 100
  const angle = .85 + Math.sin(seconds * .065) * 1.15 + Math.sin(seconds * .021) * .7
  const speed = level * (.65 + .2 * Math.sin(seconds * .16))
  return { x: Math.sin(angle) * speed, z: Math.cos(angle) * speed, speed, heading: (angle * 180 / Math.PI + 360) % 360 }
}
// Autopilot cancels lateral flow; available ground speed depends on flow along the hull.
export function propulsionFactor(current: WaterCurrent, heading: number) {
  const along = current.x * Math.sin(heading) + current.z * Math.cos(heading)
  return Math.max(.65, Math.min(1.18, 1 + .28 * along - .13 * current.speed))
}
// Seabed friction and entanglement keep debris in its original local area.
export function driftWaste(position: Point, origin: Point, kind: number, current: WaterCurrent, dt: number, barriers: Barrier[]): Point {
  if (dt <= 0 || current.speed === 0) return position
  const response = mobility[kind] ?? .3
  const dx = position.x - origin.x, dz = position.z - origin.z
  let x = dx + (current.x * response * .34 - dx * .16) * dt
  let z = dz + (current.z * response * .34 - dz * .16) * dt
  const length = Math.hypot(x,z)
  if (length > MAX_DRIFT) { x *= MAX_DRIFT/length; z *= MAX_DRIFT/length }
  const next = {x:origin.x+x,z:origin.z+z}
  return segmentSafe(position,next,barriers) ? next : position
}
