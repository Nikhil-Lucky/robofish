// Preserve Update 25's sharp main canvas. Adapt only secondary-camera cadence.
export class RenderBudget {
  private average = 16.7
  private samples = 0
  private lastChange = -Infinity
  private interval = 125
  observe(ms: number, now: number) {
    if (!Number.isFinite(ms) || ms <= 0 || ms > 250) return
    this.average += (ms - this.average) * .045
    this.samples++
    if (this.samples < 40 || now - this.lastChange < 2500) return
    const next = this.average > 36 ? 333.34 : this.average > 23 ? 200 : this.average < 19 ? 125 : this.interval
    if (next !== this.interval) {
      this.interval = next
      this.samples = 0
      this.lastChange = now
    }
  }
  pixelRatio(width: number, height: number, dpr: number, mobile: boolean) {
    return Math.min(dpr || 1, mobile ? 1.25 : 1.7, Math.sqrt(2_100_000 / Math.max(1,width*height)))
  }
  captureInterval(running: boolean, collecting: boolean, backgroundOnly = false) {
    // First frame and changes of camera view are handled immediately by ocean.ts.
    if (backgroundOnly) return Math.max(1000, this.interval)
    return running || collecting ? this.interval : Math.max(333.34, this.interval)
  }
}
