import * as THREE from 'three'

type ReefSurface = 'stone' | 'coral' | 'plant' | 'sand'

// All detail is evaluated on real world-space geometry. No screenshot or backdrop.
// Tileable lookup textures replace repeated 3D hash/FBM evaluations per fragment.
function detailTexture() {
  const size=256, data=new Uint8Array(size*size*4)
  let seed=17213
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const grids=[8,32,128].map(n=>({n,values:Float32Array.from({length:n*n},random)}))
  function sample(grid: typeof grids[number],u:number,v:number) {
    const n=grid.n,x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y)
    const a=x-i,b=y-j,fx=a*a*(3-2*a),fy=b*b*(3-2*b)
    const get=(xx:number,yy:number)=>grid.values[((yy+n)%n)*n+(xx+n)%n]
    return (get(i,j)*(1-fx)+get(i+1,j)*fx)*(1-fy)+(get(i,j+1)*(1-fx)+get(i+1,j+1)*fx)*fy
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=x/size,v=y/size,k=(y*size+x)*4
    const low=sample(grids[0],u,v),mid=sample(grids[1],u,v),fine=sample(grids[2],u,v)
    data[k]=Math.round((low*.6+mid*.3+fine*.1)*255)
    data[k+1]=Math.round((mid*.55+fine*.45)*255)
    data[k+2]=Math.round(fine*255)
    const a=Math.abs(Math.sin(2*Math.PI*(u*5+.34*Math.sin(v*6*Math.PI))))
    const b=Math.abs(Math.sin(2*Math.PI*(v*5+.31*Math.cos(u*6*Math.PI))))
    data[k+3]=Math.round(Math.pow(1-Math.min(a,b),9)*255)
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.magFilter=THREE.LinearFilter
  texture.needsUpdate=true
  return texture
}
const noiseGLSL = `
uniform sampler2D rfDetail;
vec4 rfSample(vec3 p) { return texture2D(rfDetail, p.xz + p.y * vec2(.37,.61)); }
float rfNoise(vec3 p) { return rfSample(p*.087).b; }
float rfFbm(vec3 p) { return rfSample(p*.087).r; }
float rfCaustic(vec2 p,float t) {
  vec2 q=p*.15;
  float a=texture2D(rfDetail,q+vec2(t*.018,-t*.012)).a;
  float b=texture2D(rfDetail,q*1.17+vec2(-t*.011,t*.015)).a;
  return .67*a+.33*b;
}
`

const worldVertex = `
vec4 rfPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  rfPosition = instanceMatrix * rfPosition;
#endif
rfWorld = (modelMatrix * rfPosition).xyz;
`

