import type { MissionSample, PickupEvent } from './missionLog'

export type StatisticKey = 'collected' | 'unloadedCount' | 'batteryPercent' | 'robotHealth' | 'threatEncounters' | 'defenceActivations' | 'ph' | 'turbidity' | 'temperature' | 'oxygen'
export type StatPoint = { seconds: number; value: number | null }
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const read = (sample: MissionSample, key: StatisticKey): number | null => {
  const value = sample[key]
  return finite(value) ? value : null
}

// Retain bucket extrema and gaps (not just regularly spaced points), so short
// battery dips or safety events are not silently discarded on long missions.
export function statisticPoints(samples: readonly MissionSample[], key: StatisticKey, limit = 242): StatPoint[] {
  if (!samples.length) return []
  const budget = Math.max(8, Math.floor(limit))
  const toPoint = (s: MissionSample): StatPoint => ({seconds:s.seconds, value:read(s,key)})
  if (samples.length <= budget) return samples.map(toPoint)
  const buckets = Math.floor((budget - 2) / 4)
  const indices = new Set<number>([0, samples.length - 1])
  for (let b = 0; b < buckets; b++) {
    const start = 1 + Math.floor(b * (samples.length - 2) / buckets)
    const end = 1 + Math.floor((b + 1) * (samples.length - 2) / buckets)
    let lo = -1, hi = -1, gap = -1
    let min = Infinity, max = -Infinity
    for (let i = start; i < end; i++) {
      const v = read(samples[i],key)
      if (v === null) { if (gap < 0) gap = i; continue }
      if (v < min) { min = v; lo = i }
      if (v > max) { max = v; hi = i }
    }
    for (const i of [lo, hi, gap, end - 1]) if (i >= start && i < end) indices.add(i)
  }
  return [...indices].sort((a,b)=>a-b).map(i=>toPoint(samples[i]))
}

export function statisticSummary(samples: readonly MissionSample[], pickups: readonly PickupEvent[], total: number) {
  const last = samples.at(-1)
  const seconds = Math.max(0,last?.seconds ?? 0)
  const collected = last?.collected ?? 0
  const distance = last?.distanceM ?? 0
  let minBattery: number | null = null
  for (const s of samples) if (finite(s.batteryPercent)) minBattery = Math.min(minBattery ?? s.batteryPercent,s.batteryPercent)
  const categories = new Map<string,number>()
  const seen = new Set<number>()
  for (const p of pickups) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    categories.set(p.category,(categories.get(p.category) ?? 0)+1)
  }
  return {
    seconds, collected, distance, minBattery,
    completion: total > 0 ? Math.min(100,Math.max(0,collected/total*100)) : 0,
    perMinute: seconds > 0 ? collected*60/seconds : 0,
    distancePerItem: collected > 0 ? distance/collected : null,
    unloaded: last?.unloadedCount ?? null,
    categories: [...categories].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])),
  }
}

export function statisticDomain(points: readonly StatPoint[], fixed?: readonly [number,number], count = false): [number,number] {
  if (fixed) return [fixed[0], Math.max(fixed[0]+1,fixed[1])]
  let min = Infinity, max = -Infinity
  for (const p of points) if (p.value !== null) { min=Math.min(min,p.value); max=Math.max(max,p.value) }
  if (count) return [0,Math.max(4,Math.ceil((Number.isFinite(max)?max:0)/4)*4)]
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0,1]
  const pad = Math.max((max-min)*.12, .15)
  return [min-pad,max+pad]
}

export function statTime(seconds: number) {
  const whole = Math.floor(Math.max(0,seconds))
  return `${Math.floor(whole/60)}:${String(whole%60).padStart(2,'0')}`
}
