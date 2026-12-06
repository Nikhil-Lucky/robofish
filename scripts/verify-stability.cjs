const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname,'..')
const src = path.join(root,'src')
const stems = new Map()
function inspect(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,entry.name)
    if (entry.isDirectory()) { inspect(file); continue }
    if (!/\.(ts|tsx)$/.test(file) || /\.d\.ts$/.test(file)) continue
    const name = path.relative(src,file)
    const stem = name.replace(/\.(ts|tsx)$/,'').toLowerCase()
    assert(!stems.has(stem), `Windows module collision: ${stems.get(stem)} and ${name}`)
    stems.set(stem,name)
    const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true})
    assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,`Syntax: ${name}`)
  }
}
inspect(src)
const read = name => fs.readFileSync(path.join(src,name),'utf8')
const ocean=read('ocean.ts'), app=read('App.tsx'), ai=read('DetectionPanel.tsx')
assert(ocean.includes('renderer.getPixelRatio() !== ratio'))
assert(ocean.includes('renderer.forceContextLoss()'))
assert(ocean.includes('lastCapture = -Infinity\n      lastOnboardView = undefined\n      hasFrame = false'))
assert(app.includes('frameReady.current = false\n    lastStats.current = -Infinity\n    setCameraReady(false)'))
assert(ai.includes('if(document.hidden||!ready'))
assert.equal((app.match(/width=\{640\} height=\{360\}/g)||[]).length,3)
console.log(`PASS ${stems.size} TypeScript modules: syntax, Windows module names, reset and renderer lifecycle source checks (not browser runtime)`)
