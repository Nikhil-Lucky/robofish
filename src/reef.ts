import * as THREE from 'three'
import type { HabitatKind } from './vegetationLayout'
import { reefRockPoint } from './rockReef'
import type { RockColonyKind } from './rockReef'

export type Random = () => number

// A single indexed mesh for each plant or colony, instead of one draw per branch.
class SurfaceBuilder {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  vertex(x: number, y: number, z: number, color: THREE.Color) {
    const index = this.positions.length / 3
    this.positions.push(x, y, z)
    this.colors.push(color.r, color.g, color.b)
    return index
  }

  triangle(a: number, b: number, c: number) { this.indices.push(a, b, c) }
  geometry() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}

export function seabedHeight(x: number, z: number) {
  return Math.sin(x * .08 + Math.cos(z * .06)) * .18 + Math.cos(z * .12 + x * .07) * .11 + Math.sin(x * .7 + z * .48) * .035 - .24
}

export function createSandTextures() {
  const size = 256
  const albedo = new Uint8Array(size * size * 4)
  const height = new Uint8Array(size * size * 4)
  let seed = 38192
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2, v = y / size * Math.PI * 2
      const ripple = Math.sin(v * 9 + 1.2 * Math.sin(u * 2) + .4 * Math.sin(v * 2 + u))
      const patch = .5 * Math.sin(u * 3 + v) + .5 * Math.cos(v * 3 - u * 2)
      const grain = random() - .5
      const value = clamp(209 + ripple * 12 + patch * 13 + grain * 28)
      const relief = clamp(128 + ripple * 42 + patch * 9 + grain * 40)
      const i = (y * size + x) * 4
      albedo[i] = value; albedo[i + 1] = clamp(value * .97); albedo[i + 2] = clamp(value * .88); albedo[i + 3] = 255
      height[i] = relief; height[i + 1] = relief; height[i + 2] = relief; height[i + 3] = 255
    }
  }
  const make = (data: Uint8Array) => {
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(14, 14)
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
  }
  const map = make(albedo)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, bumpMap: make(height) }
}

export function seaweedGeometry(random: Random, variant: number) {
  const builder = new SurfaceBuilder()
  const palette = [0x44784a, 0x2e7761, 0x668646, 0x397e6c, 0x517b58, 0x6a7c45, 0x2c6c63, 0x5b8a72]
  const base = new THREE.Color(palette[variant % palette.length])
  const leaves = 8 + Math.floor(random() * 6)
  for (let leaf = 0; leaf < leaves; leaf++) {
    const angle = random() * Math.PI * 2
    const dx = Math.cos(angle), dz = Math.sin(angle)
    const sx = -dz, sz = dx
    const length = .65 + random() * 1.55
    const width = .10 + random() * .16
    const sweep = .25 + random() * .85
    const wave = random() * Math.PI * 2
    const twist = (random() - .5) * 1.4
    let prev: number[] = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      const bend = sweep * t * t + .09 * Math.sin(t * 5 + wave) * t
      const centerX = dx * bend + dx * .11, centerZ = dz * bend + dz * .11
      const centerY = length * (t - .14 * t * t * t)
      const taper = Math.max(.012, Math.pow(Math.sin(Math.PI * (.05 + t * .95)), .72))
      const w = width * taper
      const row: number[] = []
      for (let j = 0; j < 5; j++) {
        const side = (j - 2) / 2
        const curl = Math.sin(t * 9 + wave + side * .8) * .045 * Math.abs(side) * t
        const ridge = (1 - side * side) * w * .26
        const shade = .72 + t * .23 + (j === 2 ? .13 : .025) + random() * .06
        const color = base.clone().multiplyScalar(shade)
        row.push(builder.vertex(centerX + sx * side * w + dx * ridge, centerY + side * w * twist * t + curl, centerZ + sz * side * w + dz * ridge, color))
      }
      if (prev.length) for (let j = 0; j < 4; j++) {
        builder.triangle(prev[j], row[j], prev[j + 1]); builder.triangle(prev[j + 1], row[j], row[j + 1])
      }
      prev = row
    }
  }
  return builder.geometry()
}

