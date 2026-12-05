export type VisionSettings = { correction: boolean; denoise: boolean; contrast: boolean; strength: number }
export const defaultVision: VisionSettings = { correction: true, denoise: true, contrast: true, strength: 65 }
export type VisionStats = { milliseconds: number; brightnessBefore: number; brightnessAfter: number }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const luminance = (r: number, g: number, b: number) => .2126*r + .7152*g + .0722*b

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
  for(let i=0;i<result.length;i+=4) after+=luminance(result[i],result[i+1],result[i+2])
  return { pixels: result, brightnessBefore: before/count/255*100, brightnessAfter: after/count/255*100 }
}

export function processCameraFrame(raw: HTMLCanvasElement, enhanced: HTMLCanvasElement, config: VisionSettings): VisionStats | null {
  const source=raw.getContext('2d'), target=enhanced.getContext('2d')
  if(!source || !target) return null
  const start=performance.now()
  const frame=source.getImageData(0,0,raw.width,raw.height)
  const result=enhancePixels(frame.data,raw.width,raw.height,config)
  frame.data.set(result.pixels)
  target.putImageData(frame,0,0)
  return { milliseconds: performance.now()-start, brightnessBefore:result.brightnessBefore, brightnessAfter:result.brightnessAfter }
}
