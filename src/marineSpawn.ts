import { NAV_BOUND } from './navigation'
import type { Rock } from './worldLayout'
import { DOCK } from './power'
import { RISER } from './dockMechanism'
import { MARINE_RADIUS } from './marineSafety'
import type { MarinePoint } from './marineSafety'

export const MARINE_BOUND = NAV_BOUND - 7
export function validMarinePosition(x: number, y: number, z: number, rocks: readonly Rock[], extra = 0) {
  return Math.abs(x)<MARINE_BOUND-extra && Math.abs(z)<MARINE_BOUND-extra && y>=1.9 && y<=9.3 &&
    Math.hypot(x-RISER.x,z-RISER.z)>RISER.radius+.9+extra &&
    rocks.every(([rx,rz,r])=>Math.hypot(x-rx,y-r*.48,z-rz)>r*1.45+.9+extra)
}
export function marineSpawn(index: number, rocks: readonly Rock[], occupied: readonly MarinePoint[], random: () => number = Math.random): MarinePoint {
  const allowed = (x:number,y:number,z:number) => validMarinePosition(x,y,z,rocks) &&
    Math.hypot(x-DOCK.x,y-DOCK.y,z-DOCK.z)>MARINE_RADIUS+1 &&
    occupied.every(p=>Math.hypot(x-p.x,y-p.y,z-p.z)>1.5)
  // Keep several fish within the opening camera view; scatter the rest across the reef.
  for(let attempt=0;attempt<250;attempt++) {
    const range=index<9 && attempt<150 ? 17 : MARINE_BOUND-2
    const x=(random()-.5)*range*2,z=(random()-.5)*range*2,y=2.7+random()*5.3
    if(allowed(x,y,z))return {x,y,z}
  }
  // Deterministic fallback prevents an invalid origin spawn if random sampling fails.
  for(let x=-MARINE_BOUND+3;x<MARINE_BOUND-2;x+=5)
    for(let z=-MARINE_BOUND+3;z<MARINE_BOUND-2;z+=5)
      if(allowed(x,8.8,z))return {x,y:8.8,z}
  throw new Error('No safe marine spawn found')
}
