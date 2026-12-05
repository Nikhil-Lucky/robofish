import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Navigator } from './navigation'
import type { NavigationSnapshot } from './navigation'

export type ViewMode = 'orbit' | 'follow' | 'top'
export type Drive = 'idle' | 'forward' | 'reverse' | 'left' | 'right' | 'rise' | 'dive'
export type Telemetry = { depth: number; speed: number; clearance: number | null; blocked: boolean; stops: number; navigation?: NavigationSnapshot }
export type OceanSettings = { running: boolean; visibility: number; view: ViewMode; reset: number; mode: 'manual' | 'cruise' | 'auto'; drive: Drive; cameraEnabled: boolean }
export const sceneCounts = { waste: 16, obstacles: 14 }

const NAV_DEPTH = 12
const CRUISE_Y = 2.8

type AmbientFish = {
  group: THREE.Group
  speed: number
  phase: number
  baseX: number
  baseZ: number
  pathRadius: number
  driftRadius: number
  verticalAmp: number
  headingBias: number
  schoolOffset: number
}

export function createOcean(
  host: HTMLDivElement,
  read: () => OceanSettings,
  report: (value: Telemetry) => void,
  feed: HTMLCanvasElement,
  onFirstFrame: () => void,
  onFrame?: () => void,
) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0b495d)
  scene.fog = new THREE.FogExp2(0x0b495d, 0.026)

  const camera = new THREE.PerspectiveCamera(53, 1, 0.1, 260)
  const onboardCamera = new THREE.PerspectiveCamera(68, 16 / 9, 0.08, 90)
  const feedContext = feed.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!feedContext) throw new Error('Camera canvas unavailable')

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 760 ? 1.25 : 1.7))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.32
  host.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.minDistance = 8
  controls.maxDistance = 78
  controls.maxPolarAngle = Math.PI * 0.49
  controls.target.set(0, 1.5, 0)
  camera.position.set(18, 11, 24)
  controls.update()

  scene.add(new THREE.HemisphereLight(0xa5eaff, 0x415c4a, 2.4))
  const sun = new THREE.DirectionalLight(0xb7edff, 2.7)
  sun.position.set(-16, 32, 14)
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0x2b9db7, 1.2)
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

  const floorMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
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
        const h = Math.sin(x * .08 + Math.cos(z * .06)) * .18 + Math.cos(z * .12 + x * .07) * .11
        pos.setY(i, h - 0.24)
        c.setHSL(.12 + rand() * .02, .23, .35 + rand() * .1)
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
    new THREE.MeshBasicMaterial({ color: 0x65c5d1, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false }),
  )
  surface.rotation.x = -Math.PI / 2
  surface.position.y = NAV_DEPTH
  scene.add(surface)

  const rockMat = mat(0x637e79)
  const decorativeRockMat = mat(0x6f8882)
  const rocks: [number, number, number][] = [
    [-10, -10, 1.5], [10, -10, 1.6], [-12, 5, 1.8], [14, 9, 1.5], [-18, -1, 1.35], [18, -3, 1.3],
    [0, -16, 1.6], [-6, 15, 1.25], [8, 18, 1.35], [-24, -14, 1.7], [26, -14, 1.65], [-25, 18, 1.8], [24, 22, 1.55], [2, 28, 1.5],
  ]
  for (const [x, z, r] of rocks) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat)
    rock.position.set(x, r * .48, z)
    rock.scale.set(1.3, .76, 1.06)
    rock.rotation.y = rand() * Math.PI * 2
    scene.add(rock)
  }
  const extraRocks = [
    [-40, -22, 3.2], [-34, 18, 2.8], [36, -26, 3.6], [42, 20, 3.4], [12, 44, 3.1], [-18, 40, 2.7],
    [54, -2, 2.9], [-52, 4, 3.3], [0, -42, 3.5], [28, 34, 2.9],
  ]
  for (const [x, z, r] of extraRocks) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), decorativeRockMat)
    rock.position.set(x, r * .44, z)
    rock.scale.set(1.55, .85, 1.2)
    rock.rotation.set(rand() * .35, rand() * Math.PI * 2, rand() * .2)
    scene.add(rock)
  }

  const plants: THREE.Group[] = []
  const plantMats = [mat(0x247c70), mat(0x378b77), mat(0x568c67)]
  for (let i = 0; i < 160; i++) {
    const a = rand() * Math.PI * 2
    const r = 8 + rand() * 88
    const group = new THREE.Group()
    group.position.set(Math.cos(a) * r, -.13, Math.sin(a) * r)
    for (let j = 0; j < 4; j++) {
      const h = .8 + rand() * 2.5
      const lean = (rand() - .5) * 1.05
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(j * .15, 0, 0),
        new THREE.Vector3(j * .12 + lean * .2, h * .55, .15),
        new THREE.Vector3(j * .15 + lean, h, .25),
      )
      const blade = new THREE.Mesh(new THREE.TubeGeometry(curve, 9, .055 + rand() * .05, 5, false), plantMats[j % 3])
      group.add(blade)
    }
    group.rotation.y = rand() * Math.PI * 2
    scene.add(group)
    plants.push(group)
  }

  const coralPalette = [mat(0xe4957b, .72), mat(0xc7697a, .68), mat(0xe2b788, .74), mat(0x8a6dd1, .68)]
  const corals: THREE.Group[] = []
  function addCoralCluster(x: number, z: number, scale = 1) {
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    for (let i = 0; i < 5; i++) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.08 * scale, .14 * scale, (.9 + rand() * .8) * scale, 8), coralPalette[i % coralPalette.length])
      trunk.position.set((rand() - .5) * .8 * scale, .35 * scale + rand() * .35 * scale, (rand() - .5) * .8 * scale)
      trunk.rotation.z = (rand() - .5) * .5
      group.add(trunk)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.12 * scale, 10, 8), coralPalette[(i + 1) % coralPalette.length])
      tip.position.copy(trunk.position).add(new THREE.Vector3(0, trunk.scale.y * .5 + .28 * scale, 0))
      group.add(tip)
    }
    scene.add(group)
    corals.push(group)
  }
  ;[[-14, -8, 1.1], [15, 10, 1.2], [30, -18, 1], [-34, 16, 1.15], [8, 32, 1.05], [-28, -28, 1.2]].forEach(([x, z, s]) => addCoralCluster(x, z, s))

  const starfishMat = mat(0xd98562, .78)
  const starfishes: THREE.Group[] = []
  function addStarfish(x: number, z: number, scale = 1) {
    const group = new THREE.Group()
    group.position.set(x, .03, z)
    const center = new THREE.Mesh(new THREE.CylinderGeometry(.12 * scale, .15 * scale, .06 * scale, 8), starfishMat)
    center.rotation.x = Math.PI / 2
    group.add(center)
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Mesh(new THREE.ConeGeometry(.08 * scale, .42 * scale, 6), starfishMat)
      arm.rotation.z = Math.PI / 2
      arm.rotation.y = i * Math.PI * 2 / 5
      arm.position.set(Math.cos(arm.rotation.y) * .22 * scale, 0, Math.sin(arm.rotation.y) * .22 * scale)
      group.add(arm)
    }
    group.rotation.y = rand() * Math.PI * 2
    scene.add(group)
    starfishes.push(group)
  }
  ;[[-8, 3, 1], [21, -6, 1.1], [-22, 11, .95], [32, 14, 1], [-30, -12, 1.15], [4, 26, 1]].forEach(([x, z, s]) => addStarfish(x, z, s))

  const plastic = mat(0x99d9d9, .22, .08)
  const cap = mat(0x2c82a8)
  const label = mat(0x237eaa)
  const canMat = mat(0xc58a54, .32, .45)
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xd1d9b4, roughness: .85, side: THREE.DoubleSide })
  const tireMat = mat(0x2b3138, .92, .05)
  const crateMat = mat(0xc58d58, .7, .18)
  const netMat = new THREE.MeshStandardMaterial({ color: 0x93b8af, wireframe: true })

  const litterPositions: [number, number, number][] = [
    [-5, -4, 0], [3, -5, 1], [7, 2, 2], [-4, 7, 3], [-9, 0, 4], [2, 12, 5], [11, -7, 0], [-2, -12, 1],
    [-19, -8, 2], [20, -10, 3], [-16, 13, 4], [18, 15, 5], [-28, 6, 0], [28, 5, 1], [0, 24, 2], [6, -22, 3],
  ]
  const debrisLabels = ['Plastic bottle', 'Can', 'Plastic bag', 'Tire fragment', 'Food container', 'Fishing net']

  for (let i = 0; i < litterPositions.length; i++) {
    const [x, z, type] = litterPositions[i]
    const g = new THREE.Group()
    g.position.set(x, .28, z)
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
  }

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

  const ambientFish: AmbientFish[] = []
  const fishPalettes = [
    { body: 0xf3c07f, top: 0xe59f3e, fin: 0xd07b52, stripe: 0xf7edc7 },
    { body: 0xa6cddd, top: 0x5f8ea6, fin: 0x4b6f85, stripe: 0xdceef4 },
    { body: 0xc9b0d6, top: 0x866d9e, fin: 0x6a587b, stripe: 0xf2e2fb },
    { body: 0xcee3a1, top: 0x8eae63, fin: 0x6f8e49, stripe: 0xf0f7da },
  ]

  function createAmbientFish(species: number, scale = 1): THREE.Group {
    const palette = fishPalettes[species % fishPalettes.length]
    const group = new THREE.Group()
    const bodyMat = mat(palette.body, .45, .08)
    const topMat = mat(palette.top, .52, .06)
    const finMat = mat(palette.fin, .5, .04)
    const stripeMat = mat(palette.stripe, .35, .02)

    const body = mesh(new THREE.SphereGeometry(.52, 20, 14), bodyMat, group)
    body.scale.set(1.35 * scale, .72 * scale, .68 * scale)
    const head = mesh(new THREE.SphereGeometry(.32, 16, 12), stripeMat, group, .54 * scale, .02 * scale, 0)
    head.scale.set(1.1, .88, .82)
    const snout = mesh(new THREE.SphereGeometry(.12, 10, 8), mat(0x243744, .4, .18), group, .8 * scale, .01 * scale, 0)
    snout.scale.set(1.1, .8, .85)
    const tailJoint = mesh(new THREE.CylinderGeometry(.11 * scale, .18 * scale, .34 * scale, 12), topMat, group, -.62 * scale, 0, 0)
    tailJoint.rotation.z = Math.PI / 2
    const tailFin = new THREE.Mesh(new THREE.PlaneGeometry(.48 * scale, .42 * scale), finMat)
    tailFin.position.set(-.92 * scale, 0, 0)
    tailFin.rotation.y = Math.PI / 2
    group.add(tailFin)
    const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(.08 * scale, .28 * scale, 8), finMat)
    dorsalFin.position.set(-.03 * scale, .28 * scale, 0)
    dorsalFin.rotation.z = Math.PI
    group.add(dorsalFin)
    for (const sign of [-1, 1]) {
      const pectoral = new THREE.Mesh(new THREE.PlaneGeometry(.24 * scale, .16 * scale), finMat)
      pectoral.position.set(.02 * scale, -.05 * scale, sign * .24 * scale)
      pectoral.rotation.y = sign > 0 ? -.55 : .55
      pectoral.rotation.x = .25
      group.add(pectoral)
      const eye = mesh(new THREE.SphereGeometry(.04 * scale, 8, 8), mat(0x0d1720, .2), group)
      eye.position.set(.66 * scale, .08 * scale, sign * .14 * scale)
    }
    const stripe = mesh(new THREE.BoxGeometry(.9 * scale, .08 * scale, .06 * scale), stripeMat, group, .02 * scale, .03 * scale, 0)
    stripe.rotation.z = .08
    return group
  }

  for (let i = 0; i < 10; i++) {
    const school = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3
    const g = createAmbientFish(school, .9 + rand() * .3)
    scene.add(g)
    ambientFish.push({
      group: g,
      speed: .14 + rand() * .12,
      phase: rand() * Math.PI * 2,
      baseX: (rand() - .5) * 76,
      baseZ: (rand() - .5) * 76,
      pathRadius: 12 + rand() * 22,
      driftRadius: 2 + rand() * 4.5,
      verticalAmp: .2 + rand() * .45,
      headingBias: rand() * Math.PI * 2,
      schoolOffset: i < 4 ? i * .55 : i < 7 ? (i - 4) * .45 : i * .2,
    })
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
  const obstacles = rocks.map(([x, z, r]) => ({ center: new THREE.Vector3(x, r * .48, z), radius: r * 1.3 }))
  const navBarriers = obstacles.map((o) => ({ x: o.center.x, z: o.center.z, radius: Math.sqrt(Math.max(0, (o.radius + hullRadius) ** 2 - (CRUISE_Y - o.center.y) ** 2)) + .12 }))
  const navigator = new Navigator(navBarriers, obstacles.map((o) => ({ x: o.center.x, z: o.center.z, radius: o.radius })), litterPositions.map(([x, z, type], id) => ({ x, z, id, label: debrisLabels[type] })))

  const proposed = new THREE.Vector3()
  function clearance(position: THREE.Vector3) {
    return Math.min(...obstacles.map((o) => position.distanceTo(o.center) - o.radius - hullRadius))
  }

  fish.position.set(0, CRUISE_Y, 2.6)
  fish.rotation.y = Math.PI / 2

  const resize = () => {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  let frame = 0
  let last = performance.now()
  let elapsed = 0
  let reset = -1
  let view: ViewMode | undefined
  let stops = 0
  let blocked = false
  let reportClock = 1
  let lastMode: OceanSettings['mode'] | undefined
  const target = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const cameraNose = new THREE.Vector3()
  const cameraAim = new THREE.Vector3()
  const viewport = new THREE.Vector4()
  const bufferSize = new THREE.Vector2()
  const renderSize = new THREE.Vector2()
  let lastCapture = -Infinity
  let hasFrame = false

  function captureCamera(now: number) {
    if (now - lastCapture < 125) return
    lastCapture = now
    renderer.getSize(renderSize)
    renderer.getDrawingBufferSize(bufferSize)
    renderer.getViewport(viewport)
    const width = Math.max(1, Math.min(renderSize.x, Math.floor(renderSize.y * 16 / 9), 640))
    const height = Math.max(1, Math.floor(width * 9 / 16))
    const pixelRatio = renderer.getPixelRatio()
    const pixelWidth = Math.min(bufferSize.x, Math.max(1, Math.floor(width * pixelRatio)))
    const pixelHeight = Math.min(bufferSize.y, Math.max(1, Math.floor(height * pixelRatio)))
    if (pixelWidth < 2 || pixelHeight < 2) return
    onboardCamera.aspect = pixelWidth / pixelHeight
    onboardCamera.updateProjectionMatrix()
    fish.updateMatrixWorld(true)
    onboardCamera.position.copy(fish.localToWorld(cameraNose.set(0, .05, 1.92)))
    onboardCamera.lookAt(fish.localToWorld(cameraAim.set(0, -1.15, 5.4)))
    renderer.setViewport(0, 0, width, height)
    try {
      renderer.render(scene, onboardCamera)
      feedContext!.drawImage(renderer.domElement, 0, bufferSize.y - pixelHeight, pixelWidth, pixelHeight, 0, 0, feed.width, feed.height)
      onFrame?.()
      if (!hasFrame) { hasFrame = true; onFirstFrame() }
    } finally {
      renderer.setViewport(viewport)
    }
  }

  function animate(now: number) {
    const dt = Math.min(Math.max(0, (now - last) / 1000), .05)
    last = now
    elapsed += dt
    reportClock += dt
    const s = read()

    if (s.reset !== reset) {
      reset = s.reset
      fish.position.set(0, CRUISE_Y, 2.6)
      fish.rotation.y = Math.PI / 2
      stops = 0
      blocked = false
      view = undefined
      reportClock = 1
      navigator.reset()
      lastMode = undefined
    }
    if (lastMode !== s.mode) { navigator.interrupt(); lastMode = s.mode; reportClock = 1 }

    let speed = 0
    let nextBlocked = false
    let turning = false

    if (s.running && s.mode === 'auto') {
      proposed.copy(fish.position)
      if (Math.abs(fish.position.y - CRUISE_Y) > .001) {
        proposed.y += Math.sign(CRUISE_Y - fish.position.y) * Math.min(Math.abs(CRUISE_Y - fish.position.y), dt * 1.3)
      } else {
        const action = navigator.update(fish.position, fish.rotation.y, dt, s.visibility)
        turning = Math.abs(action.heading - fish.rotation.y) > .00001
        fish.rotation.y = action.heading
        proposed.x += Math.sin(fish.rotation.y) * action.speed * dt
        proposed.z += Math.cos(fish.rotation.y) * action.speed * dt
      }
      const moved = fish.position.distanceTo(proposed)
      if (moved > 0) {
        const oldClearance = clearance(fish.position)
        const nextClearance = clearance(proposed)
        if (nextClearance >= 0 || nextClearance > oldClearance + 1e-6) {
          speed = dt > 0 ? moved / dt : 0
          fish.position.copy(proposed)
          navigator.addDistance(moved)
        } else {
          nextBlocked = true
          navigator.blocked()
        }
      }
    } else if (s.running) {
      const command = s.mode === 'cruise' ? 'forward' : s.drive
      if (s.mode === 'cruise') { fish.rotation.y += dt * .44; turning = true }
      if (command === 'left' || command === 'right') { fish.rotation.y += (command === 'left' ? 1 : -1) * dt * 1.55; turning = true }
      const thrust = command === 'forward' ? (s.mode === 'cruise' ? 1.95 : 2.25) : command === 'reverse' ? -1.45 : 0
      const vertical = command === 'rise' ? 1.3 : command === 'dive' ? -1.3 : 0
      if (thrust || vertical) {
        proposed.copy(fish.position)
        proposed.x += Math.sin(fish.rotation.y) * thrust * dt
        proposed.z += Math.cos(fish.rotation.y) * thrust * dt
        proposed.y += vertical * dt
        const nextClearance = clearance(proposed)
        const oldClearance = clearance(fish.position)
        const inside = proposed.y >= hullRadius && proposed.y <= NAV_DEPTH - hullRadius && Math.abs(proposed.x) <= 90 && Math.abs(proposed.z) <= 90
        if (inside && (nextClearance >= 0 || nextClearance > oldClearance + 1e-6)) {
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

    if (reportClock >= .12) {
      reportClock = 0
      report({
        depth: NAV_DEPTH - fish.position.y,
        speed,
        clearance: Math.max(0, clearance(fish.position)),
        blocked,
        stops,
        navigation: navigator.snapshot(fish.position, fish.rotation.y),
      })
    }

    for (let i = 0; i < plants.length; i++) plants[i].rotation.z = Math.sin(elapsed * 1.1 + i) * .07
    for (let i = 0; i < corals.length; i++) corals[i].rotation.y += Math.sin(elapsed * .7 + i) * .0008
    for (let i = 0; i < starfishes.length; i++) starfishes[i].rotation.z = Math.sin(elapsed * .5 + i) * .04

    for (let i = 0; i < ambientFish.length; i++) {
      const info = ambientFish[i]
      const t = elapsed * info.speed + info.phase
      const nextT = t + .02
      const x = info.baseX + Math.sin(t + info.headingBias) * info.pathRadius + Math.sin(t * .47 + info.schoolOffset) * info.driftRadius
      const z = info.baseZ + Math.cos(t * .84 + info.headingBias) * (info.pathRadius * .72) + Math.sin(t * .22 + info.schoolOffset) * info.driftRadius * .6
      const y = 2 + info.verticalAmp + Math.sin(t * .9 + info.schoolOffset) * info.verticalAmp
      const nx = info.baseX + Math.sin(nextT + info.headingBias) * info.pathRadius + Math.sin(nextT * .47 + info.schoolOffset) * info.driftRadius
      const nz = info.baseZ + Math.cos(nextT * .84 + info.headingBias) * (info.pathRadius * .72) + Math.sin(nextT * .22 + info.schoolOffset) * info.driftRadius * .6
      info.group.position.set(x, y, z)
      info.group.rotation.y = Math.atan2(nx - x, nz - z)
      info.group.rotation.z = Math.sin(t * 2.5) * .08
      const tailPlane = info.group.children.find((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.PlaneGeometry)
      if (tailPlane) tailPlane.rotation.z = Math.sin(t * 7) * .24
    }

    plankton.position.y = Math.sin(elapsed * .19) * .4
    surface.position.y = NAV_DEPTH + Math.sin(elapsed * .5) * .05

    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = .011 + (100 - s.visibility) * .00115

    if (view !== s.view) {
      view = s.view
      controls.enabled = view !== 'follow'
      if (view === 'orbit') {
        camera.position.set(18, 11, 24)
        controls.target.copy(fish.position)
      } else if (view === 'top') {
        camera.position.set(0, 52, .01)
        controls.target.copy(fish.position)
      }
    }
    if (view === 'follow') {
      offset.set(0, 3.4, -7.8).applyQuaternion(fish.quaternion).add(fish.position)
      ahead.set(0, 0, 3.6).applyQuaternion(fish.quaternion).add(fish.position)
      camera.position.lerp(offset, .075)
      target.copy(controls.target).lerp(ahead, .1)
      controls.target.copy(target)
    }

    controls.update()
    if (s.cameraEnabled) captureCamera(now)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(animate)
  }

  frame = requestAnimationFrame(animate)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    controls.dispose()
    const materials = new Set<THREE.Material>()
    const geometries = new Set<THREE.BufferGeometry>()
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        geometries.add(o.geometry)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
      }
    })
    geometries.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    renderer.dispose()
    renderer.domElement.remove()
  }
}
