import * as THREE from 'three'
import { largeProfiles, type LargeSpecies } from './largeMarine'

// Procedural, countershaded anatomical models. +Z is forward.
export function createLargeMarine(species: LargeSpecies) {
  const profile=largeProfiles[species], shark=species==='reef-shark', catfish=species==='catfish'
  const group=new THREE.Group();group.scale.setScalar(profile.scale)
  const back=new THREE.Color(profile.back), flank=new THREE.Color(profile.flank), belly=new THREE.Color(profile.belly)
  // Long spindle body with a narrow tail stock and broad head; 32 x 20 rings.
  const sections=[[-1.65,.08,.11],[-1.35,.15,.19],[-.95,.28,.33],[-.45,.43,.49],[.1,.52,.54],[.65,.49,.48],[1.1,.39,.35],[1.45,.26,.21],[1.7,.08,.075],[1.76,.005,.005]]
  const pos:number[]=[], col:number[]=[], idx:number[]=[]
  const rings=36,sides=24
  for(let i=0;i<=rings;i++) {
    const t=i/rings*(sections.length-1), k=Math.min(sections.length-2,Math.floor(t)), f=t-k
    const [z,w,h]=sections[k].map((n,j)=>THREE.MathUtils.lerp(n,sections[k+1][j],f))
    for(let j=0;j<sides;j++) {
      const a=j/sides*Math.PI*2, y=Math.sin(a), x=Math.cos(a)
      pos.push(x*w*(catfish&&z>.5?1.25:1),y*h*(catfish?.77:species==='pike'?.72:1),z)
      const c=flank.clone().lerp(y>0?back:belly,Math.min(1,Math.abs(y)*1.15))
      if(species==='pike'&&y>-.4&&Math.sin(i*2.1+j*3.7)>.65)c.lerp(belly,.28)
      col.push(c.r,c.g,c.b)
      if(i<rings){const a0=i*sides+j,b0=i*sides+(j+1)%sides,c0=a0+sides,d0=b0+sides;idx.push(a0,b0,c0,b0,d0,c0)}
    }
  }
  const body=new THREE.BufferGeometry();body.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));body.setAttribute('color',new THREE.Float32BufferAttribute(col,3));body.setIndex(idx);body.computeVertexNormals()
  group.add(new THREE.Mesh(body,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.64,side:THREE.DoubleSide})))
  const finMat=new THREE.MeshStandardMaterial({color:profile.back,roughness:.7,side:THREE.DoubleSide})
  function fin(parent:THREE.Object3D, vertices:number[][]) {
    const p=vertices.flat(), indices:number[]=[]
    for(let i=1;i<vertices.length-1;i++)indices.push(0,i,i+1)
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(indices);geo.computeVertexNormals();parent.add(new THREE.Mesh(geo,finMat))
  }
  const tail=new THREE.Group();tail.position.z=-1.55;group.add(tail)
  fin(tail,[[0,.11,.08],[0,shark?.83:.52,-.69],[0,.25,-.57],[0,0,-.35],[0,-(shark?.56:.51),-.65],[0,-.10,.08]])
  // Swept dorsal and paired pectoral fins; the shark silhouette is distinct.
  fin(group,[[0,.43,.45],[0,shark?1.15:.62,-.15],[0,.63,-.47],[0,.33,-.70]])
  fin(group,[[0,.23,-1.03],[0,.43,-1.35],[0,.16,-1.49]])
  for(const side of [-1,1]) {
    fin(group,[[side*.38,-.16,.65],[side*(shark?1.38:.88),-.38,-.45],[side*.69,-.29,-.36],[side*.37,-.26,.03]])
    fin(group,[[side*.22,-.23,-.60],[side*.65,-.40,-1.10],[side*.19,-.20,-1.21]])
  }
  const dark=new THREE.MeshStandardMaterial({color:0x182225,roughness:.65})
  const eyeMat=new THREE.MeshStandardMaterial({color:0x0b1517,roughness:.19})
  function stroke(points:number[][],width=.014) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],p[2])))
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,8,width,5,false),dark))
  }
  for(const side of [-1,1]) {
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.062,10,8),eyeMat);eye.position.set(side*(catfish?.45:.34),.09,1.23);group.add(eye)
    for(let n=0;n<(shark?5:1);n++) {
      const z=.79-n*.10;stroke([[side*.43,.25,z],[side*.49,.03,z-.05],[side*.44,-.23,z-.09]])
    }
    if(catfish)for(let n=0;n<2;n++)stroke([[side*.22,-.14,1.54],[side*.54,-.22,1.36],[side*(.9+n*.15),-.29,1.04-n*.15]],.025)
  }
  stroke([[-.30,-.14,1.34],[0,-.20,1.55],[.30,-.14,1.34]],.018)
  return {group,tail}
}
