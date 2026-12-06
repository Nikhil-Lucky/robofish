export const SIZE = 416
export const labels = 'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(',')
export type DetectorModel = 'coco' | 'marine'
export const marineLabels = ['marine debris']
export type Detection = { x: number; y: number; w: number; h: number; label: string; score: number; candidate: boolean }
export type Scan = { detections: Detection[]; ms: number }
const candidateLabels = new Set(['bottle','cup','wine glass','fork','knife','spoon','bowl','handbag','toothbrush'])
const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x))
function iou(a: Detection,b: Detection) {
  const overlap = Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
  return overlap/Math.max(1,a.w*a.h+b.w*b.h-overlap)
}
// Official YOLOX Nano ONNX export: raw grid head, BGR 0–255, top-left padding.
export function decode(data: Float32Array, width: number, height: number, threshold: number, model: DetectorModel = 'coco'): Detection[] {
  const classLabels = model === 'marine' ? marineLabels : labels
  const columns = 5 + classLabels.length
  const count = [8,16,32].reduce((n,s)=>n+(SIZE/s)**2,0)
  if(data.length!==count*columns) throw new Error('Unexpected YOLOX output shape')
  const scale=Math.min(SIZE/width,SIZE/height), candidates: Detection[]=[]
  let row=0
  for(const stride of [8,16,32]) for(let gy=0;gy<SIZE/stride;gy++) for(let gx=0;gx<SIZE/stride;gx++,row++) {
    const i=row*columns, obj=data[i+4]
    if(!Number.isFinite(obj)||obj<threshold) continue
    let cls=0, score=0
    for(let c=0;c<classLabels.length;c++){const p=obj*data[i+5+c];if(p>score){score=p;cls=c}}
    if(score<threshold || !Number.isFinite(score)) continue
    const cx=(data[i]+gx)*stride,cy=(data[i+1]+gy)*stride,w=Math.exp(data[i+2])*stride,h=Math.exp(data[i+3])*stride
    if(![cx,cy,w,h].every(Number.isFinite)) continue
    const x=clamp((cx-w/2)/scale,width),y=clamp((cy-h/2)/scale,height),right=clamp((cx+w/2)/scale,width),bottom=clamp((cy+h/2)/scale,height)
    if(right-x<2||bottom-y<2) continue
    const label=classLabels[cls]
    candidates.push({x,y,w:right-x,h:bottom-y,label,score,candidate:model==='marine'||candidateLabels.has(label)})
  }
  const kept:Detection[]=[]
  for(const item of candidates.sort((a,b)=>b.score-a.score).slice(0,300)) {
    if(!kept.some(other=>other.label===item.label&&iou(other,item)>.45)) kept.push(item)
    if(kept.length>=25) break
  }
  return kept
}
