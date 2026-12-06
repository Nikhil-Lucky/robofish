import * as THREE from 'three'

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
        const color = base.clone().multiplyScalar(.69 + .28 * t + random() * .11)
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
