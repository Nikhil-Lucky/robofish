const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const read = name => fs.readFileSync(path.join(root,'src',name+'.ts'),'utf8')
for (const name of ['reefLighting','reef','rockReef','ocean']) {
  const result=ts.transpileModule(read(name),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true})
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name+' syntax')
}
const lighting=read('reefLighting'), ocean=read('ocean')
for(const token of ['rfCaustic','rfRelief','dFdx(rfRelief)','instanceMatrix * rfPosition','ConeGeometry','rfClarity','customProgramCacheKey']) assert(lighting.includes(token),token)
for(const token of ["reefLight.decorate(","reefLight.surfaceMaterial","reefLight.update(elapsed,s.visibility)",'renderer.render(scene, onboardCamera)','renderer.render(scene, camera)']) assert(ocean.includes(token),token)
console.log('PASS TypeScript syntax and rendering integration source checks (not GPU shader compilation or visual validation)')