export function coralGeometry(random: Random, variant: number) {
  const builder = new SurfaceBuilder()
  const palette = [0xc67f58, 0xb95e65, 0xdbad78, 0xaa796b, 0x9e768d, 0x8c945d, 0xb36d5d]
  const base = new THREE.Color(palette[variant % palette.length])
  const fan = variant % 5 === 3
  const plate = variant % 5 === 4
  // Branches use continuous tapered rings, with no decorative spheres at the tips.
  function branch(start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, level: number) {
    const dir = direction.clone().normalize()
    const end = start.clone().addScaledVector(dir, length)
    const bend = new THREE.Vector3((random() - .5) * .30, .05 + random() * .12, (random() - .5) * .30).multiplyScalar(length)
    if (fan) bend.z *= .12
    const mid = start.clone().lerp(end, .5).add(bend)
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    const frames = curve.computeFrenetFrames(7, false)
    const sides = 8
    let prev: number[] = []
    for (let i = 0; i <= 7; i++) {
      const t = i / 7, center = curve.getPointAt(t)
      const taper = radius * (1 - t * (level === 0 ? .92 : .54))
      const row: number[] = []
      for (let j = 0; j < sides; j++) {
        const theta = j / sides * Math.PI * 2
        const rough = taper * (1 + .075 * Math.sin(i * 2.8 + j * 1.9) + random() * .035)
        const point = center.clone().addScaledVector(frames.normals[i], Math.cos(theta) * rough).addScaledVector(frames.binormals[i], Math.sin(theta) * rough)
        const color = base.clone().lerp(new THREE.Color(0xe7d9b6), Math.pow(t,8)*(level===0?.48:.10)).multiplyScalar(.69 + .28 * t + random() * .11)
        row.push(builder.vertex(point.x, point.y, point.z, color))
      }
      if (prev.length) for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        builder.triangle(prev[j], prev[k], row[j]); builder.triangle(row[j], prev[k], row[k])
      }
      prev = row
    }
    const tip = builder.vertex(end.x, end.y, end.z, base.clone().multiplyScalar(1.02))
    for (let j = 0; j < sides; j++) builder.triangle(prev[j], prev[(j + 1) % sides], tip)
    if (level <= 0) return
    const children = level === 3 ? 3 : 2
    const heading = Math.atan2(dir.z, dir.x)
    for (let i = 0; i < children; i++) {
      const a = heading + (i - (children - 1) / 2) * (1.4 + random() * .65) + (random() - .5) * .4
      const childDir = fan
        ? new THREE.Vector3(Math.cos(a) * .78, .75 + random() * .35, (random() - .5) * .12)
        : new THREE.Vector3(Math.cos(a) * (.5 + random() * .35), .65 + random() * .5, Math.sin(a) * (.5 + random() * .35))
      const joint = curve.getPointAt(i === 0 ? .72 : .97)
      branch(joint, childDir, length * (.52 + random() * .19), radius * .58, level - 1)
    }
  }
  if (plate) {
    // Layered, rippled discs resemble plating corals rather than cylindrical props.
    branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(.1, 1, 0), .58, .15, 0)
    for (let layer = 0; layer < 4; layer++) {
      const cy = .26 + layer * .17, r = .66 - layer * .095 + random() * .10
      const center = builder.vertex(0, cy, 0, base.clone().multiplyScalar(.74))
      let previous: number[] = []
      for (let ring = 1; ring <= 5; ring++) {
        const row: number[] = [], t = ring / 5
        for (let j = 0; j < 32; j++) {
          const a = j / 32 * Math.PI * 2
          const radius = r * t * (1 + .13 * Math.sin(a * 5 + layer) + .06 * Math.cos(a * 9))
          const y = cy + .10 * t * t + .045 * Math.sin(a * 7 + layer) * t
          row.push(builder.vertex(Math.cos(a) * radius, y, Math.sin(a) * radius, base.clone().multiplyScalar(.70 + t * .32 + random() * .09)))
        }
        for (let j = 0; j < 32; j++) {
          const k = (j + 1) % 32
          if (previous.length) { builder.triangle(previous[j], row[j], previous[k]); builder.triangle(previous[k], row[j], row[k]) }
          else builder.triangle(center, row[k], row[j])
        }
        previous = row
      }
    }
  } else {
    const trunks = fan ? 2 : 3 + Math.floor(random() * 2)
    for (let i = 0; i < trunks; i++) {
      const a = i / trunks * Math.PI * 2 + random() * .4
      const root = new THREE.Vector3(Math.cos(a) * .16, -.04, Math.sin(a) * (fan ? .04 : .16))
      const dir = new THREE.Vector3(Math.cos(a) * .38, 1, fan ? 0 : Math.sin(a) * .38)
      branch(root, dir, .48 + random() * .22, .10 + random() * .04, 3)
    }
  }
  return builder.geometry()
}

