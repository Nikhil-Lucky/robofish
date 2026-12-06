import * as THREE from 'three'
import { DOCK } from './power'
import type { PowerSnapshot } from './power'
import { cargoTransfer, RISER, RISER_BASE_Y, RISER_OUTLET_Y, WATER_SURFACE_Y } from './dockMechanism'

export function createIndustrialDock(scene: THREE.Scene, litter: readonly THREE.Group[]) {
  const group = new THREE.Group()
  group.position.set(DOCK.x, 0, DOCK.z)
  scene.add(group)
  const metal = new THREE.MeshStandardMaterial({color:0x395865,metalness:.65,roughness:.38})
  const dark = new THREE.MeshStandardMaterial({color:0x172d39,metalness:.55,roughness:.55})
  const trim = new THREE.MeshStandardMaterial({color:0x8da6a8,metalness:.62,roughness:.4})
  const amber = new THREE.MeshStandardMaterial({color:0xe7ad4f,metalness:.2,roughness:.48})
  const guide = new THREE.MeshStandardMaterial({color:0x77e4d4,emissive:0x37baa7,emissiveIntensity:1.1})
  const charge = new THREE.MeshStandardMaterial({color:0x75ebff,emissive:0x29c6f6,emissiveIntensity:.4})
  const glass = new THREE.MeshStandardMaterial({color:0x65c8db,transparent:true,opacity:.18,roughness:.12,metalness:.05,depthWrite:false,side:THREE.DoubleSide})
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number,y: number,z: number, parent: THREE.Object3D=group) => {
    const m = new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m
  }
  const box = (w:number,h:number,d:number,mat:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D=group) => part(new THREE.BoxGeometry(w,h,d),mat,x,y,z,parent)
  const px=RISER.x-DOCK.x
  // Industrial base, open landing deck and low machinery (below the hull).
  box(6.1,.34,4.7,metal,-1.15,.02,0)
  box(5.9,.1,4.5,trim,-1.15,.24,0)
  for (const x of [-3.9,1.65]) for (const z of [-1.92,1.92]) {
    box(.54,.42,.54,dark,x,-.14,z)
    box(.45,.13,.45,amber,x,.34,z)
  }
  box(3.5,.24,4.3,dark,0,.44,0)
  box(3.25,.1,4.05,metal,0,.61,0)
  for(const x of [-1.36,1.36]) {
    box(.13,.08,3.85,guide,x,.69,0)
    for(const z of [-1.65,1.65]) box(.48,.08,.18,amber,x,.69,z)
  }
  for (const z of [-1.85,1.85]) for(let i=0;i<5;i++) box(.31,.04,.18,i%2?dark:amber,-.8+i*.4,.71,z)
  // Landing cradle, clamps rise and close against the lower hull while attached.
  const clamps = [-1,1].map(sign=>{
    const g=new THREE.Group();group.add(g)
    box(.38,.82,.48,metal,0,-.37,0,g)
    box(.64,.16,.65,trim,-sign*.17,0,0,g)
    box(.40,.055,.52,guide,-sign*.23,.095,0,g)
    return {g,sign}
  })
  // Transfer chamber, ribbed housings, inspection windows and exposed conduit.
  box(1.75,.82,3.6,metal,-2.65,.72,0)
  for (const z of [-1.23,-.46,.43,1.22]) {
    box(1.8,.08,.10,trim,-2.65,1.17,z)
    box(.12,.34,.55,glass,-1.75,.86,z)
  }
  box(1.47,.25,1.07,dark,-2.55,1.25,-1.1)
  for(let i=0;i<5;i++) box(.12,.035,.75,trim,-3.02+i*.23,1.4,-1.1)
  const intake=part(new THREE.CylinderGeometry(.43,.38,.45,24),metal,0,1.0,-.12)
  intake.rotation.y=0
  part(new THREE.TorusGeometry(.37,.052,8,24),guide,0,1.25,-.12).rotation.x=Math.PI/2
  const horizontal=part(new THREE.CylinderGeometry(.36,.36,3.8,24,1,true),glass,px/2,1.05,-.06)
  horizontal.rotation.z=Math.PI/2
  for (const x of [-.55,-1.2,-2,-2.8,-3.45]) part(new THREE.TorusGeometry(.37,.045,8,24),trim,x,1.05,-.06).rotation.y=Math.PI/2
  // Continuous translucent riser from the seabed intake to a raised surface outlet.
  const pipeHeight=RISER_OUTLET_Y-RISER_BASE_Y
  const pipeCenter=(RISER_BASE_Y+RISER_OUTLET_Y)/2
  part(new THREE.CylinderGeometry(.52,.52,pipeHeight,32,1,true),glass,px,pipeCenter,0)
  for(let y=.9;y<RISER_OUTLET_Y-.25;y+=1.3) part(new THREE.TorusGeometry(.54,.065,8,24),trim,px,y,0).rotation.x=Math.PI/2
  for(const x of [-.55,.55]) box(.06,pipeHeight,.08,metal,px+x,pipeCenter,0)
  // Surface collar and ripples mark the actual waterline; the riser continues above it.
  const waterline = new THREE.Group()
  waterline.position.set(px,WATER_SURFACE_Y,0)
  group.add(waterline)
  part(new THREE.TorusGeometry(.72,.11,12,32),amber,0,0,0,waterline).rotation.x=Math.PI/2
  const rippleMat=new THREE.MeshBasicMaterial({color:0x97e4ed,transparent:true,opacity:.48,side:THREE.DoubleSide,depthWrite:false})
  const ripples=[1.25,2.1,3.0].map(radius=>{
    const m=part(new THREE.RingGeometry(radius-.035,radius+.035,48),rippleMat,0,.018,0,waterline)
    m.rotation.x=-Math.PI/2
    return m
  })
  // Bright raised receiver with an open mouth and contrasting safety bands.
  part(new THREE.CylinderGeometry(.72,.66,.27,32),amber,px,RISER_OUTLET_Y-.44,0)
  part(new THREE.CylinderGeometry(.78,.52,.65,32,1,true),metal,px,RISER_OUTLET_Y-.13,0)
  part(new THREE.TorusGeometry(.79,.09,12,32),amber,px,RISER_OUTLET_Y+.195,0).rotation.x=Math.PI/2
  part(new THREE.TorusGeometry(.57,.045,8,32),guide,px,RISER_OUTLET_Y-.27,0).rotation.x=Math.PI/2
  const ring=part(new THREE.TorusGeometry(.74,.065,8,32),charge,0,.73,0)
  ring.rotation.x=Math.PI/2
  const powerLamp = part(new THREE.SphereGeometry(.13,12,8),charge,-2.6,1.45,1.25)
  const cargo = litter.map(source=>{
    const item=source.clone(true);item.visible=false;item.scale.setScalar(.30);scene.add(item);return item
  })
  let phase=0
  function update(power: PowerSnapshot, onboardIds: readonly number[], latch: number, dt:number) {
    phase+=Math.max(0,dt)
    ripples.forEach((r,i)=>r.scale.setScalar(1+.045*Math.sin(phase*1.8-i*.9)))
    const eased=latch*latch*(3-2*latch)
    for(const {g,sign} of clamps) g.position.set(sign*(1.18-.53*eased),.80+.99*eased,-.22)
    const charging=power.state==='Charging'
    charge.emissiveIntensity=charging?1.8+.7*Math.sin(phase*5):power.ready?1.25:.35
    ring.scale.setScalar(charging?1+.065*Math.sin(phase*4):1)
    powerLamp.scale.setScalar(charging?1+.12*Math.sin(phase*5):1)
    guide.emissiveIntensity=power.state==='Unloading'?1.7+.55*Math.sin(phase*7):1.1
    cargo.forEach(item=>{item.visible=false})
    if(power.state==='Unloading') onboardIds.forEach((id,index)=>{
      const item=cargo[id], p=cargoTransfer(index,onboardIds.length,power.serviceProgress)
      if(!item||!p)return
      item.visible=true;item.position.set(p.x,p.y,p.z);item.rotation.set(phase*1.4+index,phase*2,phase*.7)
    })
  }
  return {update, reset(){phase=0;cargo.forEach(item=>{item.visible=false});update({state:'Operating',percent:100,reason:null,distanceToDock:0,path:[],serviceProgress:0,ready:false,dockVisits:0},[],0,0)}}
}
