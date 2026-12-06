import { NAV_BOUND } from './navigation'
import { environments, type EnvironmentId } from './environments'

export type Rock = [x: number, z: number, radius: number]
export type Litter = [x: number, z: number, kind: number]

export function generateWorld(environment: EnvironmentId = 'ocean') {
  let seed = 29381
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
  const rocks: Rock[] = []
  const litter: Litter[] = []
  const sample = (limit: number): [number, number] => [(random() * 2 - 1) * limit, (random() * 2 - 1) * limit]
  const limit = NAV_BOUND - 8
  // A small visible starting area, followed by dispersed irregular placements across the world.
  for (let i = 0; i < 36; i++) {
    const r = i % 4 === 0 ? 2.6 + random() * 1.4 : .9 + random() * 1.5
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x, z] = sample(i < 9 ? 21 : limit)
      if (Math.hypot(x, z - 2.6) < r * 1.45 + 4) continue
      if (rocks.some(([rx, rz, rr]) => Math.hypot(x-rx,z-rz) < (r+rr)*1.45+1.8)) continue
      rocks.push([x,z,r]); break
    }
  }
  const litterSeed = environments[environment].litterSeed
  if (litterSeed !== null) seed = litterSeed
  for (let i = 0; i < 48; i++) {
    for (let attempt = 0; attempt < 2000; attempt++) {
      const [x,z] = sample(i < 10 ? 17 : limit)
      if (Math.hypot(x,z-2.6) < 3.8) continue
      if (environment !== 'ocean' && Math.hypot(x+3.8,z-2.6)<6) continue
      if (rocks.some(([rx,rz,r]) => Math.hypot(x-rx,z-rz) < r*1.45+4.1)) continue
      if (litter.some(([lx,lz]) => Math.hypot(x-lx,z-lz)<2.4)) continue
      litter.push([x,z,i%6]); break
    }
  }
  return { rocks, litter }
}
