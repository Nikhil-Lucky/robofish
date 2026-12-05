import type { Detection } from './detection'

export type Rect = { x: number; y: number; w: number; h: number }
export type ProjectedWaste = Rect & { id: number; label: string }
export type VisionFrame = { capturedAt: number; reset: number; epoch: number; objects: ProjectedWaste[] }
export type VisionMatch = { id: number; label: string; confidence: number; overlap: number }
export type VisionEvidence = { frame: VisionFrame; matches: VisionMatch[] }

export function overlap(a: Rect, b: Rect) {
  const area = Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
  return area / Math.max(1e-9,a.w*a.h+b.w*b.h-area)
}
export function matchWaste(detections: readonly Detection[], frame: VisionFrame, width: number, height: number): VisionMatch[] {
  if (width <= 0 || height <= 0) return []
  const result = new Map<number, VisionMatch>()
  for (const d of detections) {
    // COCO has a bottle class, but no reliable class for submerged nets, tires or wrappers.
    if (!d.candidate || d.label !== 'bottle' || !Number.isFinite(d.score) || d.score < .25) continue
    const box = { x:d.x/width, y:d.y/height, w:d.w/width, h:d.h/height }
    const choices = frame.objects.filter(o=>o.label==='Plastic bottle').map(o=>({o,iou:overlap(box,o)})).filter(m=>m.iou>=.20).sort((a,b)=>b.iou-a.iou)
    const best = choices[0]
    if (!best || (choices[1] && best.iou-choices[1].iou<.10)) continue
    const existing = result.get(best.o.id)
    if (!existing || existing.confidence<d.score) result.set(best.o.id,{id:best.o.id,label:best.o.label,confidence:d.score,overlap:best.iou})
  }
  return [...result.values()]
}
export function isFresh(frame: VisionFrame, now: number, reset: number, epoch: number) {
  return frame.reset===reset && frame.epoch===epoch && now>=frame.capturedAt && now-frame.capturedAt<=5000
}
