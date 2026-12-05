import type { Debris } from './navigation'

export type CollectionSnapshot = {
  collected: Debris[]
  active: Debris | null
  progress: number
  message: string
}

export class Collector {
  private items = new Map<number, Debris>()
  private activeItem: Debris | null = null
  private elapsed = 0
  private message = 'Ready'
  private duration = 2.4

  get active() { return this.activeItem }
  has(id: number) { return this.items.has(id) }
  notify(message: string) { if (!this.activeItem) this.message = message }
  begin(item: Debris) {
    if (this.activeItem || this.has(item.id)) return false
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
    this.activeItem = null
    this.message = 'Stored onboard'
    return item
  }
  get progress() { return this.activeItem ? this.elapsed / this.duration : 0 }
  snapshot(): CollectionSnapshot {
    return { collected: [...this.items.values()], active: this.activeItem, progress: this.progress, message: this.message }
  }
  reset() { this.items.clear(); this.activeItem = null; this.elapsed = 0; this.message = 'Ready' }
}
