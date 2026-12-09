import type { EnvironmentId } from './environments'
import type { MarinePoint } from './marineSafety'
import { MARINE_BOUND, validMarinePosition } from './marineSpawn'
import { MARINE_RADIUS } from './marineSafety'
import { DOCK } from './power'
import type { Rock } from './worldLayout'

export type LargeSpecies = 'reef-shark' | 'catfish' | 'pike'
export const largeProfiles = {
  'reef-shark': { label:'Reef shark', scale:1.9, radius:4.7, speed:2.15, back:0x465d65, flank:0x87999c, belly:0xd3d9d1 },
  catfish: { label:'Large catfish', scale:1.5, radius:3.65, speed:1.4, back:0x485044, flank:0x8b8b72, belly:0xc9c5a7 },
  pike: { label:'Large pike', scale:1.45, radius:3.55, speed:1.65, back:0x445741, flank:0x829064, belly:0xcdd0a7 },
} as const
export function largeSpecies(environment: EnvironmentId): readonly LargeSpecies[] {
  return environment==='ocean' ? ['reef-shark','reef-shark'] : environment==='river' ? ['catfish'] : ['pike']
}
export function largePositionValid(p: MarinePoint, rocks: readonly Rock[], radius: number) {
  return validMarinePosition(p.x,p.y,p.z,rocks,radius) && p.y>=radius+.5 && p.y<=12-radius-.5
}
export function largeSpawn(rocks: readonly Rock[], occupied: readonly MarinePoint[], radius: number, random:()=>number): MarinePoint {
  // Avoid spawning big animals inside pockets that fit the hull but leave no
  // room to swim out. Two long lanes in different directions must be clear.
  function hasLanes(p:MarinePoint) {
    const lanes:number[]=[]
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8,dx=Math.sin(a),dz=Math.cos(a)
      let clear=true
      for(let d=2;d<=20;d+=2) {
        if(!largePositionValid({x:p.x+dx*d,y:p.y,z:p.z+dz*d},rocks,radius)){clear=false;break}
        if(Math.hypot(p.x+dx*d-DOCK.x,p.y-DOCK.y,p.z+dz*d-DOCK.z)<=MARINE_RADIUS+radius+.5){clear=false;break}
      }
      if(clear){if(lanes.some(j=>Math.min(Math.abs(i-j),16-Math.abs(i-j))>=4))return true;lanes.push(i)}
    }
    return false
  }
  const allowed=(p:MarinePoint)=>largePositionValid(p,rocks,radius) &&
    Math.hypot(p.x-DOCK.x,p.y-DOCK.y,p.z-DOCK.z)>MARINE_RADIUS+radius+2 &&
    occupied.every(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>radius+(q.radius??0)+1.5) && hasLanes(p)
  for(let i=0;i<300;i++) {
    // First try the opening view, then the wider environment.
    const range=i<160?19:MARINE_BOUND-radius-2
    const p={x:(random()-.5)*range*2,y:radius+.6+random()*(10.8-2*radius),z:(random()-.5)*range*2}
    if(allowed(p))return p
  }
  for(let x=-MARINE_BOUND+radius+2;x<MARINE_BOUND-radius-1;x+=5)
    for(let z=-MARINE_BOUND+radius+2;z<MARINE_BOUND-radius-1;z+=5) {
      const p={x,y:6,z};if(allowed(p))return p
    }
  throw new Error('No safe large marine spawn found')
}
