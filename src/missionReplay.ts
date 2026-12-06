import type { MissionSample, PickupEvent } from './missionLog'

export function sampleAtTime(samples: readonly MissionSample[], seconds: number) {
  if (!samples.length) return null
  let low = 0, high = samples.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (samples[mid].seconds <= seconds) low = mid
    else high = mid - 1
  }
  return samples[low]
}

// Bound the chart and map DOM payload regardless of mission duration.
export function replayPoints(samples: readonly MissionSample[], limit = 500) {
  const count = Math.max(2, Math.floor(limit))
  if (samples.length <= count) return samples
  return Array.from({ length: count }, (_, i) => samples[Math.round(i * (samples.length - 1) / (count - 1))])
}

export function cleaningAnalytics(samples: readonly MissionSample[], pickups: readonly PickupEvent[], total: number) {
  const last = samples.at(-1)
  const seconds = last?.seconds ?? 0
  const collected = last?.collected ?? 0
  const categories: Record<string, number> = {}
  const sources: Record<string, number> = {}
  for (const item of pickups) {
    categories[item.category] = (categories[item.category] ?? 0) + 1
    sources[item.source] = (sources[item.source] ?? 0) + 1
  }
  const batteries = samples.reduce<number | null>((min, sample) => sample.batteryPercent === undefined ? min : Math.min(min ?? 100, sample.batteryPercent), null)
  return {
    seconds, collected, cleaned: total > 0 ? Math.min(100, Math.max(0, collected / total * 100)) : 0,
    itemsPerMinute: seconds > 0 ? collected * 60 / seconds : 0,
    distancePerItem: collected > 0 ? (last?.distanceM ?? 0) / collected : null,
    minBattery: batteries, categories, sources, unloaded: last?.unloadedCount ?? 0, visits: last?.dockVisits ?? 0,
  }
}
