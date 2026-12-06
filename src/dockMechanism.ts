import { DOCK } from './power'
import { wrapAngle } from './navigation'

// The station is low enough to pass beneath a swimming robot. Its tall riser
// is a separate obstacle, shared by the renderer and navigation safety checks.
export const RISER = { x: DOCK.x - 3.8, z: DOCK.z, radius: .85 }
export const WATER_SURFACE_Y = 12
export const RISER_BASE_Y = .7
export const RISER_OUTLET_Y = WATER_SURFACE_Y + 5
export const RISER_HEIGHTS = Array.from({length: Math.ceil(RISER_OUTLET_Y)}, (_, i) => i + .5)
export const DOCK_HEADING = 0
export const LATCH_SECONDS = .65
export const DOCK_TURN_RATE = 2.2
export class DockMechanism {
  private latch = 0
  reset() { this.latch = 0 }
  update(dt: number, atDock: boolean, heading: number) {
    const delta = Math.max(0, dt)
    if (atDock) {
      const error = wrapAngle(DOCK_HEADING - heading)
      const turn = Math.sign(error) * Math.min(Math.abs(error), DOCK_TURN_RATE * delta)
      heading += turn
      if (Math.abs(error - turn) < 1e-6) this.latch = Math.min(1, this.latch + delta / LATCH_SECONDS)
    } else this.latch = Math.max(0, this.latch - delta / LATCH_SECONDS)
    return { heading, latch: this.latch, locked: atDock && this.latch >= 1 }
  }
}

// Each cargo item travels out of the hull, into the intake, across the
// processing chamber and up the translucent riser to the surface outlet.
const transferPath = [
  {x: DOCK.x, y: DOCK.y-.85, z: DOCK.z-.12},
  {x: DOCK.x, y: 1.05, z: DOCK.z-.12},
  {x: RISER.x, y: 1.05, z: RISER.z},
  {x: RISER.x, y: RISER_OUTLET_Y, z: RISER.z},
]
const lengths = transferPath.slice(1).map((p,i) => Math.hypot(p.x-transferPath[i].x,p.y-transferPath[i].y,p.z-transferPath[i].z))
const totalLength = lengths.reduce((a,b)=>a+b,0)
export function cargoTransfer(index: number, count: number, progress: number) {
  if (index < 0 || index >= count || count <= 0) return null
  const start = .52 * index / Math.max(1,count-1)
  const t = (progress-start)/.48
  if (t < 0 || t >= 1) return null
  let d=t*totalLength
  for (let i=0; i<lengths.length; i++) {
    if (d<=lengths[i] || i===lengths.length-1) {
      const a=transferPath[i], b=transferPath[i+1], f=Math.min(1,d/lengths[i])
      return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,progress:t}
    }
    d-=lengths[i]
  }
  return null
}
