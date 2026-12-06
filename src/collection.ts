import type { Debris } from './navigation'

export const STORAGE_CAPACITY = 12

export type CollectionSnapshot = {
  onboard: number
  unloaded: number
  capacity: number
  collected: Debris[]
  active: Debris | null
  progress: number
  message: string
}

export class Collector {
  private capacity: number
  constructor(capacity = 48) { this.capacity = capacity }
  private onboard = 0
  private unloaded = 0
  get full() { return this.onboard >= this.capacity }
  get onboardCount() { return this.onboard }
  unload() {
    if (this.activeItem) return 0
    const count = this.onboard
    this.unloaded += count; this.onboard = 0
    this.message = `Unloaded ${count} items at dock`
    return count
  }
  private items = new Map<number, Debris>()
  private activeItem: Debris | null = null
  private elapsed = 0
  private message = 'Ready'
  private duration = 2.4

  get active() { return this.activeItem }
  has(id: number) { return this.items.has(id) }
  notify(message: string) { if (!this.activeItem) this.message = message }
  begin(item: Debris) {
    if (this.activeItem || this.full || this.has(item.id)) return false
    this.activeItem = item
    this.elapsed = 0
    this.message = 'Collecting'
    return true
  }
  advance(dt: number): Debris | null {
    if (!this.activeItem) return null
    this.elapsed = Math.min(this.duration, this.elapsed + Math.max(0, dt))
    if (this.elapsed < this.duration) return null
    const item = this.activeItem
    this.items.set(item.id, item)
    this.onboard++
    this.activeItem = null
    this.message = 'Stored onboard'
    return item
  }
  cancel(message = 'Collection interrupted') {
    if (!this.activeItem) return null
    const item = this.activeItem
    this.activeItem = null; this.elapsed = 0; this.message = message
    return item
  }
  get progress() { return this.activeItem ? this.elapsed / this.duration : 0 }
  snapshot(): CollectionSnapshot {
    return { onboard: this.onboard, unloaded: this.unloaded, capacity: this.capacity, collected: [...this.items.values()], active: this.activeItem, progress: this.progress, message: this.message }
  }
  reset() { this.onboard = 0; this.unloaded = 0; this.items.clear(); this.activeItem = null; this.elapsed = 0; this.message = 'Ready' }
}
