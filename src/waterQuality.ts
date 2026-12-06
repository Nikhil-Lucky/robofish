// Synthetic sensor model for the virtual marine environment. Not a calibrated
// physical model: solid debris removal does not directly change water chemistry.
import { environments, type EnvironmentId } from './environments'

export type WaterInput = {
  environment?: EnvironmentId
  x: number
  z: number
  depth: number
  visibility: number
  seconds: number
}
export type WaterSample = {
  seconds: number
  x: number
  z: number
  depth: number
  ph: number
  turbidity: number
  temperature: number
  oxygen: number
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const round = (n: number, digits = 2) => Number(n.toFixed(digits))
export const SAMPLE_LIMIT = 120

export function sampleWater(input: WaterInput): WaterSample {
  const profile = environments[input.environment ?? 'ocean']
  const depth = clamp(input.depth, 0, 12)
  const clarity = clamp(input.visibility, 10, 100) / 100
  const spatial = Math.sin(input.x * .045) * Math.cos(input.z * .035)
  const drift = Math.sin(input.seconds * .07 + input.x * .03)
  return {
    seconds: round(input.seconds, 1),
    x: round(input.x, 1),
    z: round(input.z, 1),
    depth: round(depth, 1),
    ph: round(clamp(profile.ph + .15 * spatial + .025 * drift, profile.ph-.35, profile.ph+.35)),
    turbidity: round(clamp(profile.turbidity + (1 - clarity) * 48 + depth * .12 + spatial * 1.5, .1, 60), 1),
    temperature: round(profile.temperature - depth * .24 + .35 * spatial + .06 * drift, 1),
    oxygen: round(clamp(profile.oxygen - depth * .12 + .38 * spatial + .08 * drift, 4, 9)),
  }
}
export function appendWaterSample(history: readonly WaterSample[], sample: WaterSample): WaterSample[] {
  return [...history.slice(-(SAMPLE_LIMIT - 1)), sample]
}
export function waterCsv(history: readonly WaterSample[]): string {
  return ['time_s,x_m,z_m,depth_m,ph,turbidity_ntu,temperature_c,oxygen_mg_l,source', ...history.map(s => [s.seconds,s.x,s.z,s.depth,s.ph,s.turbidity,s.temperature,s.oxygen,'simulation'].join(','))].join('\r\n') + '\r\n'
}
