export type VisionSettings = { correction: boolean; denoise: boolean; contrast: boolean; strength: number; blur: number; sharpen: boolean }
export const defaultVision: VisionSettings = { correction: true, denoise: true, contrast: true, strength: 65, blur: 0, sharpen: true }
export type VisionStats = { milliseconds: number; brightnessBefore: number; brightnessAfter: number; clarityBefore: number; clarityAfter: number }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const luminance = (r: number, g: number, b: number) => .2126*r + .7152*g + .0722*b

// Separable box blur with edge replication. The original camera pixels remain untouched.
export function blurPixels(input: Uint8ClampedArray,width:number,height:number,radius:number) {
  if(width<1||height<1||input.length!==width*height*4)throw new Error('Invalid frame dimensions')
  const r=Math.round(clamp(radius,0,8))
  if(!r)return new Uint8ClampedArray(input)
  const temp=new Uint8ClampedArray(input),out=new Uint8ClampedArray(input),diameter=r*2+1
  for(let y=0;y<height;y++)for(let c=0;c<3;c++){
    let sum=0
    for(let k=-r;k<=r;k++)sum+=input[(y*width+clamp(k,0,width-1))*4+c]
    for(let x=0;x<width;x++){
      temp[(y*width+x)*4+c]=sum/diameter
      sum+=input[(y*width+clamp(x+r+1,0,width-1))*4+c]-input[(y*width+clamp(x-r,0,width-1))*4+c]
    }
  }
  for(let x=0;x<width;x++)for(let c=0;c<3;c++){
    let sum=0
    for(let k=-r;k<=r;k++)sum+=temp[(clamp(k,0,height-1)*width+x)*4+c]
    for(let y=0;y<height;y++){
      out[(y*width+x)*4+c]=sum/diameter
      sum+=temp[(clamp(y+r+1,0,height-1)*width+x)*4+c]-temp[(clamp(y-r,0,height-1)*width+x)*4+c]
    }
  }
  return out
}
// Relative edge-strength score, not a calibrated blur probability or YOLO accuracy.
export function edgeClarity(p:Uint8ClampedArray,w:number,h:number) {
  if(w<3||h<3)return 0
  const gray=(i:number)=>luminance(p[i],p[i+1],p[i+2])
  let squares=0,count=0
  for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){
    const i=(y*w+x)*4,lap=4*gray(i)-gray(i-4)-gray(i+4)-gray(i-w*4)-gray(i+w*4)
    squares+=lap*lap;count++
  }
  return 100*(1-Math.exp(-Math.sqrt(squares/Math.max(1,count))/20))
}
export function sharpenPixels(input:Uint8ClampedArray,w:number,h:number,strength:number) {
  const output=new Uint8ClampedArray(input),amount=clamp(strength,0,1)*.85
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)for(let c=0;c<3;c++){
    const i=(y*w+x)*4+c,center=input[i]
    const detail=center-(input[i-4]+input[i+4]+input[i-w*4]+input[i+w*4])/4
    output[i]=center+clamp(detail,-35,35)*amount
  }
  return output
}

// Operates on captured RGBA pixels, never on scene metadata.
export function enhancePixels(input: Uint8ClampedArray, width: number, height: number, config: VisionSettings) {
  if (width < 1 || height < 1 || input.length !== width*height*4) throw new Error('Invalid frame dimensions')
  const count = width*height, strength = clamp(config.strength/100, 0, 1)
  const output = new Uint8ClampedArray(input)
  let r = 0, g = 0, b = 0, before = 0, after = 0
  for (let i = 0; i < input.length; i += 4) { r += input[i]; g += input[i+1]; b += input[i+2]; before += luminance(input[i], input[i+1], input[i+2]) }
  const mean = (r+g+b)/3
  const gains = [r,g,b].map(sum => config.correction ? 1 + (clamp(mean/Math.max(sum,count), .65, 2.6)-1)*strength : 1)
  const histogram = new Uint32Array(256)
  for (let i = 0; i < output.length; i += 4) {
    output[i] = input[i]*gains[0]; output[i+1] = input[i+1]*gains[1]; output[i+2] = input[i+2]*gains[2]
    histogram[Math.round(luminance(output[i],output[i+1],output[i+2]))]++
  }
  let low = 0, high = 255, total = 0
  for (let i=0; i<256; i++) { total += histogram[i]; if(total >= count*.02){low=i;break} }
  total=0
  for (let i=255; i>=0; i--) { total += histogram[i]; if(total >= count*.02){high=i;break} }
  const scale = config.contrast && high-low >= 12 ? 1 + (clamp(255/(high-low), 1, 1.65)-1)*strength : 1
  const midpoint = (high+low)/2
  const lift = config.contrast ? clamp(128-midpoint, -18, 28)*strength*.45 : 0
  if (config.contrast) for (let i=0; i<output.length; i+=4) for(let c=0;c<3;c++) output[i+c]=(output[i+c]-midpoint)*scale+midpoint+lift
  // Edge-aware cross-neighbour smoothing: reject dissimilar pixels, preserve strong boundaries.
  const result = config.denoise && strength > 0 ? new Uint8ClampedArray(output) : output
  if (result !== output) {
    const stride = width*4
    for (let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
      const i=(y*width+x)*4, cr=output[i], cg=output[i+1], cb=output[i+2]
      let sr=cr*2, sg=cg*2, sb=cb*2, weight=2
      for(let k=0;k<4;k++) {
        const n=i+(k===0?-4:k===1?4:k===2?-stride:stride)
        const diff=Math.abs(output[n]-cr)+Math.abs(output[n+1]-cg)+Math.abs(output[n+2]-cb)
        if(diff<=72) { const w=1-diff/90; sr+=output[n]*w; sg+=output[n+1]*w; sb+=output[n+2]*w; weight+=w }
      }
      result[i]=cr+(sr/weight-cr)*strength; result[i+1]=cg+(sg/weight-cg)*strength; result[i+2]=cb+(sb/weight-cb)*strength
    }
  }
  const final = config.sharpen && strength>0 ? sharpenPixels(result,width,height,strength) : result
  for(let i=0;i<final.length;i+=4) after+=luminance(final[i],final[i+1],final[i+2])
  return { pixels: final, brightnessBefore: before/count/255*100, brightnessAfter: after/count/255*100 }
}

export function processCameraFrame(captured: HTMLCanvasElement, raw: HTMLCanvasElement, enhanced: HTMLCanvasElement, config: VisionSettings): VisionStats | null {
  const source=captured.getContext('2d'), rawTarget=raw.getContext('2d'), target=enhanced.getContext('2d')
  if(!source || !rawTarget || !target) return null
  const start=performance.now()
  const frame=source.getImageData(0,0,captured.width,captured.height)
  if(config.blur>0)frame.data.set(blurPixels(frame.data,captured.width,captured.height,config.blur))
  rawTarget.putImageData(frame,0,0)
  const clarityBefore=edgeClarity(frame.data,captured.width,captured.height)
  const result=enhancePixels(frame.data,captured.width,captured.height,config)
  const clarityAfter=edgeClarity(result.pixels,captured.width,captured.height)
  frame.data.set(result.pixels)
  target.putImageData(frame,0,0)
  return { milliseconds: performance.now()-start, brightnessBefore:result.brightnessBefore, brightnessAfter:result.brightnessAfter, clarityBefore, clarityAfter }
}
