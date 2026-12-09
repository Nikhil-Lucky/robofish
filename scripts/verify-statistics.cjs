const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), {execFileSync} = require('node:child_process'), ts = require('typescript')
const root = path.resolve(__dirname,'..'), source = path.join(root,'src'), out = fs.mkdtempSync(path.join(os.tmpdir(),'rf-statistics-'))
try {
  const extra = Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',source]:[]
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...extra,'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',path.join(source,'missionStatistics.ts')],{stdio:'inherit'})
  const {statisticPoints,statisticSummary,statisticDomain,statTime} = require(path.join(out,'missionStatistics.js'))
  const samples = Array.from({length:3601},(_,i)=>({seconds:i, collected:Math.min(48,Math.floor(i/60)),unloadedCount:Math.min(48,Math.floor(i/720)*12),distanceM:i/2,batteryPercent:i===1479?23:95,robotHealth:i===2041?61:100,threatEncounters:i>1750?4:0,defenceActivations:i>1755?1:0,ph:8.2,turbidity:i===345?54:18,temperature:24,oxygen:7.5}))
  const before=JSON.stringify(samples)
  for(const key of ['collected','unloadedCount','batteryPercent','robotHealth','threatEncounters','defenceActivations','ph','turbidity','temperature','oxygen']) {
    const points=statisticPoints(samples,key)
    assert(points.length<=242);assert.equal(points[0].seconds,0);assert.equal(points.at(-1).seconds,3600)
    assert(points.every((p,i)=>i===0||p.seconds>points[i-1].seconds))
    const vals=points.map(p=>p.value).filter(v=>v!==null)
    assert.equal(Math.min(...vals),Math.min(...samples.map(s=>s[key])))
    assert.equal(Math.max(...vals),Math.max(...samples.map(s=>s[key])))
  }
  assert.equal(JSON.stringify(samples),before,'full export history unchanged')
  const missing=samples.map((s,i)=>({...s,robotHealth:i===2000?undefined:s.robotHealth}))
  assert(statisticPoints(missing,'robotHealth').some(p=>p.seconds===2000&&p.value===null))
  assert.deepEqual(statisticPoints([],'batteryPercent'),[])
  assert.deepEqual(statisticPoints([{seconds:0}],'batteryPercent'),[{seconds:0,value:null}])
  assert.deepEqual(statisticDomain([]),[0,1]);assert.deepEqual(statisticDomain([],[0,100]),[0,100]);assert.deepEqual(statisticDomain([{seconds:0,value:5}],undefined,true),[0,8]);assert(statisticDomain([{seconds:0,value:8.2}])[1]>8.2)
  const pickups=Array.from({length:48},(_,i)=>({id:i,category:i%2?'Can':'Plastic bottle'}))
  const a=statisticSummary(samples,[...pickups,pickups[0]],48)
  assert.equal(a.completion,100);assert.equal(a.perMinute,.8);assert.equal(a.distancePerItem,37.5);assert.equal(a.minBattery,23);assert.equal(a.unloaded,48);assert.deepEqual(a.categories,[['Can',24],['Plastic bottle',24]])
  const empty=statisticSummary([],[],48);assert.equal(empty.distancePerItem,null);assert.equal(empty.minBattery,null);assert.equal(empty.completion,0);assert.equal(statTime(125.7),'2:05')
  for(const name of ['MissionStatisticsPanel.tsx','App.tsx']) {
    const code=fs.readFileSync(path.join(source,name),'utf8')
    const result=ts.transpileModule(code,{fileName:name,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true})
    assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name)
  }
  const app=fs.readFileSync(path.join(source,'App.tsx'),'utf8'),panel=fs.readFileSync(path.join(source,'MissionStatisticsPanel.tsx'),'utf8'),css=fs.readFileSync(path.join(source,'mission-statistics.css'),'utf8')
  assert(app.indexOf('<MissionStatisticsPanel samples=')>app.indexOf('dashboard-side-details'));assert(app.indexOf('<MissionStatisticsPanel samples=')<app.indexOf('<footer className="project-footer">'))
  assert(panel.includes('IntersectionObserver')&&panel.includes('samples={near?samples:EMPTY_SAMPLES}'))
  assert(css.includes('repeat(4,minmax(0,1fr))')&&css.includes('repeat(2,minmax(0,1fr))')&&css.includes('grid-template-columns:minmax(0,1fr)'))
  console.log('PASS 10 recorded series; peak preservation, gaps, bounded points, efficiency, unique pickups, no-data, immutable history, responsive source integration, TS syntax')
}finally{fs.rmSync(out,{recursive:true,force:true})}
