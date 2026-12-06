import type { EnvironmentId } from './environments'

export type HabitatKind = 'kelp' | 'grass' | 'fan' | 'coral' | 'sponge' | 'leaf'
export type HabitatPatch = { kind: HabitatKind; x: number; z: number; radius: number; height: number; variant: number; angle: number; phase: number; speed: number; central: boolean }
type Rock = readonly [number, number, number]
type Waste = readonly [number, number, number]

export function habitatLayout(rocks: readonly Rock[], waste: readonly Waste[], bound: number, dock: {x:number;z:number}, riser: {x:number;z:number}, random: () => number, environment: EnvironmentId = 'ocean'): HabitatPatch[] {
  const patches: HabitatPatch[] = []
  const shape: Record<HabitatKind, [number, number, number, number]> = {
    kelp: [1.05,1.6,4.8,7.2], grass: [1.3,1.95,1.0,1.65], fan: [1.0,1.55,2.1,3.4],
    coral: [1.05,1.7,1.5,2.5], sponge: [.75,1.15,1.0,1.7], leaf: [.85,1.35,1.8,3.1],
  }
  const margin = (kind: HabitatKind) => kind === 'kelp' ? 1.1 : kind === 'grass' || kind === 'leaf' || kind === 'fan' ? .35 : .1
  function add(kind: HabitatKind, central: boolean, near: boolean) {
    const [r0,r1,h0,h1] = shape[kind]
    const radius=r0+random()*(r1-r0), height=h0+random()*(h1-h0), footprint=radius+margin(kind)
    const limit = central ? 22 : bound-5
    for(let attempt=0;attempt<600;attempt++) {
      let x=(random()*2-1)*limit, z=(random()*2-1)*limit
      if(near && rocks.length && attempt<450) {
        const [rx,rz,rr]=rocks[Math.floor(random()*rocks.length)]
        if(Math.abs(rx)>limit||Math.abs(rz)>limit) continue
        const a=random()*Math.PI*2, d=rr*1.45+footprint+.25+random()*3.0
        x=rx+Math.cos(a)*d;z=rz+Math.sin(a)*d
      }
      if(Math.abs(x)+footprint>limit||Math.abs(z)+footprint>limit) continue
      if(!central && Math.abs(x)<22 && Math.abs(z)<22) continue
      // Keep the starting robot, loading bay and entire drifting-debris envelope clear.
      if(Math.hypot(x-dock.x,z-dock.z)<6.5+footprint || Math.hypot(x-riser.x,z-riser.z)<3.5+footprint) continue
      if(rocks.some(([rx,rz,rr])=>Math.hypot(rx-x,rz-z)<rr*1.45+footprint+.2)) continue
      if(waste.some(([wx,wz])=>Math.hypot(wx-x,wz-z)<footprint+2.1)) continue
      if(patches.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+margin(p.kind)+footprint+.15)) continue
      patches.push({kind,x,z,radius,height,central,variant:Math.floor(random()*4),angle:random()*Math.PI*2,phase:random()*Math.PI*2,speed:.7+random()*.6})
      return
    }
  }
  if (environment !== 'ocean') {
    // Freshwater uses flexible submerged grass and broadleaf stands, not marine coral or kelp.
    const grassCount = environment === 'river' ? 48 : 55
    const leafCount = environment === 'river' ? 23 : 36
    for (let i=0;i<grassCount;i++) add('grass',true,i%3===0)
    for (let i=0;i<leafCount;i++) add('leaf',true,i%3===0)
    for (let i=0;i<70;i++) add('grass',false,i%3===0)
    for (let i=0;i<45;i++) add('leaf',false,i%2===0)
    return patches
  }
  // Deliberately populate the default camera's immediate neighbourhood first.
  for (const [kind,count,near] of [['kelp',13,true],['fan',14,true],['coral',16,true],['sponge',12,true],['grass',22,false],['leaf',12,false]] as const) {
    for(let i=0;i<count;i++) add(kind,true,near)
  }
  for (const [kind,count] of [['kelp',12],['fan',12],['coral',15],['sponge',12],['grass',36],['leaf',20]] as const) {
    for(let i=0;i<count;i++) add(kind,false,i%2===0)
  }
  return patches
}
