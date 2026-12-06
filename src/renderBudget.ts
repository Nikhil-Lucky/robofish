// Hysteresis: sustained slow frames reduce pixel cost, sustained fast frames restore it.
export class RenderBudget {
  scale = 1
  private average = 16.7
  private frames = 0
  private lastChange = -Infinity
  observe(ms: number, now: number) {
    if (!Number.isFinite(ms) || ms <= 0 || ms > 250) return false
    this.average += (ms - this.average) * .045
    this.frames++
    if (this.frames < 55 || now - this.lastChange < 3000) return false
    let next = this.scale
    if (this.average > 24) next = Math.max(.60, this.scale - .15)
    else if (this.average < 17.8) next = Math.min(1, this.scale + .10)
    if (Math.abs(next - this.scale) < .001) return false
    this.scale = Math.round(next * 100) / 100
    this.frames = 0
    this.lastChange = now
    return true
  }
  pixelRatio(width: number, height: number, dpr: number, mobile: boolean) {
    const base = Math.min(dpr, mobile ? 1 : 1.25, Math.sqrt(1_100_000 / Math.max(1,width*height)))
    return Math.max(.25, base * this.scale)
  }
}
export function cameraCaptureInterval(scale: number) { return scale < .85 ? 250 : 166.7 }
