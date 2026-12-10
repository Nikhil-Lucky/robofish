import * as THREE from 'three'
import { environments, type EnvironmentId } from './environments'
import { createReefLighting } from './reefLighting'
import { RenderBudget } from './renderBudget'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Navigator, NAV_BOUND, segmentSafe } from './navigation'
import { DOCK, PowerManager } from './power'
import { DockMechanism, RISER, RISER_HEIGHTS, RISER_OUTLET_Y, WATER_SURFACE_Y } from './dockMechanism'
import { createIndustrialDock } from './industrialDock'
import type { PowerSnapshot, ReturnReason } from './power'
import { Collector, STORAGE_CAPACITY } from './collection'
import type { CollectionSnapshot } from './collection'
import { movementAxes } from './movement'
import { DEFAULT_CURRENT, waterCurrent, propulsionFactor, driftWaste } from './currents'
import type { WaterCurrent } from './currents'
import type { JoystickInput } from './movement'
import type { Drive } from './movement'
import { generateWorld } from './worldLayout'
import { createMarineLife } from './marine'
import { marineMovementSafe, marinePickupSafe, marineSnapshot } from './marineSafety'
import type { MarineSnapshot } from './marineSafety'
import { ThreatProtection, chooseRetreat } from './threatProtection'
import type { ThreatSnapshot } from './threatProtection'
import { createSandTextures, seabedHeight, habitatGeometry, reefRockGeometry, rockColonyGeometry } from './reef'
import { rockColonies } from './rockReef'
import type { RockColonyKind } from './rockReef'
import { habitatLayout } from './vegetationLayout'
import type { HabitatKind, HabitatPatch } from './vegetationLayout'
import type { NavigationSnapshot } from './navigation'
import { appendWaterSample, sampleWater } from './waterQuality'
import type { WaterSample } from './waterQuality'
import { MissionLog } from './missionLog'
import type { MissionLogSnapshot, PickupEvent } from './missionLog'
import { isFresh } from './visionNavigation'
import { annotationRect, selectAnnotations } from './sceneAnnotations'
import type { SceneAnnotation, SceneAnnotationFrame } from './sceneAnnotations'
import type { VisionFrame, VisionEvidence, ProjectedWaste } from './visionNavigation'

export type ViewMode = 'orbit' | 'follow' | 'top'
export type OnboardView = 'forward' | 'collection'
export type Telemetry = { depth: number; speed: number; clearance: number | null; blocked: boolean; stops: number; navigation?: NavigationSnapshot; collection?: CollectionSnapshot; waterSamples?: readonly WaterSample[]; missionSeconds?: number; missionDistance?: number; missionLog?: MissionLogSnapshot; power?: PowerSnapshot; current?: WaterCurrent; marine?: MarineSnapshot; threat?: ThreatSnapshot }
export type OceanSettings = { running: boolean; visibility: number; view: ViewMode; reset: number; mode: 'manual' | 'cruise' | 'auto'; drive: readonly Drive[]; joystick?: JoystickInput; cameraEnabled: boolean; collectRequest: number; visionNavigation: boolean; visionEpoch: number; dockRequest?: number; resumeRequest?: number; currentStrength?: number; cameraDemand?: boolean; cameraBackgroundOnly?: boolean }
const world = generateWorld()
export const sceneCounts = { waste: world.litter.length, obstacles: world.rocks.length }
const NAV_DEPTH = WATER_SURFACE_Y
const CRUISE_Y = 2.8

