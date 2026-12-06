const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8')
function compile(name) {
  const result = ts.transpileModule(read(name), {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true})
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name)
  return result.outputText
}
// Extensionless TypeScript imports must resolve unambiguously on Windows.
const stems = new Map()
for (const name of fs.readdirSync(path.join(root, 'src'))) {
  if (!/\.tsx?$/i.test(name) || /\.d\.ts$/i.test(name)) continue
  const stem = name.replace(/\.tsx?$/i, '').toLowerCase()
  assert(!stems.has(stem), `Case-insensitive module collision: ${stems.get(stem)} / ${name}`)
  stems.set(stem, name)
}
assert(read('MissionReportPanel.tsx').includes("from './MissionReplayPanel'"))
assert(read('MissionReplayPanel.tsx').includes("from './missionReplay'"))
const mod = {exports:{}}
new Function('exports','module',compile('missionReplay.ts'))(mod.exports,mod)
const {sampleAtTime,replayPoints,cleaningAnalytics} = mod.exports
const samples = Array.from({length:601},(_,i)=>({seconds:i, x:i/10,z:0,depth:9.2,collected:Math.min(48,Math.floor(i/12)),distanceM:i/2,batteryPercent:i===300?37:100,unloadedCount:i===600?48:0,dockVisits:i===600?4:0}))
const pickups=Array.from({length:48},(_,i)=>({id:i,category:i%2?'Can':'Plastic bottle',source:'Simulated sensor'}))
assert.equal(sampleAtTime([],1),null)
assert.equal(sampleAtTime(samples,-1),samples[0])
assert.equal(sampleAtTime(samples,123.8),samples[123])
assert.equal(sampleAtTime(samples,999),samples[600])
const points=replayPoints(samples)
assert.equal(points.length,500);assert.equal(points[0],samples[0]);assert.equal(points.at(-1),samples.at(-1))
assert(points.every((p,i)=>!i||p.seconds>points[i-1].seconds))
assert.equal(replayPoints(samples.slice(0,2)).length,2)
const a=cleaningAnalytics(samples,pickups,48)
assert.equal(a.cleaned,100);assert.equal(a.itemsPerMinute,4.8);assert.equal(a.distancePerItem,6.25);assert.equal(a.minBattery,37);assert.equal(a.categories.Can,24);assert.equal(a.sources['Simulated sensor'],48);assert.equal(a.unloaded,48);assert.equal(a.visits,4)
const empty=cleaningAnalytics([],[],0)
assert.equal(empty.cleaned,0);assert.equal(empty.itemsPerMinute,0);assert.equal(empty.distancePerItem,null);assert.equal(empty.minBattery,null)
for(const name of ['MissionReplayPanel.tsx','MissionReportPanel.tsx','App.tsx'])compile(name)
assert(read('App.tsx').includes('key={`${environment}:${reset}`}'))
console.log('PASS replay lookup, bounded map points, cleaning analytics, empty mission, reset integration and TSX syntax')
