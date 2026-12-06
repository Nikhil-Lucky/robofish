import * as THREE from 'three'
import { REEF_NOISE_SIZE, reefNoiseLattice } from './reefNoise'

type ReefSurface = 'stone' | 'coral' | 'plant' | 'sand'

// All detail is evaluated on real world-space geometry. No screenshot or backdrop.
const noiseGLSL = `
uniform highp sampler3D rfNoiseVolume;
float rfNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  // Repeat wrapping supplies adjacent cells at the lattice boundary.
  return texture(rfNoiseVolume,(i+f+.5)/64.0).r;
}
float rfFbm(vec3 p) {
  return .57*rfNoise(p)+.28*rfNoise(p*2.07+17.0)+.15*rfNoise(p*4.19+9.0);
}
float rfCaustic(vec2 p,float t) {
  // Intersect two warped families of wavefronts to create moving light networks.
  vec2 q=p*.91;
  q+=.28*vec2(sin(q.y*2.3+t*.7),cos(q.x*2.1-t*.53));
  float a=abs(sin(q.x*2.2+sin(q.y*1.8+t*.41)*1.2+t*.38));
  float b=abs(sin(q.y*2.5+sin(q.x*1.7-t*.37)*1.3-t*.32));
  return pow(1.0-min(a,b),12.0)*(.55+.45*max(a,b));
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
  const volume = new THREE.Data3DTexture(reefNoiseLattice(), REEF_NOISE_SIZE, REEF_NOISE_SIZE, REEF_NOISE_SIZE)
  volume.format=THREE.RedFormat
  volume.type=THREE.UnsignedByteType
  volume.wrapS=volume.wrapT=volume.wrapR=THREE.RepeatWrapping
  volume.minFilter=volume.magFilter=THREE.LinearFilter
  volume.unpackAlignment=1
  volume.needsUpdate=true
  const noiseUniform={value:volume}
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
      shader.uniforms.rfNoiseVolume=noiseUniform; shader.uniforms.rfTime=time; shader.uniforms.rfWater=water; shader.uniforms.rfClarity=clarity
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
    material.customProgramCacheKey=()=>`robofish-reef-v3-sharp-${type}`
    return material
  }
  const surfaceMaterial=new THREE.MeshBasicMaterial({color:0x69c9d9,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false})
  surfaceMaterial.onBeforeCompile=shader=>{
    shader.uniforms.rfNoiseVolume=noiseUniform; shader.uniforms.rfTime=time
    shader.vertexShader='varying vec3 rfWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n'+worldVertex)
    shader.fragmentShader='varying vec3 rfWorld;\nuniform float rfTime;\n'+noiseGLSL+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float w=rfCaustic(rfWorld.xz*.85,rfTime);
      float ripple=rfFbm(vec3(rfWorld.xz*.58,rfTime*.15));
      diffuseColor.rgb=mix(vec3(.025,.21,.28),vec3(.73,.96,1.0),clamp(w*.85+ripple*.21,0.0,1.0));
      diffuseColor.a *= .26+w*1.65;
    `)
  }
  surfaceMaterial.customProgramCacheKey=()=> 'robofish-water-surface-v3-sharp'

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
  for(let i=0;i<9;i++) {
    const ray=new THREE.Mesh(rayGeometry,rayMaterial)
    const x=-22+(i%3)*14.5,z=-22+Math.floor(i/3)*18.0
    ray.position.set(x,waterY*.50,z)
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction)
    ray.scale.set(2.0+(i%3)*.63,waterY*.96,2.0+(i%3)*.63)
    ray.renderOrder=3
    rays.add(ray)
  }
  scene.add(rays)
  function update(seconds:number,visibility:number) {time.value=seconds;clarity.value=Math.max(0,Math.min(1,visibility/100))}
  return {decorate,surfaceMaterial,update,dispose:()=>volume.dispose()}
}
