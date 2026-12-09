export type MarinePoint = { x: number; y: number; z: number; radius?: number }
export type MarineSnapshot = { nearby: number; nearest: number | null; holds: number; waiting: boolean }
export const MARINE_RADIUS = 3.6
export const ARM_RADIUS = 1.6
export const MARINE_RANGE = 12
const distance = (a: MarinePoint,b: MarinePoint) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
export function nearestOnSegment(a: MarinePoint,b: MarinePoint,p: MarinePoint): MarinePoint {
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const length=x*x+y*y+z*z
  const t=length===0?0:Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y+(p.z-a.z)*z)/length))
  return {x:a.x+x*t,y:a.y+y*t,z:a.z+z*t}
}
export function marineMovementSafe(a: MarinePoint,b: MarinePoint,fish: readonly MarinePoint[],radius=MARINE_RADIUS) {
  return fish.every(p=>{
    const buffer=radius+(p.radius??0)
    const initial=distance(a,p)
    // A robot already inside the buffer may move only monotonically away.
    if(initial<buffer) return distance(b,p)>initial+1e-8 && (a.x-p.x)*(b.x-a.x)+(a.y-p.y)*(b.y-a.y)+(a.z-p.z)*(b.z-a.z)>=-1e-8
    return distance(nearestOnSegment(a,b,p),p)>=buffer-1e-8
  })
}
export function marinePickupSafe(a: MarinePoint,b: MarinePoint,fish: readonly MarinePoint[]) {
  return fish.every(p=>distance(p,a)>=MARINE_RADIUS+(p.radius??0) && distance(p,nearestOnSegment(a,b,p))>=ARM_RADIUS+(p.radius??0))
}
export function marineSnapshot(position: MarinePoint,fish: readonly MarinePoint[],holds: number,waiting: boolean): MarineSnapshot {
  const nearby=fish.map(p=>distance(position,p)).filter(d=>d<=MARINE_RANGE)
  return {nearby:nearby.length,nearest:nearby.length?Math.min(...nearby):null,holds,waiting}
}
