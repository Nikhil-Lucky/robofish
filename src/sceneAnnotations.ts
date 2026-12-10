import type { Rect } from './visionNavigation'

export type SceneAnnotation = Rect & { label: string; kind: 'plant' | 'animal' | 'waste' | 'terrain'; distance: number }
export type SceneAnnotationFrame = { capturedAt: number; objects: SceneAnnotation[] }

// Approximate projected scene bounds, not image inference. Reject near-plane
// crossings and tiny or offscreen objects rather than inventing boxes.
export function annotationRect(points: readonly {x:number;y:number;z:number}[]): Rect | null {
  if (!points.length || points.some(p=>!Number.isFinite(p.x+p.y+p.z)||p.z < -1||p.z > 1)) return null
  const x=Math.max(0,Math.min(...points.map(p=>(p.x+1)/2)))
  const y=Math.max(0,Math.min(...points.map(p=>(1-p.y)/2)))
  const right=Math.min(1,Math.max(...points.map(p=>(p.x+1)/2)))
  const bottom=Math.min(1,Math.max(...points.map(p=>(1-p.y)/2)))
  return right-x>=.025 && bottom-y>=.025 ? {x,y,w:right-x,h:bottom-y} : null
}
export function selectAnnotations(objects: SceneAnnotation[]) {
  // Prefer nearby subjects, but reserve room for waste and marine animals.
  const sorted=[...objects].sort((a,b)=>a.distance-b.distance)
  const priority=sorted.filter(o=>o.kind==='animal'||o.kind==='waste').slice(0,5)
  return [...priority,...sorted.filter(o=>!priority.includes(o))].slice(0,9)
}
export const annotationColor = (kind: SceneAnnotation['kind']) => kind==='waste'?'#f8cf81':kind==='animal'?'#7fdcf9':kind==='plant'?'#9ae6a1':'#b8c8d0'
export function drawSceneAnnotations(canvas: HTMLCanvasElement | null, objects: readonly SceneAnnotation[]) {
  if(!canvas)return
  if(canvas.width!==640||canvas.height!==360){canvas.width=640;canvas.height=360}
  const ctx=canvas.getContext('2d');if(!ctx)return
  ctx.clearRect(0,0,640,360);ctx.lineWidth=1.5;ctx.font='600 12px system-ui'
  for(const o of objects){const x=o.x*640,y=o.y*360,w=o.w*640,h=o.h*360;const color=annotationColor(o.kind);ctx.strokeStyle=color;ctx.strokeRect(x,y,w,h);const ly=Math.max(0,y-17);ctx.fillStyle='#071c27e8';ctx.fillRect(x,ly,Math.min(640-x,ctx.measureText(o.label).width+8),17);ctx.fillStyle=color;ctx.fillText(o.label,x+4,ly+12,Math.max(1,640-x-4))}
}
