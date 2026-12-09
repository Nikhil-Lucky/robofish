import type { EnvironmentId } from './environments'
import type { MarinePoint } from './marineSafety'
import { MARINE_BOUND, validMarinePosition } from './marineSpawn'
import { MARINE_RADIUS } from './marineSafety'
import { DOCK } from './power'
import type { Rock } from './worldLayout'

export type LargeSpecies = 'reef-shark' | 'catfish' | 'pike'
export const largeProfiles = {
  'reef-shark': { label:'Reef shark', scale:1, radius:2.8, speed:1.55, back:0x465d65, flank:0x87999c, belly:0xd3d9d1 },
  catfish: { label:'Large catfish', scale:.76, radius:2.13, speed:.95, back:0x485044, flank:0x8b8b72, belly:0xc9c5a7 },
  pike: { label:'Large pike', scale:.72, radius:2.02, speed:1.15, back:0x445741, flank:0x829064, belly:0xcdd0a7 },
} as const
export function largeSpecies(environment: EnvironmentId): readonly LargeSpecies[] {
  return environment==='ocean' ? ['reef-shark','reef-shark'] : environment==='river' ? ['catfish'] : ['pike']
}
export function largePositionValid(p: MarinePoint, rocks: readonly Rock[], radius: number) {
  return validMarinePosition(p.x,p.y,p.z,rocks,radius) && p.y>=radius+.5 && p.y<=12-radius-.5
}
export function largeSpawn(rocks: readonly Rock[], occupied: readonly MarinePoint[], radius: number, random:()=>number): MarinePoint {
  const allowed=(p:MarinePoint)=>largePositionValid(p,rocks,radius) &&
    Math.hypot(p.x-DOCK.x,p.y-DOCK.y,p.z-DOCK.z)>MARINE_RADIUS+radius+2 &&
    occupied.every(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>radius+(q.radius??0)+1.5)
  for(let i=0;i<300;i++) {
    // First try the opening view, then the wider environment.
    const range=i<160?19:MARINE_BOUND-radius-2
    const p={x:(random()-.5)*range*2,y:radius+.6+random()*(10.8-2*radius),z:(random()-.5)*range*2}
    if(allowed(p))return p
  }
  for(let x=-MARINE_BOUND+radius+2;x<MARINE_BOUND-radius-1;x+=5)
    for(let z=-MARINE_BOUND+radius+2;z<MARINE_BOUND-radius-1;z+=5) {
      const p={x,y:7,z};if(allowed(p))return p
    }
  throw new Error('No safe large marine spawn found')
}
