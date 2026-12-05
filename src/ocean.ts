import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export type ViewMode = 'orbit' | 'follow' | 'top'
export type OceanSettings = { running: boolean; visibility: number; view: ViewMode; reset: number }
export const sceneCounts = { waste: 8, obstacles: 9 }

export function createOcean(host: HTMLDivElement, read: () => OceanSettings) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0b495d)
  scene.fog = new THREE.FogExp2(0x0b495d, 0.035)
  const camera = new THREE.PerspectiveCamera(53, 1, 0.1, 150)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.35
  host.appendChild(renderer.domElement)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.minDistance = 5
  controls.maxDistance = 46
  controls.maxPolarAngle = Math.PI * 0.49
  controls.target.set(0, 1.5, 0)
  camera.position.set(17, 13, 22)
  controls.update()
  scene.add(new THREE.HemisphereLight(0xa5eaff, 0x415c4a, 2.4))
  const sun = new THREE.DirectionalLight(0xb7edff, 2.6)
  sun.position.set(-8, 20, 5)
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0x2b9db7, 1.2)
  fill.position.set(10, 5, -12)
  scene.add(fill)
  let seed = 761
  function rand() { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
  const mat = (color: number, roughness = 0.65, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const sand = new THREE.PlaneGeometry(64, 64, 64, 64)
  sand.rotateX(-Math.PI / 2)
  const pos = sand.attributes.position
  const colors: number[] = []
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const h = Math.sin(x * .44 + Math.cos(z * .28)) * .14 + Math.cos(z * .7 + x * .33) * .09
    pos.setY(i, h - 0.22)
    c.setHSL(.12 + rand() * .022, .23, .36 + rand() * .1)
    colors.push(c.r, c.g, c.b)
  }
  sand.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  sand.computeVertexNormals()
  scene.add(new THREE.Mesh(sand, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })))
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), new THREE.MeshBasicMaterial({color: 0x65c5d1, transparent: true, opacity: .11, side: THREE.DoubleSide, depthWrite: false}))
  surface.rotation.x = -Math.PI / 2; surface.position.y = 12; scene.add(surface)
  const rockMat = mat(0x637e79)
  const rocks = [[-7,-7,1.35],[7,-7,1.4],[-8,4,1.5],[8,5,1.35],[-11,-1,1.15],[11,-2,1.1],[0,-10,1.3],[-4,10,1.15],[5,10,1.2]]
  for (const [x,z,r] of rocks) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat)
    rock.position.set(x,r*.48,z); rock.scale.set(1.25,.75,1); rock.rotation.y=rand()*6.28; scene.add(rock)
  }
  const plants: THREE.Group[] = []
  const plantMats = [mat(0x247c70), mat(0x378b77), mat(0x568c67)]
  for (let i=0;i<52;i++) {
    const a=rand()*Math.PI*2, r=10+rand()*17
    const group = new THREE.Group(); group.position.set(Math.cos(a)*r, -.13, Math.sin(a)*r)
    for(let j=0;j<4;j++) {
      const h=.7+rand()*2.1, lean=(rand()-.5)*.9
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(j*.15,0,0),new THREE.Vector3(j*.12+lean*.2,h*.55,.15),new THREE.Vector3(j*.15+lean,h,.25))
      const blade = new THREE.Mesh(new THREE.TubeGeometry(curve, 9, .055+rand()*.045, 5, false),plantMats[j%3]); group.add(blade)
    }
    group.rotation.y=rand()*6.28; scene.add(group); plants.push(group)
  }
  const plastic=mat(0x99d9d9,.22,.08), cap=mat(0x2c82a8), label=mat(0x237eaa), canMat=mat(0xc58a54,.32,.45), bagMat=new THREE.MeshStandardMaterial({color:0xd1d9b4, roughness:.85, side:THREE.DoubleSide})
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x=0,y=0,z=0) {const m=new THREE.Mesh(geometry,material); m.position.set(x,y,z); parent.add(m); return m}
  const litterPositions = [[-4,-3],[3,-4],[5,1],[-3,5],[-6,0],[1,7],[6,-5],[-1,-7]]
  for(let i=0;i<litterPositions.length;i++) {
    const [x,z]=litterPositions[i]; const g=new THREE.Group(); g.position.set(x,.28,z); g.rotation.y=rand()*6.28
    const type=i%3
    if(type===0){
      const b=new THREE.Group(); g.add(b); b.rotation.z=Math.PI/2
      mesh(new THREE.CylinderGeometry(.25,.26,1.05,16),plastic,b)
      mesh(new THREE.CylinderGeometry(.12,.25,.23,16),plastic,b,0,.64)
      mesh(new THREE.CylinderGeometry(.125,.125,.16,12),cap,b,0,.83)
      mesh(new THREE.CylinderGeometry(.264,.264,.38,16),label,b,0,-.03)
    } else if(type===1) {
      const b=new THREE.Group();g.add(b);b.rotation.z=Math.PI/2
      mesh(new THREE.CylinderGeometry(.27,.27,.82,16),canMat,b)
      mesh(new THREE.CylinderGeometry(.28,.28,.05,16),plastic,b,0,.42)
      mesh(new THREE.CylinderGeometry(.28,.28,.05,16),plastic,b,0,-.42)
    } else {
      const bag=new THREE.PlaneGeometry(.95,.75,5,5);const p=bag.attributes.position
      for(let k=0;k<p.count;k++)p.setZ(k,(rand()-.5)*.19)
      bag.computeVertexNormals();const b=mesh(bag,bagMat,g);b.rotation.x=-Math.PI/2+.2
      const handle=mesh(new THREE.TorusGeometry(.17,.035,5,12),bagMat,g,0,.05,-.42);handle.rotation.x=Math.PI/2
    }
    scene.add(g)
  }
  const fish = new THREE.Group(); scene.add(fish)
  const shell=mat(0xc6dce1,.32,.6), dark=mat(0x19364a,.4,.4), blue=mat(0x168ba8,.37,.3)
  const glow = new THREE.MeshStandardMaterial({color:0x53e7ed,emissive:0x18c9e2,emissiveIntensity:1.3})
  const body=mesh(new THREE.SphereGeometry(1,32,20),shell,fish); body.scale.set(.75,.63,1.65)
  const nose=mesh(new THREE.SphereGeometry(.49,24,16),dark,fish,0,.02,1.24); nose.scale.set(1,.9,.65)
  mesh(new THREE.SphereGeometry(.24,20,16),glow,fish,0,.04,1.57)
  for(const sign of [-1,1]) {
    const eye=mesh(new THREE.SphereGeometry(.14,16,12),glow,fish,sign*.57,.12,.85);eye.scale.x=.6
    const fin=mesh(new THREE.SphereGeometry(1,16,10),blue,fish,sign*.79,-.1,-.2);fin.scale.set(.75,.07,.34);fin.rotation.y=sign*.45;fin.rotation.z=-sign*.2
    const stripe=mesh(new THREE.BoxGeometry(.06,.13,.65),glow,fish,sign*.73,.02,.04);stripe.rotation.y=sign*.04
  }
  const dorsal=mesh(new THREE.SphereGeometry(1,16,10),blue,fish,0,.57,-.23);dorsal.scale.set(.10,.51,.52);dorsal.rotation.x=.33
  const tail=new THREE.Group();tail.position.z=-1.27;fish.add(tail)
  const joint=mesh(new THREE.CylinderGeometry(.30,.16,.75,16),dark,tail,0,0,-.35);joint.rotation.x=Math.PI/2
  const tailFin=mesh(new THREE.SphereGeometry(1,16,10),blue,tail,0,0,-.78);tailFin.scale.set(.10,.78,.38)
  const ring=mesh(new THREE.TorusGeometry(.53,.055,8,28),dark,fish,0,0,.7);ring.scale.y=.85
  const lamp=new THREE.PointLight(0x7ceaff,5,6,2);lamp.position.set(0,0,1.8);fish.add(lamp)
  const particles=new Float32Array(420*3)
  for(let i=0;i<420;i++){particles[3*i]=(rand()-.5)*52;particles[3*i+1]=rand()*12;particles[3*i+2]=(rand()-.5)*52}
  const pgeo=new THREE.BufferGeometry();pgeo.setAttribute('position',new THREE.BufferAttribute(particles,3));const plankton=new THREE.Points(pgeo,new THREE.PointsMaterial({color:0xb5e9e4,size:.045,transparent:true,opacity:.62,depthWrite:false}));scene.add(plankton)
  const resize=()=>{const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}
  const observer=new ResizeObserver(resize);observer.observe(host);resize()
  let frame=0, last=performance.now(), swim=0, elapsed=0, reset=-1, view:ViewMode|undefined
  const target=new THREE.Vector3(), ahead=new THREE.Vector3(), offset=new THREE.Vector3()
  function animate(now:number) {
    const dt=Math.min((now-last)/1000,.05);last=now;elapsed+=dt
    const s=read()
    if(s.reset!==reset){reset=s.reset;swim=0;view=undefined}
    if(s.running)swim+=dt*.24
    fish.position.set(Math.sin(swim)*3.3,2.05+Math.sin(swim*2)*.28,Math.cos(swim)*2.6)
    fish.rotation.y=Math.atan2(3.3*Math.cos(swim),-2.6*Math.sin(swim));tail.rotation.y=s.running?Math.sin(elapsed*8)*.42:0
    for(let i=0;i<plants.length;i++)plants[i].rotation.z=Math.sin(elapsed*1.1+i)*.07
    plankton.position.y=Math.sin(elapsed*.19)*.4
    if(scene.fog instanceof THREE.FogExp2)scene.fog.density=.017+(100-s.visibility)*.0012
    if(view!==s.view){view=s.view;controls.enabled=view!=='follow';if(view==='orbit'){camera.position.set(17,13,22);controls.target.set(0,1.5,0)}else if(view==='top'){camera.position.set(0,32,.01);controls.target.set(0,0,0)}}
    if(view==='follow'){
      offset.set(0,3.1,-6.8).applyQuaternion(fish.quaternion).add(fish.position)
      ahead.set(0,0,3).applyQuaternion(fish.quaternion).add(fish.position)
      camera.position.lerp(offset,.075);target.copy(controls.target).lerp(ahead,.1);controls.target.copy(target)
    }
    controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate)
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();controls.dispose();const materials=new Set<THREE.Material>();const geometries=new Set<THREE.BufferGeometry>();scene.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Points){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer.dispose();renderer.domElement.remove()}
}