export function createReefLighting(scene: THREE.Scene, waterY: number) {
  const time = { value: 0 }, water = { value: waterY }, clarity = { value: .85 }
  const detail = { value: detailTexture() }
  const surfaceDetail: Record<ReefSurface, string> = {
    stone: `
      float macro=rfFbm(rfWorld*.79), grain=rfFbm(rfWorld*12.0);
      float strata=rfNoise(vec3(rfWorld.x*.85,rfWorld.y*5.1,rfWorld.z*.85));
      float fissure=1.0-smoothstep(.017,.085,abs(strata-.49));
      float growth=smoothstep(.47,.70,rfFbm(rfWorld*1.8+41.0));
      vec3 rock=mix(vec3(.052,.071,.063),vec3(.34,.32,.22),macro);
      rock=mix(rock,vec3(.125,.22,.035),growth*.83);
      rock*=mix(.48,1.33,grain)*(1.0-fissure*.48);
      diffuseColor.rgb=mix(diffuseColor.rgb*.60,rock,.83);
      rfRelief=grain*.075+strata*.10-fissure*.085+macro*.20;
    `,
    coral: `
      float pore=rfNoise(rfWorld*37.0), grain=rfFbm(rfWorld*16.0);
      float mottling=rfFbm(rfWorld*3.9);
      float pits=smoothstep(.58,.82,pore);
      diffuseColor.rgb*=mix(.54,1.38,grain)*(1.0-pits*.35);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.28,1.05,.70),mottling*.40);
      rfRelief=grain*.027-pits*.019;
    `,
    plant: `
      float fibers=rfNoise(vec3(rfWorld.x*24.0,rfWorld.y*3.0,rfWorld.z*24.0));
      diffuseColor.rgb*=mix(.63,1.25,fibers);
      rfRelief=fibers*.006;
    `,
    sand: `
      float mottling=rfFbm(rfWorld*.52),grain=rfNoise(rfWorld*26.0);
      diffuseColor.rgb*=mix(.58,1.22,mottling)*mix(.86,1.12,grain);
      rfRelief=grain*.012;
    `,
  }
  function decorate(material: THREE.MeshStandardMaterial, type: ReefSurface) {
    material.onBeforeCompile = shader => {
      shader.uniforms.rfTime=time; shader.uniforms.rfWater=water; shader.uniforms.rfClarity=clarity; shader.uniforms.rfDetail=detail
      shader.vertexShader='varying vec3 rfWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n'+worldVertex)
      shader.fragmentShader='varying vec3 rfWorld;\nuniform float rfTime,rfWater,rfClarity;\n'+noiseGLSL+shader.fragmentShader
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float rfRelief=0.0;
        ${surfaceDetail[type]}
        float rfDepth=max(0.0,rfWater-rfWorld.y);
        float rfLight=rfCaustic(rfWorld.xz+rfWorld.y*vec2(.29,.18),rfTime);
        diffuseColor.rgb *= 1.0 + rfLight * exp(-rfDepth*.043) * rfClarity * ${type==='sand'?'1.65':'.85'};
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // Surface-gradient bump mapping works even on procedurally generated meshes without UVs.
        vec3 rfDx=dFdx(-vViewPosition),rfDy=dFdy(-vViewPosition);
        vec3 rfR1=cross(rfDy,normal),rfR2=cross(normal,rfDx);
        float rfDet=dot(rfDx,rfR1);
        vec3 rfGradient=sign(rfDet)*(dFdx(rfRelief)*rfR1+dFdy(rfRelief)*rfR2);
        if(abs(rfDet)>1e-8) normal=normalize(abs(rfDet)*normal-rfGradient);
      `)
    }
    material.customProgramCacheKey=()=>`robofish-reef-v2-${type}`
    return material
  }
  const surfaceMaterial=new THREE.MeshBasicMaterial({color:0x69c9d9,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false})
  surfaceMaterial.onBeforeCompile=shader=>{
    shader.uniforms.rfTime=time; shader.uniforms.rfDetail=detail
    shader.vertexShader='varying vec3 rfWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n'+worldVertex)
    shader.fragmentShader='varying vec3 rfWorld;\nuniform float rfTime;\n'+noiseGLSL+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float w=rfCaustic(rfWorld.xz*.85,rfTime);
      float ripple=rfFbm(vec3(rfWorld.xz*.58,rfTime*.15));
      diffuseColor.rgb=mix(vec3(.025,.21,.28),vec3(.73,.96,1.0),clamp(w*.85+ripple*.21,0.0,1.0));
      diffuseColor.a *= .26+w*1.65;
    `)
  }
  surfaceMaterial.customProgramCacheKey=()=> 'robofish-water-surface-v2'

  // Soft, camera-independent 3D light volumes below the water surface.
  const rayMaterial=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.FrontSide, blending:THREE.AdditiveBlending,
    uniforms:{rfTime:time,rfClarity:clarity},
    vertexShader:`varying vec3 p; varying vec3 n; varying vec3 eye; void main(){
      p=position; vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); eye=-mv.xyz;
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`uniform float rfTime,rfClarity; varying vec3 p; varying vec3 n; varying vec3 eye;
      void main(){float t=clamp(.5-p.y,0.0,1.0);float fade=sin(t*3.14159265);
      float edge=pow(abs(dot(normalize(n),normalize(eye))),1.8);
      float pulse=.78+.22*sin(rfTime*.65+p.y*4.0);
      gl_FragColor=vec4(.18,.60,.65,fade*edge*pulse*.075*rfClarity*exp(-length(eye)*.018));}`,
  })
  const rayGeometry=new THREE.ConeGeometry(1,1,20,1,true)
  const rays=new THREE.Group()
  const direction=new THREE.Vector3(.23,1,.12).normalize()
  for(let i=0;i<4;i++) {
    const ray=new THREE.Mesh(rayGeometry,rayMaterial)
    const x=-12+(i%2)*24,z=-12+Math.floor(i/2)*24
    ray.position.set(x,waterY*.50,z)
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction)
    ray.scale.set(2.0+(i%3)*.63,waterY*.96,2.0+(i%3)*.63)
    ray.renderOrder=3
    rays.add(ray)
  }
  scene.add(rays)
  function update(seconds:number,visibility:number) {time.value=seconds;clarity.value=Math.max(0,Math.min(1,visibility/100))}
  return {decorate,surfaceMaterial,update,dispose:()=>detail.value.dispose()}
}