// Distinct habitat silhouettes: long ribbon kelp, fine seagrass, branching
// sea fans, stony corals, hollow tube sponges and broad algae leaves.

export function habitatGeometry(random: Random, kind: HabitatKind, variant: number) {
  const b = new SurfaceBuilder()
  const colors: Record<HabitatKind, number[]> = {
    kelp: [0x9c8b39,0x7d9c36,0x657e2d,0xb1a34d], grass: [0x75a94b,0x4b9445,0x8fb85a,0x538f58],
    fan: [0xd76150,0xe68a59,0xbd4c68,0xe59c76], coral: [0xd48265,0xd8ae69,0xc77189,0xbb8c9f],
    sponge: [0xe8a447,0xc56e55,0x9a76ac,0xd6bd70], leaf: [0x418e65,0x68a76b,0x319f83,0x809d46],
  }
  const base = new THREE.Color(colors[kind][variant % 4])
  const shade = (n: number) => base.clone().multiplyScalar(n)
  const v = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z)
  function ribbon(start: THREE.Vector3, end: THREE.Vector3, width: number, bend: number, phase: number, steps = 12) {
    const d=end.clone().sub(start), horizontal = Math.atan2(d.z,d.x)
    const side=v(-Math.sin(horizontal),0,Math.cos(horizontal))
    let prev:number[]=[]
    for(let i=0;i<=steps;i++) {
      const t=i/steps, center=start.clone().addScaledVector(d,t)
      center.x+=Math.cos(phase)*bend*t*t;center.z+=Math.sin(phase)*bend*t*t
      const w=width*Math.max(.015,Math.pow(Math.sin(Math.PI*(.055+.945*t)),.63))
      const row:number[]=[]
      for(let j=0;j<5;j++) {
        const s=(j-2)/2, p=center.clone().addScaledVector(side,s*w)
        p.y+=(1-s*s)*w*.32 + Math.sin(t*14+phase)*s*w*.22
        p.x+=Math.sin(t*12+phase+s)*w*.15*t
        row.push(b.vertex(p.x,p.y,p.z,shade(.65+t*.34+(j===2?.19:0)+random()*.08)))
      }
      if(prev.length) for(let j=0;j<4;j++){b.triangle(prev[j],row[j],prev[j+1]);b.triangle(prev[j+1],row[j],row[j+1])}
      prev=row
    }
  }
  function tube(a: THREE.Vector3, c: THREE.Vector3, r: number, tip: number, sides=7) {
    const dir=c.clone().sub(a).normalize(), normal=v(0,1,0)
    if(Math.abs(dir.dot(normal))>.95) normal.set(1,0,0)
    normal.cross(dir).normalize();const binormal=dir.clone().cross(normal).normalize()
    const rows:number[][]=[]
    for(let i=0;i<2;i++) {
      const p=i?c:a, rad=i?tip:r, row:number[]=[]
      for(let j=0;j<sides;j++) {const theta=j/sides*Math.PI*2,q=p.clone().addScaledVector(normal,Math.cos(theta)*rad).addScaledVector(binormal,Math.sin(theta)*rad);row.push(b.vertex(q.x,q.y,q.z,shade(.76+i*.2+random()*.13)))}
      rows.push(row)
    }
    for(let j=0;j<sides;j++){const k=(j+1)%sides;b.triangle(rows[0][j],rows[0][k],rows[1][j]);b.triangle(rows[1][j],rows[0][k],rows[1][k])}
  }
  if(kind==='grass' || kind==='leaf') {
    const count=kind==='grass'?76:21
    for(let i=0;i<count;i++) {
      const a=random()*Math.PI*2,r=Math.sqrt(random())*.7,dir=random()*Math.PI*2,h=.38+random()*.65
      const x=Math.cos(a)*r,z=Math.sin(a)*r
      ribbon(v(x,0,z),v(x+Math.cos(dir)*.23,h,z+Math.sin(dir)*.23),kind==='grass'?.012+random()*.018:.075+random()*.11,.12+random()*.23,dir,kind==='grass'?12:20)
    }
  } else if(kind==='kelp') {
    for(let stalk=0;stalk<4;stalk++) {
      const a=stalk*Math.PI*2/4+random()*.55,x=Math.cos(a)*.22,z=Math.sin(a)*.22,h=.72+random()*.32
      const stem=(t:number)=>v(x+Math.cos(a)*t*t*.34+Math.sin(t*5+a)*.075*t,h*t,z+Math.sin(a)*t*t*.34)
      for(let j=0;j<16;j++)tube(stem(j/16),stem((j+1)/16),.016,.013,7)
      for(let j=0;j<8;j++) {
        const t=.08+j*.091,p=stem(t),angle=a+j*2.39,length=.25+random()*.25
        ribbon(p,v(p.x+Math.cos(angle)*length,Math.min(1.06,p.y+.22+random()*.22),p.z+Math.sin(angle)*length),.065+random()*.075,.14,angle,22)
      }
    }
  } else if(kind==='fan') {
    function twig(a:THREE.Vector3,angle:number,length:number,r:number,level:number) {
      const c=a.clone().add(v(Math.sin(angle)*length,Math.cos(angle)*length,(random()-.5)*.06))
      tube(a,c,r,r*.72,5)
      if(level===0)return
      twig(c,angle-.25-random()*.23,length*.72,r*.65,level-1)
      twig(c,angle+.25+random()*.23,length*.72,r*.65,level-1)
    }
    for(let i=0;i<7;i++)twig(v(0,.02,0),(i-3)*.29,.30+random()*.07,.025,4)
  } else if(kind==='sponge') {
    for(let k=0;k<10;k++) {
      const a=random()*Math.PI*2,d=Math.sqrt(random())*.55,h=.3+random()*.65,r=.07+random()*.10
      const x=Math.cos(a)*d,z=Math.sin(a)*d, rows:number[][]=[]
      for(let i=0;i<=6;i++) {
        const t=i/6,row:number[]=[]
        for(let j=0;j<12;j++){const angle=j*Math.PI*2/12,rad=r*(.7+.35*t)*(1+.07*Math.sin(angle*3+k));row.push(b.vertex(x+Math.cos(angle)*rad+t*t*x*.23,h*t,z+Math.sin(angle)*rad+t*t*z*.23,shade(.66+.32*t+random()*.09)))}
        rows.push(row)
      }
      const inner:number[]=[], deep:number[]=[]
      for(let j=0;j<12;j++){const a=j*Math.PI*2/12;inner.push(b.vertex(x*1.23+Math.cos(a)*r*.67,h-.014,z*1.23+Math.sin(a)*r*.67,shade(.48)));deep.push(b.vertex(x*1.23+Math.cos(a)*r*.58,h*.62,z*1.23+Math.sin(a)*r*.58,shade(.25)))}
      rows.push(inner,deep)
      for(let i=0;i<rows.length-1;i++)for(let j=0;j<12;j++){const n=(j+1)%12;b.triangle(rows[i][j],rows[i][n],rows[i+1][j]);b.triangle(rows[i+1][j],rows[i][n],rows[i+1][n])}
    }
  }
  const geometry=kind==='coral'?coralGeometry(random,variant%2===1?4:variant):b.geometry()
  // Normalize dimensions so the placement clearance covers the complete mesh.
  const p=geometry.attributes.position
  let radius=0,minY=Infinity,maxY=-Infinity
  for(let i=0;i<p.count;i++){radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));minY=Math.min(minY,p.getY(i));maxY=Math.max(maxY,p.getY(i))}
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)/Math.max(.001,radius),(p.getY(i)-minY)/Math.max(.001,maxY-minY),p.getZ(i)/Math.max(.001,radius))
  geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.computeBoundingBox()
  return geometry
}

