// Reef outcrops share the existing rock safety sphere (1.45 * radius).
// Coordinates are normalized to that rock's original radius.
export type ReefPoint = { x:number; y:number; z:number }
export type RockColonyKind = 'mound' | 'soft' | 'fan' | 'sponge' | 'coral'
export type RockColony = ReefPoint & { kind:RockColonyKind; radius:number; height:number; angle:number; variant:number }
export function reefRockPoint(t:number,a:number,variant:number):ReefPoint {
  const phase=variant*1.71
  const lobes=1+.085*Math.sin(3*a+phase)+.055*Math.cos(5*a-phase)
  const rawX=1.21*t*lobes*Math.cos(a), rawZ=1.12*t*lobes*Math.sin(a)
  const relief=(.14*Math.sin(a*3+t*8+phase)+.08*Math.cos(a*7-t*11)+.035*Math.sin(a*17+t*29+phase)+.022*Math.cos(a*31-t*41))*Math.sin(Math.PI*t)
  const y=-.70+1.43*Math.pow(Math.max(0,1-t*t),.43)+relief
  const scale=Math.min(1,Math.sqrt(Math.max(0,1.42**2-y*y))/Math.max(.001,Math.hypot(rawX,rawZ)))
  return {x:rawX*scale,y,z:rawZ*scale}
}
export function rockColonies(variant:number,large:boolean):RockColony[] {
  const result:RockColony[]=[]
  const count=large?7:4
  for(let i=0;i<count;i++) {
    const a=i*2*Math.PI/(count-1)+variant*1.13
    const t=i===0?0:.52+.09*Math.sin(i*2.1+variant)
    const p=reefRockPoint(t,a,variant)
    const kind:RockColonyKind=i===0?'mound':(['soft','coral','sponge','fan','mound','soft'] as const)[(i-1+variant)%6]
    let radius=i===0?.43:.29+.055*Math.sin(i*3.4+variant)
    let height=kind==='fan'?.48:kind==='soft'?.46:kind==='mound'?.31:.39
    const y=p.y-.10
    // Entire radial footprint and vertical range must fit the existing obstacle.
    while(Math.hypot(Math.hypot(p.x,p.z)+radius,Math.max(Math.abs(y),Math.abs(y+height)))>1.40) {
      radius*=.92; height*=.92
    }
    result.push({...p,y,kind,radius,height,angle:a,variant:(variant+i)%4})
  }
  return result
}
