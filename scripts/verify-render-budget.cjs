const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname,'..')
const read = name => fs.readFileSync(path.join(root,'src',name),'utf8')
const transpile = (name, module) => {
  const result=ts.transpileModule(read(name),{compilerOptions:{target:ts.ScriptTarget.ES2022,module,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true})
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name+' syntax')
  return result.outputText
}
const output=transpile('renderBudget.ts',ts.ModuleKind.CommonJS)
const moduleStub={exports:{}}
new Function('exports','module',output)(moduleStub.exports,moduleStub)
const {RenderBudget,cameraCaptureInterval}=moduleStub.exports
const budget=new RenderBudget()
let now=0
const advance=(ms,count)=>{for(let i=0;i<count;i++){now+=ms;budget.observe(ms,now)}}
advance(16.67,180); assert.equal(budget.scale,1)
const initial=budget.pixelRatio(1600,900,2,false)
advance(38,350); assert.equal(budget.scale,.60)
assert(budget.pixelRatio(1600,900,2,false)<initial)
assert.equal(cameraCaptureInterval(budget.scale),250)
advance(16.67,1200); assert.equal(budget.scale,1)
assert.equal(cameraCaptureInterval(budget.scale),166.7)
assert(budget.pixelRatio(1000,700,3,true)<=1)
assert(budget.pixelRatio(1600,900,2,false)**2*1600*900<=1100000.01)
for(const file of ['ocean.ts','reefLighting.ts','App.tsx'])transpile(file,ts.ModuleKind.ESNext)
const lighting=read('reefLighting.ts'),ocean=read('ocean.ts'),app=read('App.tsx')
assert(lighting.includes('new THREE.DataTexture'))
assert(!lighting.includes('rfHash('))
assert(ocean.includes('new THREE.InstancedMesh(geometry,material,patches.length)'))
assert(ocean.includes('reefLight.dispose()'))
assert.equal((app.match(/width=\{480\} height=\{270\}/g)||[]).length,3)
console.log('PASS adaptive pixel budget, recovery, capture interval, texture/instance integration and TS/TSX syntax (not browser FPS)')