// Broad, weathered reef outcrop: continuous lobed rock with mottled mineral/algal colours.
export function reefRockGeometry(radius:number,variant:number) {
  const b=new SurfaceBuilder(), rings=38,sides=88
  const dark=new THREE.Color(0x354b42), stone=new THREE.Color(0x85816a), algae=new THREE.Color(0x657c40)
  const colorAt=(x:number,y:number,z:number)=>{
    const noise=.5+.24*Math.sin(x*12+z*9+variant)+.16*Math.cos(z*21-y*17)+.10*Math.sin(x*39+z*28)
    return dark.clone().lerp(stone,Math.max(0,Math.min(1,noise+(y+.5)*.23))).lerp(algae,Math.max(0,Math.sin(x*8-z*11+variant)*.32))
  }
  const center=reefRockPoint(0,0,variant)
  const top=b.vertex(0,center.y*radius,0,colorAt(0,center.y,0))
  let prev:number[]=[]
  for(let ring=1;ring<=rings;ring++) {
    const row:number[]=[]
    for(let j=0;j<sides;j++) {
      const p=reefRockPoint(ring/rings,j/sides*Math.PI*2,variant)
      row.push(b.vertex(p.x*radius,p.y*radius,p.z*radius,colorAt(p.x,p.y,p.z)))
    }
    for(let j=0;j<sides;j++) {const k=(j+1)%sides
      if(prev.length){b.triangle(prev[j],prev[k],row[j]);b.triangle(prev[k],row[k],row[j])}
      else b.triangle(top,row[k],row[j])
    }
    prev=row
  }
  const bottom=b.vertex(0,-1.0*radius,0,dark)
  for(let j=0;j<sides;j++)b.triangle(bottom,prev[j],prev[(j+1)%sides])
  return b.geometry()
}

