import * as THREE from 'three'
import { wrapAngle } from './navigation'
import { marineSpawn, MARINE_BOUND, validMarinePosition } from './marineSpawn'
import { RISER } from './dockMechanism'
import type { Rock } from './worldLayout'
import { marineMovementSafe, nearestOnSegment, MARINE_RADIUS } from './marineSafety'

import type { EnvironmentId } from './environments'
import { largeProfiles, largeSpecies, largeSpawn, largePositionValid, type LargeSpecies } from './largeMarine'
import { createLargeMarine } from './largeMarineModel'
import type { MarinePoint } from './marineSafety'

const palettes = [
  { body: 0xe8a13e, back: 0xa84c1b, belly: 0xf9d7a0, stripe: 0xf8f4df, fin: 0xd07129 }, // clownfish-inspired
  { body: 0x305eb7, back: 0x1d2f66, belly: 0x92c4eb, stripe: 0x203355, fin: 0xefce46 }, // blue tang-inspired
  { body: 0xc3c6b4, back: 0x536c73, belly: 0xe6dfd1, stripe: 0x303f4a, fin: 0xbac0ae }, // angelfish-inspired
  { body: 0x99b8c2, back: 0x36728b, belly: 0xe1e6d7, stripe: 0x4ba4b9, fin: 0x829a9d }, // schooling fish
]

const freshwaterPalettes = [
  { body:0x9f9c6d, back:0x465b38, belly:0xd1cb9c, stripe:0x676e43, fin:0x7f7751 },
  { body:0x99b3aa, back:0x4c6557, belly:0xd8dac1, stripe:0x64786c, fin:0x84988e },
  { body:0x9c8758, back:0x554e31, belly:0xd3c69d, stripe:0x574d32, fin:0x926b43 },
  { body:0xaab9af, back:0x527064, belly:0xd8e0d3, stripe:0x77978a, fin:0x879b91 },
]

type Swimmer = { group: THREE.Group; tail: THREE.Group; goal: THREE.Vector3; heading: number; pitch: number; speed: number; phase: number; time: number; wanderFor: number; blockedFor: number; radius: number; species?: LargeSpecies }
const material = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: .53, metalness: 0 })

// All anatomy uses +Z as the forward direction, exactly like the steering logic.
function createFish(species: number, scale: number, environment: EnvironmentId) {
  const palette = (environment === 'ocean' ? palettes : freshwaterPalettes)[species]
  const group = new THREE.Group()
  group.scale.setScalar(scale)
  const profile = species === 2 ? { width: .17, height: .66, length: .87 } : species === 1 ? { width: .21, height: .51, length: 1 } : species === 0 ? { width: .27, height: .43, length: 1.02 } : { width: .18, height: .28, length: 1.17 }
  const verts: number[] = [], colors: number[] = [], indices: number[] = []
  const rings = 36, sides = 24
  const base = new THREE.Color(palette.body), back = new THREE.Color(palette.back), belly = new THREE.Color(palette.belly), stripe = new THREE.Color(palette.stripe)
  for (let i=0;i<=rings;i++) {
    const u=i/rings, z=(u*1.62-.82)*profile.length
    const fullness = Math.max(.025, Math.sin(Math.PI*u)**.75 * (.66+.55*u))
    for(let j=0;j<sides;j++) {
      const a=j/sides*Math.PI*2, y=Math.sin(a), x=Math.cos(a)
      const taper = 1-.20*Math.max(0,(u-.80)/.20)
      verts.push(x*profile.width*fullness, y*profile.height*fullness*taper, z)
      const c=base.clone().lerp(y>0?back:belly,Math.abs(y)*.64)
      if (species===0 || species===2) {
        const marks=species===0?[.24,.59,.83]:[.22,.45,.68,.86]
        if(marks.some(m=>Math.abs(u-m + y*.026)<(species===0?.045:.033))) c.lerp(stripe,.94)
      } else if(species===1 && u>.24&&u<.73&&y>.04&&y<.65) c.lerp(stripe,.9)
      else if(species===3&&Math.abs(y+.10)<.14) c.lerp(stripe,.7)
      colors.push(c.r,c.g,c.b)
      if(i<rings){const a0=i*sides+j,b0=i*sides+(j+1)%sides,c0=a0+sides,d0=b0+sides;indices.push(a0,b0,c0,b0,d0,c0)}
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  group.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.47,side:THREE.DoubleSide})))
  const finMat=new THREE.MeshStandardMaterial({color:palette.fin,roughness:.7,side:THREE.DoubleSide,transparent:true,opacity:.91})
  // Each fin has a curved polygon outline, rather than a flat rectangular paddle.
  function fin(parent: THREE.Object3D, coords: [number,number][], x=0,y=0,z=0) {
    const shape=new THREE.Shape();shape.moveTo(coords[0][0],coords[0][1])
    for(const point of coords.slice(1)) shape.lineTo(point[0],point[1])
    shape.closePath()
    const f=new THREE.Mesh(new THREE.ShapeGeometry(shape),finMat)
    f.rotation.y=-Math.PI/2;f.position.set(x,y,z);parent.add(f);return f
  }
  const tail=new THREE.Group();tail.position.z=-.78*profile.length;group.add(tail)
  fin(tail,[[.03,.09],[-.25,.24],[-.50,.39],[-.39,.10],[-.30,0],[-.39,-.10],[-.50,-.39],[-.25,-.24],[.03,-.09]])
  const h=profile.height
  fin(group,[[.48,h*.50],[.28,h*.95],[-.03,h*(species===2?1.9:1.38)],[-.30,h*1.15],[-.67,h*.37]])
  fin(group,[[.08,-h*.75],[-.13,-h*(species===2?1.65:1.18)],[-.59,-h*.4],[-.32,-h*.36]])
  const eyeWhite=material(0xc6b88c), pupil=material(0x12191c)
  for(const sign of [-1,1]) {
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.068,12,8),eyeWhite);eye.position.set(sign*profile.width*.58,h*.16,.57*profile.length);group.add(eye)
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.041,10,8),pupil);dot.position.copy(eye.position);dot.position.x+=sign*.043;group.add(dot)
    const pectoral=fin(group,[[.12,.03],[-.13,-.03],[-.36,-.24],[-.15,-.25],[.02,-.07]],sign*profile.width*.85,-h*.15,.18)
    pectoral.rotation.z=sign*.8
  }
  return {group,tail}
}

