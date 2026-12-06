const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const root=path.resolve(__dirname,'..')
const read=name=>fs.readFileSync(path.join(root,'src',name),'utf8')
function transpile(name,module) {
  const result=ts.transpileModule(read(name),{compilerOptions:{target:ts.ScriptTarget.ES2022,module,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true})
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name+' syntax')
  return result.outputText
}
function load(name){const mod={exports:{}};new Function('exports','module',transpile(name,ts.ModuleKind.CommonJS))(mod.exports,mod);return mod.exports}
const {RenderBudget}=load('renderBudget.ts')
const budget=new RenderBudget()
const sizes=[[1600,900,2,false],[390,700,3,true],[1000,700,1,false]]
const expected=sizes.map(([w,h,d,m])=>Math.min(d,m?1.25:1.7,Math.sqrt(2100000/(w*h))))
const sharp=()=>sizes.forEach((s,i)=>assert.equal(budget.pixelRatio(...s),expected[i]))
let now=0
const advance=(ms,count)=>{for(let i=0;i<count;i++){now+=ms;budget.observe(ms,now)}}
sharp();assert.equal(budget.captureInterval(true,false),125)
advance(30,250);sharp();assert.equal(budget.captureInterval(true,false),200)
advance(45,250);sharp();assert.equal(budget.captureInterval(true,false),333.34)
advance(16.67,900);sharp();assert.equal(budget.captureInterval(true,false),125)
assert.equal(budget.captureInterval(false,false),333.34)
assert.equal(budget.captureInterval(false,true),125)
const {REEF_NOISE_SIZE,reefHash,reefNoiseLattice}=load('reefNoise.ts')
const lattice=reefNoiseLattice(),n=REEF_NOISE_SIZE
assert.equal(lattice.length,64**3)
for(const [x,y,z] of [[0,0,0],[1,2,3],[63,62,61],[12,33,24]])assert.equal(lattice[(z*n+y)*n+x],Math.round(255*reefHash(x,y,z)))
assert(new Set(lattice).size>240)
for(const file of ['ocean.ts','reefLighting.ts','App.tsx'])transpile(file,ts.ModuleKind.ESNext)
const lighting=read('reefLighting.ts'),ocean=read('ocean.ts'),app=read('App.tsx')
assert(lighting.includes('new THREE.Data3DTexture'))
assert(lighting.includes('uniform highp sampler3D rfNoiseVolume'))
assert(lighting.includes('volume.wrapR=THREE.RepeatWrapping'))
assert(lighting.includes('volume.dispose()'))
assert(ocean.includes('renderer.setScissorTest(wasScissor)'))
assert(ocean.includes('new THREE.InstancedMesh(geometry,material,patches.length)'))
assert(!ocean.includes('renderBudget.scale'))
assert.equal((app.match(/width=\{640\} height=\{360\}/g)||[]).length,3)
console.log('PASS original pixel ratio under slow/fast frames, adaptive camera cadence, 640x360 canvases, deterministic noise lattice, integration and syntax (not FPS)')