// Rounded brain-like and bushy soft-coral colonies, distinct from thin branching coral.
export function rockColonyGeometry(random:Random,kind:RockColonyKind,variant:number) {
  if(kind==='soft')return habitatGeometry(random,'coral',variant%2===0?0:2)
  if(kind!=='mound')return habitatGeometry(random,kind,variant)
  const b=new SurfaceBuilder()
  const palette=[0xc9ac73,0xc18c55,0x8e9d52,0xc58e87]
  const base=new THREE.Color(palette[variant%4]);const count=14
  for(let n=0;n<count;n++) {
    const a=n*2.39996,dist=n===0?0:Math.sqrt(random())*.65
    const cx=Math.cos(a)*dist,cz=Math.sin(a)*dist
    const rr=.24+random()*.23,h=rr*(.55+random()*.5)
    const rings=16,sides=30;let prev:number[]=[]
    for(let i=0;i<=rings;i++) {
      const t=i/rings,theta=t*Math.PI*.5,row:number[]=[]
      for(let j=0;j<sides;j++) {
        const phi=j/sides*Math.PI*2
        const ridge=Math.sin(phi*9+theta*15+Math.sin(phi*3+theta*8)*1.5+n)*Math.sin(theta*2)
        const r=rr*Math.cos(theta)*(1+.12*ridge)
        row.push(b.vertex(cx+Math.cos(phi)*r,Math.sin(theta)*h*(1+.18*ridge),cz+Math.sin(phi)*r,base.clone().multiplyScalar(.59+.23*t+.22*ridge+random()*.07)))
      }
      if(prev.length)for(let j=0;j<sides;j++){const k=(j+1)%sides;b.triangle(prev[j],prev[k],row[j]);b.triangle(prev[k],row[k],row[j])}
      prev=row
    }
  }
  const geometry=b.geometry(),p=geometry.attributes.position
  let r=0,h=0
  for(let i=0;i<p.count;i++){r=Math.max(r,Math.hypot(p.getX(i),p.getZ(i)));h=Math.max(h,p.getY(i))}
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)/r,p.getY(i)/h,p.getZ(i)/r)
  geometry.computeVertexNormals();geometry.computeBoundingSphere();geometry.computeBoundingBox()
  return geometry
}