export function createMarineLife(scene: THREE.Scene, rocks: Rock[], random: () => number = Math.random, environment: EnvironmentId = 'ocean') {
  const swimmers: Swimmer[]=[]
  const boundary=MARINE_BOUND
  const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))
  function valid(x:number,y:number,z:number,radius=0) {
    return radius ? largePositionValid({x,y,z},rocks,radius) : validMarinePosition(x,y,z,rocks)
  }
  function chooseGoal(p: THREE.Vector3, heading: number, radius=0) {
    for(let i=0;i<40;i++) {
      const angle=heading+(random()-.5)*(i<18?2.3:Math.PI*2)
      const range=9+random()*26
      const x=clamp(p.x+Math.sin(angle)*range,-boundary+2+radius,boundary-2-radius)
      const z=clamp(p.z+Math.cos(angle)*range,-boundary+2+radius,boundary-2-radius)
      const y=clamp(p.y+(random()-.5)*2.5,Math.max(1.9,radius+.5),Math.min(9.3,11.5-radius))
      if(valid(x,y,z,radius)&&Math.hypot(x-p.x,z-p.z)>4)return new THREE.Vector3(x,y,z)
    }
    return new THREE.Vector3(p.x,p.y,p.z)
  }
  const large=largeSpecies(environment)
  for(let i=0;i<22-large.length;i++) {
    const species=environment === 'ocean' ? i%4 : i%3 === 0 ? 0 : 3
    const {group,tail}=createFish(species, species===3?.65+random()*.22:.85+random()*.4,environment)
    const spawn=marineSpawn(i,rocks,swimmers.map(fish=>fish.group.position),random)
    group.position.set(spawn.x,spawn.y,spawn.z)
    const heading=random()*Math.PI*2
    group.rotation.y=heading;scene.add(group)
    swimmers.push({group,tail,heading,pitch:0,goal:chooseGoal(group.position,heading),speed:.65+random()*.65,phase:random()*Math.PI*2,time:0,wanderFor:12+random()*20,blockedFor:0,radius:0})
  }
  for(const species of large) {
    const profile=largeProfiles[species], {group,tail}=createLargeMarine(species)
    const spawn=largeSpawn(rocks,swimmers.map(f=>({x:f.group.position.x,y:f.group.position.y,z:f.group.position.z,radius:f.radius})),profile.radius,random)
    group.position.set(spawn.x,spawn.y,spawn.z)
    const heading=random()*Math.PI*2;group.rotation.y=heading;scene.add(group)
    swimmers.push({group,tail,heading,pitch:0,goal:chooseGoal(group.position,heading,profile.radius),speed:profile.speed,phase:random()*Math.PI*2,time:0,wanderFor:18+random()*15,blockedFor:0,radius:profile.radius,species})
  }
  const proposed=new THREE.Vector3()
  function updateMarine(dt:number,elapsed:number,robot:THREE.Vector3, pickup?: THREE.Vector3) {
    for(const fish of swimmers) {
      const p=fish.group.position
      const radius=fish.radius, low=Math.max(1.9,radius+.5), high=Math.min(9.3,11.5-radius)
      const buffer=MARINE_RADIUS+radius
      // Give nearby marine life a clear retreat direction, including near the arm.
      const threat=pickup ? nearestOnSegment(robot,pickup,p) : robot
      const away=new THREE.Vector3(p.x-threat.x,p.y-threat.y,p.z-threat.z)
      const range=away.length()
      if(dt>0 && range<5.2+radius) {
        if(range<.001)away.set(1,0,0)
        away.normalize()
        proposed.copy(p).addScaledVector(away,(radius?2.0:1.65)*dt)
        proposed.y=clamp(proposed.y,low,high)
        if(valid(proposed.x,proposed.y,proposed.z,radius) && marineMovementSafe(p,proposed,[robot],buffer)) {
          p.copy(proposed);fish.blockedFor=0;fish.heading=Math.atan2(away.x,away.z)
          fish.group.rotation.set(0,fish.heading,0,'YXZ');fish.tail.rotation.y=Math.sin(elapsed*8+fish.phase)*.4
          continue
        }
      }
      fish.time+=dt
      if(p.distanceTo(fish.goal)<2||fish.time>fish.wanderFor){fish.goal=chooseGoal(p,fish.heading,radius);fish.time=0;fish.wanderFor=12+random()*20}
      let dx=fish.goal.x-p.x,dz=fish.goal.z-p.z
      const d=Math.max(.001,Math.hypot(dx,dz));dx/=d;dz/=d
      for(const [x,z,r] of rocks) {
        if(p.y>r*1.6+1+radius)continue
        const ax=p.x-x,az=p.z-z,dist=Math.hypot(ax,az),avoid=r*1.45+4+radius
        if(dist<avoid&&dist>.001){const force=(1-dist/avoid)*3.5;dx+=ax/dist*force;dz+=az/dist*force}
      }
      const px=p.x-RISER.x,pz=p.z-RISER.z,pdist=Math.hypot(px,pz),pipeAvoid=RISER.radius+4+radius
      if(pdist<pipeAvoid&&pdist>.001){const force=(1-pdist/pipeAvoid)*3.5;dx+=px/pdist*force;dz+=pz/pdist*force}
      const ax=p.x-robot.x,az=p.z-robot.z,dist=Math.hypot(ax,az)
      if(dist<5+radius&&dist>.001&&Math.abs(p.y-robot.y)<2.5+radius){dx+=ax/dist*(1-dist/(5+radius))*2.8;dz+=az/dist*(1-dist/(5+radius))*2.8}
      const desired=Math.atan2(dx,dz),delta=wrapAngle(desired-fish.heading)
      fish.heading+=clamp(delta,-.8*dt,.8*dt)
      const pitchTarget=clamp(Math.atan2(fish.goal.y-p.y,Math.max(4,d)),-.18,.18)
      fish.pitch+=(pitchTarget-fish.pitch)*Math.min(1,dt*2)
      const speed=fish.speed*(1-Math.min(.65,Math.abs(delta)*.25))
      proposed.set(p.x+Math.sin(fish.heading)*Math.cos(fish.pitch)*speed*dt,p.y+Math.sin(fish.pitch)*speed*dt,p.z+Math.cos(fish.heading)*Math.cos(fish.pitch)*speed*dt)
      if(valid(proposed.x,proposed.y,proposed.z,radius) && marineMovementSafe(p,proposed,[robot],buffer)){p.copy(proposed);fish.blockedFor=0}
      else {
        fish.blockedFor+=dt
        // Give steering time to turn instead of choosing a new random goal every frame.
        if(fish.blockedFor>=1.5){fish.goal=chooseGoal(p,fish.heading+Math.PI*.6,radius);fish.time=0;fish.blockedFor=0}
      }
      // YXZ makes yaw followed by local pitch; forward displacement and model axis agree.
      fish.group.rotation.set(-fish.pitch,fish.heading,-clamp(delta,-.5,.5)*.18,'YXZ')
      fish.tail.rotation.y=Math.sin(elapsed*(radius?3.2:5+fish.speed*2)+fish.phase)*(radius?.24:.31)
    }
  }
  // Reuse point records; the existing robot safety checks now include body radius.
  const positions: MarinePoint[]=swimmers.map(f=>({x:0,y:0,z:0,radius:f.radius}))
  return { update: updateMarine, largeAnimals: () => swimmers.flatMap((f,i)=>f.species?[{id:i,species:f.species,position:{x:f.group.position.x,y:f.group.position.y,z:f.group.position.z,radius:f.radius}}]:[]), positions: () => { swimmers.forEach((f,i)=>{const p=f.group.position;positions[i].x=p.x;positions[i].y=p.y;positions[i].z=p.z});return positions } }
}