export function createOcean(
  host: HTMLDivElement,
  read: () => OceanSettings,
  report: (value: Telemetry) => void,
  feed: HTMLCanvasElement,
  onFirstFrame: () => void,
  onFrame?: (view: OnboardView, frame: VisionFrame | null, annotations: SceneAnnotationFrame) => void,
  readEvidence?: () => VisionEvidence | null,
  environment: EnvironmentId = 'ocean',
) {
  const profile = environments[environment]
  const world = generateWorld(environment)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(profile.waterColor)
  scene.fog = new THREE.FogExp2(profile.waterColor, 0.026)
  const reefLight = createReefLighting(scene, NAV_DEPTH)

  const camera = new THREE.PerspectiveCamera(53, 1, 0.1, 260)
  const onboardCamera = new THREE.PerspectiveCamera(68, 16 / 9, 0.08, 90)
  const feedContext = feed.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!feedContext) throw new Error('Camera canvas unavailable')

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  const renderBudget = new RenderBudget()
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  host.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.minDistance = 8
  controls.maxDistance = 78
  controls.maxPolarAngle = Math.PI * 0.49
  controls.target.set(0, 3.0, 2.6)
  camera.position.set(14, 8.8, 27)
  controls.update()

  scene.add(new THREE.HemisphereLight(profile.skyLight, 0x293c28, 1.25))
  const sun = new THREE.DirectionalLight(0xd8f5ef, 3.6)
  sun.position.set(-16, 32, 14)
  scene.add(sun)
  const fill = new THREE.DirectionalLight(profile.fillLight, .65)
  fill.position.set(22, 7, -18)
  scene.add(fill)

  let seed = 9187
  function rand() { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
  const mat = (color: number, roughness = 0.65, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  const power = new PowerManager()
  const dockMechanism = new DockMechanism()
  let pendingReturn: ReturnReason | null = null
  let lastDockRequest = 0
  let lastResumeRequest = 0

  const sandTextures = createSandTextures()
  const floorMaterial = reefLight.decorate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: sandTextures.map, bumpMap: sandTextures.bumpMap, bumpScale: .09 }), 'sand')
  for (let tz = -1; tz <= 1; tz++) {
    for (let tx = -1; tx <= 1; tx++) {
      const sand = new THREE.PlaneGeometry(80, 80, 56, 56)
      sand.rotateX(-Math.PI / 2)
      const pos = sand.attributes.position
      const colors: number[] = []
      const c = new THREE.Color()
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + tx * 80
        const z = pos.getZ(i) + tz * 80
        pos.setY(i, seabedHeight(x, z))
        c.setHSL(profile.sandHue + rand() * .025, profile.sandSaturation, profile.sandLightness + .045*Math.sin(x*.5+z*.31)+rand()*.045)
        colors.push(c.r, c.g, c.b)
      }
      sand.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      sand.computeVertexNormals()
      const tile = new THREE.Mesh(sand, floorMaterial)
      tile.position.set(tx * 80, 0, tz * 80)
      scene.add(tile)
    }
  }

  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 320),
    reefLight.surfaceMaterial,
  )
  surface.rotation.x = -Math.PI / 2
  surface.position.y = NAV_DEPTH
  scene.add(surface)

  const rocks = world.rocks
  const stoneMaterial = reefLight.decorate(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide}), 'stone')
  const attachedMaterial = reefLight.decorate(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide}), 'coral')
  const rockKinds: RockColonyKind[] = ['mound','soft','fan','sponge','coral']
  const attachedTemplates = new Map<string,THREE.BufferGeometry>()
  for(const kind of rockKinds)for(let i=0;i<4;i++)attachedTemplates.set(`${kind}:${i}`,rockColonyGeometry(rand,kind,i))
  const attachedInstances = new Map<string, THREE.Matrix4[]>()
  const mount = new THREE.Object3D()
  for (const [index,[x,z,r]] of rocks.entries()) {
    const variant=index%9
    const formation=new THREE.Group()
    formation.position.set(x,r*.48,z)
    formation.rotation.y=rand()*Math.PI*2
    formation.add(new THREE.Mesh(reefRockGeometry(r,variant),stoneMaterial))
    formation.updateMatrix()
    // Colonies grow from the rock itself and fit within the existing collision sphere.
    for(const patch of environment === 'ocean' ? rockColonies(variant,r>=2.6) : []) {
      const key=`${patch.kind}:${patch.variant}`
      if(!attachedTemplates.has(key))continue
      mount.position.set(patch.x*r,patch.y*r,patch.z*r)
      mount.scale.set(patch.radius*r,patch.height*r,patch.radius*r)
      mount.rotation.set(0,patch.angle,0)
      mount.updateMatrix()
      const matrices=attachedInstances.get(key)??[]
      matrices.push(new THREE.Matrix4().multiplyMatrices(formation.matrix,mount.matrix))
      attachedInstances.set(key,matrices)
    }
    scene.add(formation)
  }
  // Batch attached colonies by shared template rather than drawing each separately.
  for(const [key,matrices] of attachedInstances) {
    const geometry=attachedTemplates.get(key)
    if(!geometry)continue
    const colonies=new THREE.InstancedMesh(geometry,attachedMaterial,matrices.length)
    matrices.forEach((matrix,index)=>colonies.setMatrixAt(index,matrix))
    colonies.instanceMatrix.needsUpdate=true
    colonies.computeBoundingSphere()
    scene.add(colonies)
  }

  // Dedicated local reef coverage instead of scattering most plants across the 180m map.
  let habitatSeed=9187
  const habitatRandom=()=>{habitatSeed=(Math.imul(1664525,habitatSeed)+1013904223)>>>0;return habitatSeed/4294967296}
  const habitat = habitatLayout(rocks, world.litter, NAV_BOUND, DOCK, RISER, habitatRandom, environment)
  const reefMaterial = reefLight.decorate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, side: THREE.DoubleSide }), 'coral')
  const vegetationMaterial = reefLight.decorate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68, side: THREE.DoubleSide }), 'plant')
  const templates = new Map<string, THREE.BufferGeometry>()
  const plants: { mesh: THREE.InstancedMesh; patches: HabitatPatch[] }[] = []
  const habitatBatches = new Map<string, HabitatPatch[]>()
  const kinds: HabitatKind[] = ['kelp', 'grass', 'fan', 'coral', 'sponge', 'leaf']
  for (const kind of kinds) for (let i=0;i<4;i++) templates.set(`${kind}:${i}`, habitatGeometry(rand,kind,i))
  const reefGeometries = [...templates.values(), ...attachedTemplates.values()]
  // Spatially grouped instances retain culling while reducing draw submissions.
  for (const patch of habitat) {
    const key = `${patch.kind}:${patch.variant}:${Math.floor((patch.x+32)/64)}:${Math.floor((patch.z+32)/64)}`
    const batch = habitatBatches.get(key) ?? []
    batch.push(patch)
    habitatBatches.set(key, batch)
  }
  const plantTransform = new THREE.Object3D()
  function plantMatrix(patch: HabitatPatch, seconds: number, flowX: number, flowZ: number) {
    const strength = patch.kind==='kelp'?.045:patch.kind==='fan'?.018:.035
    plantTransform.position.set(patch.x,seabedHeight(patch.x,patch.z)-.035,patch.z)
    plantTransform.scale.set(patch.radius,patch.height,patch.radius)
    plantTransform.rotation.set(Math.cos(seconds*patch.speed*.8+patch.phase)*strength*.6+flowZ*.075,
      patch.angle, Math.sin(seconds*patch.speed+patch.phase)*strength-flowX*.075)
    plantTransform.updateMatrix()
    return plantTransform.matrix
  }
  for (const patches of habitatBatches.values()) {
    const first = patches[0]
    const geometry = templates.get(`${first.kind}:${first.variant}`)
    if (!geometry) continue
    const flexible = ['kelp','grass','leaf','fan'].includes(first.kind)
    const material = ['kelp','grass','leaf'].includes(first.kind) ? vegetationMaterial : reefMaterial
    const colony = new THREE.InstancedMesh(geometry,material,patches.length)
    if (flexible) colony.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    patches.forEach((patch,index)=>colony.setMatrixAt(index,plantMatrix(patch,0,0,0)))
    colony.instanceMatrix.needsUpdate = true
    colony.computeBoundingSphere()
    // Fixed conservative padding for the small current-driven plant rotations.
    if (flexible && colony.boundingSphere) colony.boundingSphere.radius += 1.5
    scene.add(colony)
    if (flexible) plants.push({mesh:colony,patches})
  }
  const occupied = habitat.map(p=>({x:p.x,z:p.z,radius:p.radius+(p.kind==='kelp'?.9:.35)}))
  function openGround(limit: number, gap = .8): [number, number] | null {
    for (let i=0;i<250;i++) {
      const x=(rand()-.5)*limit*2,z=(rand()-.5)*limit*2
      if(rocks.some(([rx,rz,r])=>Math.hypot(rx-x,rz-z)<r*1.45+gap))continue
      if(world.litter.some(([lx,lz])=>Math.hypot(lx-x,lz-z)<gap+1.5))continue
      if(occupied.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+gap))continue
      if(Math.hypot(x-DOCK.x,z-DOCK.z)<6.5+gap)continue
      occupied.push({x,z,radius:gap});return [x,z]
    }
    return null
  }

  const starfishMat = mat(0xd98562, .78)
  const starfishSubjects: THREE.Mesh[] = []
  function addStarfish(x: number, z: number, scale = 1) {
    const shape=new THREE.Shape()
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5, r=(i%2?.22:.62)*scale
      const px=Math.cos(a)*r,py=Math.sin(a)*r
      if(i===0)shape.moveTo(px,py);else shape.lineTo(px,py)
    }
    shape.closePath()
    const star=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.045*scale,bevelEnabled:true,bevelThickness:.045*scale,bevelSize:.045*scale,bevelSegments:2,steps:1}),starfishMat)
    star.rotation.x=-Math.PI/2;star.rotation.z=rand()*Math.PI*2
    star.position.set(x,seabedHeight(x,z)+.035,z);scene.add(star);starfishSubjects.push(star)
  }
  for(let i=0;i<(environment === 'ocean' ? 20 : 0);i++){const location=openGround(i<6?19:NAV_BOUND-7,.6);if(location)addStarfish(location[0],location[1],.6+rand()*.5)}

  const plastic = mat(0x99d9d9, .22, .08)
  const cap = mat(0x2c82a8)
  const label = mat(0x237eaa)
  const canMat = mat(0xc58a54, .32, .45)
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xd1d9b4, roughness: .85, side: THREE.DoubleSide })
  const tireMat = mat(0x2b3138, .92, .05)
  const crateMat = mat(0xc58d58, .7, .18)
  const netMat = new THREE.MeshStandardMaterial({ color: 0x93b8af, wireframe: true })

  const litterPositions = world.litter
  const debrisLabels = ['Plastic bottle', 'Can', 'Plastic bag', 'Tire fragment', 'Food container', 'Fishing net']

  const litterMeshes: THREE.Group[] = []
  for (let i = 0; i < litterPositions.length; i++) {
    const [x, z, type] = litterPositions[i]
    const g = new THREE.Group()
    g.position.set(x, seabedHeight(x, z) + .28, z)
    g.rotation.y = rand() * Math.PI * 2
    if (type === 0) {
      const b = new THREE.Group(); g.add(b); b.rotation.z = Math.PI / 2
      mesh(new THREE.CylinderGeometry(.25, .26, 1.05, 16), plastic, b)
      mesh(new THREE.CylinderGeometry(.12, .25, .23, 16), plastic, b, 0, .64)
      mesh(new THREE.CylinderGeometry(.125, .125, .16, 12), cap, b, 0, .83)
      mesh(new THREE.CylinderGeometry(.264, .264, .38, 16), label, b, 0, -.03)
    } else if (type === 1) {
      const b = new THREE.Group(); g.add(b); b.rotation.z = Math.PI / 2
      mesh(new THREE.CylinderGeometry(.27, .27, .82, 16), canMat, b)
      mesh(new THREE.CylinderGeometry(.28, .28, .05, 16), plastic, b, 0, .42)
      mesh(new THREE.CylinderGeometry(.28, .28, .05, 16), plastic, b, 0, -.42)
    } else if (type === 2) {
      const bag = new THREE.PlaneGeometry(.95, .75, 5, 5)
      const p = bag.attributes.position
      for (let k = 0; k < p.count; k++) p.setZ(k, (rand() - .5) * .19)
      bag.computeVertexNormals()
      const b = mesh(bag, bagMat, g)
      b.rotation.x = -Math.PI / 2 + .2
      const handle = mesh(new THREE.TorusGeometry(.17, .035, 5, 12), bagMat, g, 0, .05, -.42)
      handle.rotation.x = Math.PI / 2
    } else if (type === 3) {
      const tire = mesh(new THREE.TorusGeometry(.38, .12, 10, 18), tireMat, g)
      tire.rotation.x = Math.PI / 2
    } else if (type === 4) {
      mesh(new THREE.BoxGeometry(.62, .32, .5), crateMat, g)
      mesh(new THREE.BoxGeometry(.52, .06, .4), plastic, g, 0, .15, 0)
    } else {
      const net = mesh(new THREE.PlaneGeometry(1.2, .9, 5, 5), netMat, g)
      net.rotation.x = -Math.PI / 2 + .18
      net.rotation.z = .22
    }
    scene.add(g)
    litterMeshes.push(g)
  }

  const industrialDock = createIndustrialDock(scene, litterMeshes)
  const fish = new THREE.Group()
  scene.add(fish)
  const shell = mat(0xc6dce1, .32, .6)
  const dark = mat(0x19364a, .4, .4)
  const blue = mat(0x168ba8, .37, .3)
  const glow = new THREE.MeshStandardMaterial({ color: 0x53e7ed, emissive: 0x18c9e2, emissiveIntensity: 1.3 })
  const body = mesh(new THREE.SphereGeometry(1, 32, 20), shell, fish); body.scale.set(.75, .63, 1.65)
  const nose = mesh(new THREE.SphereGeometry(.49, 24, 16), dark, fish, 0, .02, 1.24); nose.scale.set(1, .9, .65)
  mesh(new THREE.SphereGeometry(.24, 20, 16), glow, fish, 0, .04, 1.57)
  for (const sign of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(.14, 16, 12), glow, fish, sign * .57, .12, .85); eye.scale.x = .6
    const fin = mesh(new THREE.SphereGeometry(1, 16, 10), blue, fish, sign * .79, -.1, -.2); fin.scale.set(.75, .07, .34); fin.rotation.y = sign * .45; fin.rotation.z = -sign * .2
    const stripe = mesh(new THREE.BoxGeometry(.06, .13, .65), glow, fish, sign * .73, .02, .04); stripe.rotation.y = sign * .04
  }
  const dorsal = mesh(new THREE.SphereGeometry(1, 16, 10), blue, fish, 0, .57, -.23); dorsal.scale.set(.10, .51, .52); dorsal.rotation.x = .33
  const tail = new THREE.Group(); tail.position.z = -1.27; fish.add(tail)
  mesh(new THREE.CylinderGeometry(.30, .16, .75, 16), dark, tail, 0, 0, -.35).rotation.x = Math.PI / 2
  mesh(new THREE.SphereGeometry(1, 16, 10), blue, tail, 0, 0, -.78).scale.set(.10, .78, .38)
  mesh(new THREE.TorusGeometry(.53, .055, 8, 28), dark, fish, 0, 0, .7).scale.y = .85
  const lamp = new THREE.PointLight(0x7ceaff, 5, 8, 2)
  lamp.position.set(0, 0, 1.8)
  fish.add(lamp)
  // Visible simulation indicator only: three lightweight translucent rings.
  const defenceField=new THREE.Group();fish.add(defenceField);defenceField.visible=false
  const fieldMat=new THREE.MeshBasicMaterial({color:0x58dfff,transparent:true,opacity:.42,depthWrite:false})
  const fieldGeometry=new THREE.TorusGeometry(2.8,.035,6,48)
  for(let i=0;i<3;i++){const ring=new THREE.Mesh(fieldGeometry,fieldMat);if(i===1)ring.rotation.x=Math.PI/2;if(i===2)ring.rotation.y=Math.PI/2;defenceField.add(ring)}

  // A deployable simulated grabber and a compact storage pod beneath the hull.
  const bay = mesh(new THREE.BoxGeometry(.76, .34, 1.05), dark, fish, 0, -.66, -.12)
  mesh(new THREE.BoxGeometry(.66, .055, .86), blue, bay, 0, -.19, 0)
  const collector = new Collector(STORAGE_CAPACITY)
  const arm = new THREE.Group(); scene.add(arm); arm.visible = false
  const shaft = mesh(new THREE.CylinderGeometry(.075, .11, 1, 12), shell, arm)
  const claw = new THREE.Group(); arm.add(claw)
  mesh(new THREE.BoxGeometry(.25,.18,.24), dark, claw)
  const jaws = [-1,1].map(sign => mesh(new THREE.BoxGeometry(.085,.38,.12), blue, claw, sign*.17,-.18,0))
  const pickupOrigin = new THREE.Vector3()
  const armBase = new THREE.Vector3(), armTip = new THREE.Vector3(), armDirection = new THREE.Vector3()
  const armUp = new THREE.Vector3(0,1,0)
  function resetCollection() {
    collector.reset(); arm.visible = false
    litterMeshes.forEach((g,i) => { const [x,z] = litterPositions[i]; g.position.set(x,seabedHeight(x,z)+.28,z);g.scale.setScalar(1);g.visible=true })
  }
  function animateCollection(dt: number) {
    const item = collector.active
    if (!item) return
    const g = litterMeshes[item.id]
    const finished = collector.advance(dt)
    const progress = finished ? 1 : collector.progress
    const ease = (v: number) => v*v*(3-2*v)
    fish.updateMatrixWorld(true)
    armBase.copy(fish.localToWorld(new THREE.Vector3(0,-.68,.7)))
    const storage = fish.localToWorld(new THREE.Vector3(0,-.68,-.12))
    if (progress < .45) armTip.copy(armBase).lerp(pickupOrigin,ease(progress/.45))
    else armTip.copy(pickupOrigin).lerp(storage,ease((progress-.45)/.55))
    armDirection.copy(armTip).sub(armBase)
    shaft.position.copy(armBase).lerp(armTip,.5)
    shaft.scale.y = Math.max(.01,armDirection.length())
    if (armDirection.lengthSq() > .00001) shaft.quaternion.setFromUnitVectors(armUp,armDirection.normalize())
    claw.position.copy(armTip)
    jaws.forEach((jaw,i)=>{jaw.position.x=(i===0?-1:1)*(progress<.45?.22:.10)})
    if(progress>=.45){g.position.copy(armTip);g.scale.setScalar(Math.max(.05,1-(progress-.45)/.55))}
    arm.visible = !finished
    if (finished) {g.visible=false;navigator.recordCollection(finished);reportClock=1;return finished}
  }

  const marineLife = createMarineLife(scene, rocks, Math.random, environment)
  const threat = new ThreatProtection()
  let returnReplan = false, nextReplan = 0
  let marineHolds = 0, marineHoldUntil = -1
  let marinePickupBlocked = false
  let marineTarget: THREE.Vector3 | undefined
  function markMarineHold() {
    if (currentSeconds >= marineHoldUntil) { marineHolds++; reportClock = 1 }
    marineHoldUntil = currentSeconds + .55
  }

  const particles = new Float32Array(900 * 3)
  for (let i = 0; i < 900; i++) {
    particles[3 * i] = (rand() - .5) * 200
    particles[3 * i + 1] = rand() * NAV_DEPTH
    particles[3 * i + 2] = (rand() - .5) * 200
  }
  const pgeo = new THREE.BufferGeometry()
  pgeo.setAttribute('position', new THREE.BufferAttribute(particles, 3))
  const plankton = new THREE.Points(pgeo, new THREE.PointsMaterial({ color: 0xb5e9e4, size: .05, transparent: true, opacity: .62, depthWrite: false }))
  scene.add(plankton)

  const hullRadius = 2.5
  const obstacles = rocks.map(([x, z, r]) => ({ center: new THREE.Vector3(x, r * .48, z), radius: r * 1.45 }))
  // The vertical waste riser is a physical obstruction at every swimming depth.
  const navBarriers = obstacles.map((o) => ({ x: o.center.x, z: o.center.z, radius: Math.sqrt(Math.max(0, (o.radius + hullRadius) ** 2 - (CRUISE_Y - o.center.y) ** 2)) + .12 }))
  const sensorRocks = obstacles.map((o) => ({ x: o.center.x, z: o.center.z, radius: o.radius }))
  navBarriers.push({x:RISER.x,z:RISER.z,radius:RISER.radius+hullRadius+.12})
  sensorRocks.push({x:RISER.x,z:RISER.z,radius:RISER.radius})
  for (const y of RISER_HEIGHTS) obstacles.push({center:new THREE.Vector3(RISER.x,y,RISER.z),radius:RISER.radius})
  const debris = litterPositions.map(([x, z, type], id) => ({ x, z, id, label: debrisLabels[type] }))
  const driftOrigins = debris.map(({x,z})=>({x,z}))
  const driftBarriers = [...sensorRocks.map(o=>({...o,radius:o.radius+3.1})),{x:DOCK.x,z:DOCK.z,radius:3.4}]
  let currentSeconds = 0
  function moveDebris(current: WaterCurrent, dt: number) {
    for (const item of debris) {
      if (collector.has(item.id) || collector.active?.id === item.id) continue
      const next = driftWaste(item,driftOrigins[item.id],litterPositions[item.id][2],current,dt,driftBarriers)
      if (next.x===item.x && next.z===item.z) continue
      item.x=next.x;item.z=next.z
      const g=litterMeshes[item.id]
      g.position.set(item.x,seabedHeight(item.x,item.z)+.28,item.z)
      bottleBounds[item.id]?.setFromObject(g)
    }
  }
  const navigator = new Navigator(navBarriers, sensorRocks, debris, { cruiseY: CRUISE_Y, minY: hullRadius, maxY: NAV_DEPTH-hullRadius, obstacles: obstacles.map(o=>({x:o.center.x,y:o.center.y,z:o.center.z,radius:o.radius+hullRadius+.08})) })
  function startPickup(item: (typeof debris)[number]) {
    if (threat.emergency || !power.operating || pendingReturn || collector.has(item.id) || collector.active || collector.full) return false
    const g = litterMeshes[item.id]
    if (Math.hypot(item.x-fish.position.x,item.z-fish.position.z)>3.25 || fish.position.distanceTo(g.position)>4.8 || !segmentSafe(fish.position,item,sensorRocks)) return false
    if (!marinePickupSafe(fish.position,g.position,marineLife.positions())) {
      marinePickupBlocked = true; marineTarget = g.position.clone(); markMarineHold(); collector.notify('Waiting for marine life to clear'); return false
    }
    if (!collector.begin(item)) return false
    pickupSource = read().mode === 'auto' ? (navigator.snapshot(fish.position, fish.rotation.y).targetSource === 'YOLO' ? 'YOLO' : 'Simulated sensor') : 'Manual'
    pickupOrigin.copy(g.position); reportClock=1; return true
  }
  function manualPickup() {
    // Search nearby in all directions, then reuse the existing reach and rock checks.
    const item = debris.filter(d=>!collector.has(d.id))
      .sort((a,b)=>fish.position.distanceToSquared(litterMeshes[a.id].position)-fish.position.distanceToSquared(litterMeshes[b.id].position))
      .find(d=>startPickup(d))
    if(!item && !marinePickupBlocked) collector.notify('No reachable waste nearby. Swim closer.')
    reportClock=1
  }

  const proposed = new THREE.Vector3()
  const previousPosition = new THREE.Vector3()
  const frameDelta = new THREE.Vector3()
  function clearance(position: THREE.Vector3) {
    return Math.min(...obstacles.map((o) => position.distanceTo(o.center) - o.radius - hullRadius))
  }

  fish.position.set(0, CRUISE_Y, 2.6)
  fish.rotation.y = Math.PI / 2

  let layoutVisible = true
  const resize = () => {
    const w = host.clientWidth
    const h = host.clientHeight
    // Hidden dashboard tabs have zero layout size. Keep the existing drawing
    // buffer so the virtual camera can still capture for active AI consumers.
    layoutVisible = w >= 2 && h >= 2
    if (!layoutVisible) return
    const ratio = renderBudget.pixelRatio(w,h,window.devicePixelRatio || 1,window.innerWidth < 760)
    // ResizeObserver can fire without a real size change. Avoid reallocating
    // the WebGL drawing buffer unnecessarily; retain the original sharp DPR.
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    if (renderer.domElement.style.width !== `${w}px` || renderer.domElement.style.height !== `${h}px`) renderer.setSize(w, h)
    if (camera.aspect !== w / h) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  let viewportVisible = true
  const visibilityObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => { viewportVisible = entry.isIntersecting }, { rootMargin: '60px 0px' })
  visibilityObserver?.observe(host)

  let frame = 0
  let last = performance.now()
  let elapsed = 0
  let reset = -1
  let view: ViewMode | undefined
  let stops = 0
  let blocked = false
  let reportClock = 1
  let waterSamples: WaterSample[] = []
  let waterClock = 1
  let waterElapsed = 0
  let missionSeconds = 0
  let missionDistance = 0
  const missionLog = new MissionLog()
  let pickupSource: PickupEvent['source'] = 'Manual'
  let wasRunning = false
  let previousPowerState: PowerSnapshot['state'] = 'Operating'
  let lastCollectRequest = 0
  let lastMode: OceanSettings['mode'] | undefined
  const target = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const cameraNose = new THREE.Vector3()
  const cameraAim = new THREE.Vector3()
  // Use the simulator's known geometry only for localization, never to manufacture AI detections.
  const bottleBounds = litterMeshes.map((g,i) => debris[i].label==='Plastic bottle' ? new THREE.Box3().setFromObject(g) : null)
  const corner = new THREE.Vector3()
  const cameraSpace = new THREE.Vector3()
  let lastEvidence: VisionEvidence | null = null
  function projectWaste(now: number): VisionFrame | null {
    const s = read()
    if (!power.operating || !s.visionNavigation || !s.running || s.mode!=='auto' || collector.active) return null
    onboardCamera.updateMatrixWorld(true)
    const objects: ProjectedWaste[] = []
    for (let id=0;id<bottleBounds.length;id++) {
      const box = bottleBounds[id]
      if (!box || collector.has(id) || !litterMeshes[id].visible) continue
      const item = debris[id]
      if (Math.hypot(item.x-fish.position.x,item.z-fish.position.z)>6+s.visibility*.09 || !segmentSafe(fish.position,item,sensorRocks)) continue
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,valid=true
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) {
        corner.set(x,y,z)
        cameraSpace.copy(corner).applyMatrix4(onboardCamera.matrixWorldInverse)
        if (cameraSpace.z>=-onboardCamera.near) {valid=false;continue}
        corner.project(onboardCamera)
        left=Math.min(left,(corner.x+1)/2);right=Math.max(right,(corner.x+1)/2)
        top=Math.min(top,(1-corner.y)/2);bottom=Math.max(bottom,(1-corner.y)/2)
      }
      if (!valid || right<=0 || bottom<=0 || left>=1 || top>=1) continue
      left=Math.max(0,left);top=Math.max(0,top);right=Math.min(1,right);bottom=Math.min(1,bottom)
      if (right-left<.005 || bottom-top<.005) continue
      objects.push({id,label:item.label,x:left,y:top,w:right-left,h:bottom-top})
    }
    return {capturedAt:now,reset:s.reset,epoch:s.visionEpoch,objects}
  }
  const annotationBox = new THREE.Box3()
  const annotationCenter = new THREE.Vector3()
  const annotationRay = new THREE.Vector3()
  const annotationDelta = new THREE.Vector3()
  const annotationPoint = new THREE.Vector3()
  function projectAnnotations(now: number): SceneAnnotationFrame {
    onboardCamera.updateMatrixWorld(true)
    const objects: SceneAnnotation[]=[]
    const eye=onboardCamera.position
    const range=6+read().visibility*.13
    function addBox(label:string,kind:SceneAnnotation['kind'],box:THREE.Box3) {
      if(box.isEmpty())return
      box.getCenter(annotationCenter)
      const distance=eye.distanceTo(annotationCenter)
      if(distance>range)return
      // Coarse rock occlusion test; the boxes are approximate simulation metadata.
      annotationRay.copy(annotationCenter).sub(eye)
      const length=annotationRay.lengthSq()
      if(length<.01)return
      if(obstacles.some(o=>{
        if(kind==='terrain' && box.containsPoint(o.center))return false
        annotationDelta.copy(o.center).sub(eye)
        const t=annotationDelta.dot(annotationRay)/length
        if(t<=.02||t>=.97)return false
        annotationPoint.copy(eye).addScaledVector(annotationRay,t)
        return annotationPoint.distanceToSquared(o.center)<(o.radius*.82)**2
      }))return
      const points:{x:number;y:number;z:number}[]=[]
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        corner.set(x,y,z)
        cameraSpace.copy(corner).applyMatrix4(onboardCamera.matrixWorldInverse)
        if(cameraSpace.z>=-onboardCamera.near)return
        corner.project(onboardCamera);points.push({x:corner.x,y:corner.y,z:corner.z})
      }
      const rect=annotationRect(points)
      if(rect)objects.push({...rect,label,kind,distance})
    }
    function addObject(object:THREE.Object3D,label:string,kind:SceneAnnotation['kind']) {
      if(!object.visible||eye.distanceTo(object.position)>range+5)return
      addBox(label,kind,annotationBox.setFromObject(object))
    }
    for(let id=0;id<litterMeshes.length;id++)if(!collector.has(id))addObject(litterMeshes[id],debris[id].label,'waste')
    for(const subject of marineLife.annotationSubjects)addObject(subject.object,subject.label,'animal')
    for(const star of starfishSubjects)addObject(star,'Starfish','animal')
    for(const patch of habitat){
      if(Math.hypot(patch.x-eye.x,patch.z-eye.z)>range)continue
      const y=seabedHeight(patch.x,patch.z), r=patch.radius
      annotationBox.min.set(patch.x-r,y,patch.z-r);annotationBox.max.set(patch.x+r,y+patch.height,patch.z+r)
      const label=patch.kind==='kelp'?'Kelp':patch.kind==='grass'?'Aquatic grass':patch.kind==='leaf'?'Aquatic plant':patch.kind==='sponge'?'Sponge':'Coral'
      addBox(label,patch.kind==='kelp'||patch.kind==='grass'||patch.kind==='leaf'?'plant':'animal',annotationBox)
    }
    return {capturedAt:now,objects:selectAnnotations(objects)}
  }
  const collectionAnchor = new THREE.Vector3()
  const localPickup = new THREE.Vector3()
  const viewport = new THREE.Vector4()
  const captureScissor = new THREE.Vector4()
  const bufferSize = new THREE.Vector2()
  const renderSize = new THREE.Vector2()
  let lastCapture = -Infinity
  let hasFrame = false
  let lastOnboardView: OnboardView | undefined

  function captureCamera(now: number, running: boolean, backgroundOnly: boolean) {
    const pickup = collector.active
    const onboardView: OnboardView = pickup ? 'collection' : 'forward'
    // Switch immediately when collection begins or ends, even between regular frames.
    if (onboardView === lastOnboardView && now - lastCapture < renderBudget.captureInterval(running, Boolean(pickup), backgroundOnly)) return
    lastCapture = now
    renderer.getSize(renderSize)
    renderer.getDrawingBufferSize(bufferSize)
    renderer.getViewport(viewport)
    const pixelRatio = renderer.getPixelRatio()
    const width = Math.max(1, Math.min(renderSize.x, Math.floor(renderSize.y * 16 / 9), feed.width / pixelRatio))
    const height = Math.max(1, Math.floor(width * 9 / 16))
    const pixelWidth = Math.min(bufferSize.x, Math.max(1, Math.floor(width * pixelRatio)))
    const pixelHeight = Math.min(bufferSize.y, Math.max(1, Math.floor(height * pixelRatio)))
    if (pixelWidth < 2 || pixelHeight < 2) return
    onboardCamera.aspect = pixelWidth / pixelHeight
    onboardCamera.fov = pickup ? 90 : 68
    onboardCamera.updateProjectionMatrix()
    fish.updateMatrixWorld(true)
    if (pickup) {
      // A virtual under-hull inspection camera looks across the grabber from
      // the opposite side of the target. It follows the actual debris mesh
      // as the arm lifts it, without moving the robot or the main camera.
      fish.worldToLocal(localPickup.copy(pickupOrigin))
      const side = localPickup.x > 0 ? -1 : 1
      onboardCamera.position.copy(fish.localToWorld(cameraNose.set(side * 1.55, -1.02, .35)))
      collectionAnchor.copy(fish.localToWorld(collectionAnchor.set(0, -.75, .35)))
      cameraAim.copy(litterMeshes[pickup.id].position).lerp(collectionAnchor, .30)
      onboardCamera.lookAt(cameraAim)
    } else {
      onboardCamera.position.copy(fish.localToWorld(cameraNose.set(0, .05, 1.92)))
      onboardCamera.lookAt(fish.localToWorld(cameraAim.set(0, -1.15, 5.4)))
    }
    renderer.getScissor(captureScissor)
    const wasScissor = renderer.getScissorTest()
    renderer.setViewport(0, 0, width, height)
    renderer.setScissor(0, 0, width, height)
    renderer.setScissorTest(true)
    const fieldWasVisible=defenceField.visible
    defenceField.visible=false // UI-only indicator must not contaminate AI camera frames.
    try {
      renderer.render(scene, onboardCamera)
      feedContext!.drawImage(renderer.domElement, 0, bufferSize.y - pixelHeight, pixelWidth, pixelHeight, 0, 0, feed.width, feed.height)
      lastOnboardView = onboardView
      onFrame?.(onboardView, onboardView==='forward' ? projectWaste(now) : null, projectAnnotations(now))
      if (!hasFrame) { hasFrame = true; onFirstFrame() }
    } finally {
      defenceField.visible=fieldWasVisible
      renderer.setViewport(viewport)
      renderer.setScissor(captureScissor)
      renderer.setScissorTest(wasScissor)
    }
  }

  let lastPlantUpdate = -Infinity
  function animate(now: number) {
    const frameMs = now - last
    const dt = Math.min(Math.max(0, frameMs / 1000), .05)
    last = now
    renderBudget.observe(frameMs, now)
    elapsed += dt
    reportClock += dt
    const s = read()

    if (s.reset !== reset) {
      reset = s.reset
      lastCapture = -Infinity
      lastOnboardView = undefined
      hasFrame = false
      fish.position.set(0, CRUISE_Y, 2.6)
      fish.rotation.y = Math.PI / 2
      stops = 0
      blocked = false
      view = undefined
      reportClock = 1
      navigator.reset()
      power.reset()
      dockMechanism.reset()
      industrialDock.reset()
      pendingReturn = null
      lastDockRequest = s.dockRequest ?? 0
      lastResumeRequest = s.resumeRequest ?? 0
      lastEvidence = null
      resetCollection()
      currentSeconds=0
      threat.reset(); returnReplan=false; nextReplan=0
      marineHolds=0; marineHoldUntil=-1; marinePickupBlocked=false; marineTarget=undefined
      debris.forEach((item,i)=>{Object.assign(item,driftOrigins[i]);bottleBounds[i]?.setFromObject(litterMeshes[i])})
      waterSamples = []
      waterClock = 1
      waterElapsed = 0
      missionSeconds = 0
      missionDistance = 0
      missionLog.reset()
      wasRunning = false
      previousPowerState = 'Operating'
      lastCollectRequest = s.collectRequest
      lastMode = undefined
    }
    if (s.running) currentSeconds+=dt
    const current=waterCurrent(currentSeconds,s.currentStrength??DEFAULT_CURRENT)
    const travelDt=dt*propulsionFactor(current,fish.rotation.y)
    if (s.running) moveDebris(current,dt)
    // Ambient life uses the render clock; only the robot mission obeys Start/Pause.
    marineLife.update(dt,elapsed,fish.position,collector.active ? pickupOrigin : currentSeconds<marineHoldUntil ? marineTarget : undefined,s.running&&threat.fieldActive&&(power.operating||power.returning))
    marinePickupBlocked=false
    const largeAnimals=marineLife.largeAnimals()
    const allMarine=marineLife.positions()
    threat.observe(fish.position,largeAnimals,dt,missionSeconds,s.running,power.atDock,power.operating||power.returning)
    if(s.running && (power.operating || power.returning) && threat.emergency && collector.active) {
      const cancelled=collector.cancel('Collection stopped - large marine threat')
      if(cancelled) {
        const mesh=litterMeshes[cancelled.id]
        mesh.position.copy(pickupOrigin);mesh.scale.setScalar(1);mesh.visible=true
        bottleBounds[cancelled.id]?.setFromObject(mesh);arm.visible=false
        navigator.interrupt();reportClock=1
      }
    }
    if (lastMode !== s.mode) { navigator.interrupt(); lastMode = s.mode; reportClock = 1 }

    navigator.setVisionAssisted(s.visionNavigation)
    const evidence = readEvidence?.()
    if (evidence && evidence!==lastEvidence) {
      lastEvidence=evidence
      if (s.visionNavigation && s.running && s.mode==='auto' && s.cameraEnabled && !collector.active && isFresh(evidence.frame,now,s.reset,s.visionEpoch)) {
        navigator.observeVision(evidence.matches.map(m=>m.id))
      }
    }

    if ((s.dockRequest ?? 0) !== lastDockRequest) {
      lastDockRequest = s.dockRequest ?? 0
      if (power.operating) pendingReturn = 'Manual request'
    }
    if ((s.resumeRequest ?? 0) !== lastResumeRequest) {
      lastResumeRequest = s.resumeRequest ?? 0
      if (s.running && collector.snapshot().collected.length < debris.length && threat.canResume && power.resume()) navigator.interrupt()
    }
    if (s.running && power.operating && !pendingReturn) {
      if (threat.needsReturn) { pendingReturn='Marine threat';threat.markReturn(missionSeconds) }
      else if (s.mode === 'auto' && collector.snapshot().collected.length === debris.length) pendingReturn = 'Mission complete'
      else if (power.low) pendingReturn = 'Low battery'
      else if (collector.full) pendingReturn = 'Storage full'
    }
    // Finish any in-progress pickup before taking control of the return route.
    if (s.running && pendingReturn && !collector.active && power.operating) {
      navigator.interrupt()
      const returnReason=pendingReturn
      const routed=power.request(returnReason,navigator.routeTo(fish.position,DOCK))
      returnReplan=!routed && returnReason==='Marine threat';nextReplan=currentSeconds
      pendingReturn=null
      reportClock=1
    }
    function navigationSnapshot(): NavigationSnapshot {
      const nav=navigator.snapshot(fish.position,fish.rotation.y)
      if(power.operating)return nav
      const p=power.snapshot(fish.position)
      return {...nav,status:p.state==='Operating'?nav.status:p.state,path:p.path,target:null,targetSource:null}
    }
    previousPosition.copy(fish.position)
    let speed = 0
    let nextBlocked = false
    let turning = false
    let stored: (typeof debris)[number] | undefined

    if (s.collectRequest !== lastCollectRequest) {
      lastCollectRequest = s.collectRequest
      if(s.running && !threat.emergency && power.operating && !pendingReturn && s.mode==='manual' && !collector.active) manualPickup()
    }
    const attachment = dockMechanism.update(s.running ? dt : 0, power.atDock, fish.rotation.y)
    if (power.atDock) fish.rotation.y = attachment.heading
    const serviceFrame = s.running && power.servicing
    if (serviceFrame) {
      if (attachment.locked) power.service(dt, collector.onboardCount, () => collector.unload(), s.mode === 'auto' && threat.canResume && collector.snapshot().collected.length < debris.length)
      if (power.operating) navigator.interrupt()
    } else if (attachment.latch > 0) {
      // Release the cradle before movement resumes.
    } else if (s.running && threat.emergency && (power.operating || power.returning || returnReplan)) {
      const next=chooseRetreat(fish.position,largeAnimals,allMarine,1.8*dt,p=>{
        if(p.y<hullRadius||p.y>NAV_DEPTH-hullRadius||Math.abs(p.x)>NAV_BOUND||Math.abs(p.z)>NAV_BOUND)return false
        proposed.set(p.x,p.y,p.z)
        return clearance(proposed)>=0
      })
      if(next) {
        proposed.set(next.x,next.y,next.z)
        const moved=fish.position.distanceTo(proposed)
        fish.position.copy(proposed);speed=dt>0?moved/dt:0;navigator.addDistance(moved)
        navigator.interrupt()
        if(power.returning){returnReplan=true;nextReplan=currentSeconds}
      } else markMarineHold()
      threat.retreat(missionSeconds,Boolean(next))
    } else if (collector.active) {
      if(s.running && power.operating) {
        if (!marinePickupSafe(fish.position,pickupOrigin,marineLife.positions())) {
          const cancelled=collector.cancel('Collection stopped for marine life')
          if(cancelled) {
            const mesh=litterMeshes[cancelled.id]
            mesh.position.copy(pickupOrigin);mesh.scale.setScalar(1);mesh.visible=true
            bottleBounds[cancelled.id]?.setFromObject(mesh);arm.visible=false
          }
          marineTarget=pickupOrigin.clone(); markMarineHold()
        } else stored = animateCollection(dt)
      }
    } else if (s.running && (power.returning || (returnReplan && power.snapshot(fish.position).state==='Dock route blocked'))) {
      if(returnReplan && currentSeconds>=nextReplan){
        returnReplan=!power.replan(navigator.routeTo(fish.position,DOCK));nextReplan=currentSeconds+2
      }
      if(power.snapshot(fish.position).reason==='Marine threat')threat.returning()
      proposed.copy(fish.position)
      const action=power.update(fish.position,fish.rotation.y,travelDt)
      turning=Math.abs(action.heading-fish.rotation.y)>.00001
      fish.rotation.y=action.heading
      proposed.x+=Math.sin(fish.rotation.y)*action.speed*travelDt
      proposed.z+=Math.cos(fish.rotation.y)*action.speed*travelDt
      proposed.y+=action.verticalSpeed*travelDt
      const moved=fish.position.distanceTo(proposed)
      if(moved>0) {
        if(!marineMovementSafe(fish.position,proposed,marineLife.positions())) markMarineHold()
        else if(clearance(proposed)>=-1e-7 && proposed.y>=hullRadius-1e-7 && proposed.y<=NAV_DEPTH-hullRadius+1e-7) {
          fish.position.copy(proposed);speed=moved/dt;navigator.addDistance(moved)
        } else {nextBlocked=true;power.blocked()}
      }
    } else if (s.running && power.operating && s.mode === 'auto') {
      proposed.copy(fish.position)
      const action = navigator.update(fish.position, fish.rotation.y, travelDt, s.visibility)
      turning = Math.abs(action.heading - fish.rotation.y) > .00001
      fish.rotation.y = action.heading
      if (action.pickup && !startPickup(action.pickup) && !marinePickupBlocked) {navigator.blocked();collector.notify("Pickup out of reach")}
      proposed.x += Math.sin(fish.rotation.y) * action.speed * travelDt
      proposed.z += Math.cos(fish.rotation.y) * action.speed * travelDt
      proposed.y += (action.verticalSpeed ?? 0) * travelDt
      const moved = fish.position.distanceTo(proposed)
      if (moved > 0) {
        const oldClearance = clearance(fish.position)
        const nextClearance = clearance(proposed)
        if (!marineMovementSafe(fish.position,proposed,marineLife.positions())) markMarineHold()
        else if (nextClearance >= 0 || nextClearance > oldClearance + 1e-6) {
          speed = dt > 0 ? moved / dt : 0
          fish.position.copy(proposed)
          navigator.addDistance(moved)
        } else {
          nextBlocked = true
          navigator.blocked()
        }
      }
    } else if (s.running && power.operating) {
      const { thrust, turn, vertical } = s.mode === 'cruise' ? {thrust:1.95,turn:.44,vertical:0} : movementAxes(s.drive,s.joystick)
      if(turn){fish.rotation.y += turn * dt;turning=true}
      if (thrust || vertical || current.speed > 0) {
        proposed.copy(fish.position)
        proposed.x+=(Math.sin(fish.rotation.y)*thrust*(1-.16*current.speed)+current.x*.45)*dt
        proposed.z+=(Math.cos(fish.rotation.y)*thrust*(1-.16*current.speed)+current.z*.45)*dt
        proposed.y=Math.max(hullRadius,Math.min(NAV_DEPTH-hullRadius,proposed.y+vertical*dt))
        const nextClearance = clearance(proposed)
        const oldClearance = clearance(fish.position)
        const inside = proposed.y >= hullRadius && proposed.y <= NAV_DEPTH - hullRadius && Math.abs(proposed.x) <= NAV_BOUND && Math.abs(proposed.z) <= NAV_BOUND
        if (!marineMovementSafe(fish.position,proposed,marineLife.positions())) markMarineHold()
        else if (inside && (nextClearance >= 0 || nextClearance > oldClearance + 1e-6)) {
          speed = dt > 0 ? fish.position.distanceTo(proposed) / dt : 0
          fish.position.copy(proposed)
        } else {
          nextBlocked = true
        }
      }
    }

    if (nextBlocked && !blocked) { stops++; reportClock = 1 }
    if (nextBlocked !== blocked) reportClock = 1
    blocked = nextBlocked

    tail.rotation.y = s.running && (speed > 0 || turning) ? Math.sin(elapsed * 8) * .42 : 0

    defenceField.visible=s.running&&threat.fieldActive
    if(defenceField.visible){defenceField.rotation.y=elapsed*.65;defenceField.scale.setScalar(1+.07*Math.sin(elapsed*4));fieldMat.opacity=.36+.12*Math.sin(elapsed*5)}

    const activeMission = s.running && (power.operating || power.returning || power.servicing || serviceFrame || returnReplan)
    if (activeMission) {
      if (!serviceFrame) power.consume(dt,previousPosition.distanceTo(fish.position),s.cameraEnabled,s.visionNavigation,Boolean(collector.active),turning,threat.fieldActive)
      missionSeconds += dt
      missionDistance += previousPosition.distanceTo(fish.position)
    }

    if (stored) missionLog.pickup({ id: stored.id, category: stored.label, seconds: Number(missionSeconds.toFixed(2)), x: stored.x, z: stored.z, depth: NAV_DEPTH - (seabedHeight(stored.x, stored.z) + .28), source: pickupSource })
    // Sample only while a mission is active; keep a final snapshot on pause.
    const powerNow=power.snapshot(fish.position)
    const dockCargo = powerNow.state === 'Unloading' ? collector.snapshot().collected.slice(-collector.onboardCount).map(item=>item.id) : []
    industrialDock.update(powerNow, dockCargo, attachment.latch, s.running ? dt : 0)
    const powerChanged=powerNow.state!==previousPowerState
    if ((activeMission || wasRunning || powerChanged) && (missionLog.due(missionSeconds) || stored || wasRunning !== activeMission || powerChanged)) {
      const nav = navigationSnapshot()
      const cargo = collector.snapshot()
      const count = cargo.collected.length
      const sample = sampleWater({ environment, x: fish.position.x, z: fish.position.z, depth: NAV_DEPTH - fish.position.y, visibility: s.visibility, seconds: missionSeconds })
      missionLog.record({ ...sample, seconds: Number(missionSeconds.toFixed(3)), distanceM: missionDistance, speedMps: speed, clearanceM: Math.max(0, clearance(fish.position)), visibilityPercent: s.visibility, headingDeg: ((fish.rotation.y * 180 / Math.PI) % 360 + 360) % 360, blocked, safetyStops: stops, routePlans: nav.plans, located: nav.discovered.length, collected: count, remaining: sceneCounts.waste - count, mode: s.mode, navigationMode: s.visionNavigation ? 'yolo-assisted' : 'sensor-guided', batteryPercent: powerNow.percent, powerState: powerNow.state, onboardCount: cargo.onboard, unloadedCount: cargo.unloaded, dockVisits: powerNow.dockVisits, threatLevel: threat.snapshot().level, robotHealth: threat.snapshot().health, threatEncounters: threat.snapshot().encounters, defenceActive: threat.fieldActive, lockdown: threat.snapshot().lockdown, defenceActivations: threat.snapshot().fieldActivations }, Boolean(stored) || !activeMission || !wasRunning || powerChanged)
      if (wasRunning !== activeMission || stored || powerChanged) reportClock = 1
    }
    wasRunning = activeMission
    previousPowerState = powerNow.state

    waterElapsed += dt
    waterClock += dt
    if (waterClock >= 1) {
      waterClock = 0
      waterSamples = appendWaterSample(waterSamples, sampleWater({ environment, x: fish.position.x, z: fish.position.z, depth: NAV_DEPTH - fish.position.y, visibility: s.visibility, seconds: waterElapsed }))
      reportClock = 1
    }

    if (reportClock >= (s.running ? .2 : .5)) {
      reportClock = 0
      report({
        depth: NAV_DEPTH - fish.position.y,
        speed,
        clearance: Math.max(0, clearance(fish.position)),
        blocked,
        stops,
        navigation: navigationSnapshot(),
        power: powerNow,
        current,
        threat: threat.snapshot(),
        marine: marineSnapshot(fish.position,marineLife.positions(),marineHolds,s.running && currentSeconds<marineHoldUntil),
        collection: collector.snapshot(),
        waterSamples,
        missionSeconds,
        missionDistance,
        missionLog: missionLog.snapshot(),
      })
    }

    // Ambient sway continues before Start, just like the marine fish animation.
    const ambientCurrent=waterCurrent(elapsed,s.currentStrength??DEFAULT_CURRENT)
    if (((viewportVisible && layoutVisible) || (s.cameraEnabled && s.cameraDemand !== false)) && now-lastPlantUpdate >= 32) {
      lastPlantUpdate=now
      for (const {mesh: plant,patches} of plants) {
        patches.forEach((patch,index)=>plant.setMatrixAt(index,plantMatrix(patch,elapsed,ambientCurrent.x,ambientCurrent.z)))
        plant.instanceMatrix.needsUpdate=true
      }
    }

    if (s.running && current.speed > 0) {
      for(let i=0;i<particles.length;i+=3){
        particles[i]+=current.x*dt;particles[i+2]+=current.z*dt
        if(particles[i]>100)particles[i]-=200;else if(particles[i]<-100)particles[i]+=200
        if(particles[i+2]>100)particles[i+2]-=200;else if(particles[i+2]<-100)particles[i+2]+=200
      }
      pgeo.attributes.position.needsUpdate=true
    }
    plankton.position.y = Math.sin(currentSeconds * .19) * .4
    surface.position.y = NAV_DEPTH + Math.sin(elapsed * .5) * .05
    reefLight.update(elapsed,s.visibility)

    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = .011 + (100 - s.visibility) * .00115

    if (view !== s.view) {
      view = s.view
      controls.enabled = view !== 'follow'
      if (view === 'orbit') {
        camera.position.copy(fish.position).add(offset.set(15,8.2,20))
        controls.target.copy(fish.position)
      } else if (view === 'top') {
        camera.position.copy(fish.position).add(offset.set(0,52,.01))
        controls.target.copy(fish.position)
      }
    } else if (view !== 'follow') {
      frameDelta.copy(fish.position).sub(previousPosition)
      camera.position.add(frameDelta);controls.target.add(frameDelta)
    }
    if (view === 'follow') {
      if (power.atDock || attachment.latch > 0) {
        // Follow view smoothly opens up to show the complete service station.
        offset.set(DOCK.x+17, RISER_OUTLET_Y*.64, DOCK.z+19)
        ahead.set(DOCK.x-1.5, RISER_OUTLET_Y*.50, DOCK.z)
      } else {
        offset.set(0, 3.4, -7.8).applyQuaternion(fish.quaternion).add(fish.position)
        ahead.set(0, 0, 3.6).applyQuaternion(fish.quaternion).add(fish.position)
      }
      camera.position.lerp(offset, .075)
      target.copy(controls.target).lerp(ahead, .1)
      controls.target.copy(target)
    }

    controls.update()
    const mainVisible = viewportVisible && layoutVisible
    if (s.cameraEnabled && s.cameraDemand !== false) captureCamera(now, s.running, Boolean(s.cameraBackgroundOnly))
    if (mainVisible) renderer.render(scene, camera)
    frame = requestAnimationFrame(animate)
  }

  frame = requestAnimationFrame(animate)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    visibilityObserver?.disconnect()
    controls.dispose()
    const materials = new Set<THREE.Material>()
    const geometries = new Set<THREE.BufferGeometry>()
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        geometries.add(o.geometry)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
      }
    })
    reefGeometries.forEach(g => geometries.add(g))
    geometries.forEach((g) => g.dispose())
    sandTextures.map.dispose()
    sandTextures.bumpMap.dispose()
    reefLight.dispose()
    scene.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose() })
    materials.forEach((m) => m.dispose())
    renderer.dispose()
    // Each environment owns its renderer; release the old GPU context on switch.
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }
}
