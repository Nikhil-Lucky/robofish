// Periodic 3D lattice of the original shader's hash values. The GPU performs
// trilinear interpolation; smoothstep coordinates retain the original noise shape.
export const REEF_NOISE_SIZE = 64
const fract = (v: number) => v - Math.floor(v)
export function reefHash(x: number,y: number,z: number) {
  x=fract(x*.1031); y=fract(y*.1031); z=fract(z*.1031)
  const dot=x*(y+33.33)+y*(z+33.33)+z*(x+33.33)
  x+=dot; y+=dot; z+=dot
  return fract((x+y)*z)
}
export function reefNoiseLattice() {
  const n=REEF_NOISE_SIZE, values=new Uint8Array(n*n*n)
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)
    values[(z*n+y)*n+x]=Math.round(255*reefHash(x,y,z))
  return values
}
