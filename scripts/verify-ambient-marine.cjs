const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const ts = require('typescript')
const root = path.resolve(__dirname,'..')
const out = fs.mkdtempSync(path.join(os.tmpdir(),'robofish-ambient-'))
try {
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...(Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',path.join(root,'src')]:[]),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',path.join(root,'src','marineSpawn.ts')],{stdio:'inherit'})
  const load = name=>require(path.join(out,name+'.js'))
  const {marineSpawn,validMarinePosition,MARINE_BOUND}=load('marineSpawn')
  const {generateWorld}=load('worldLayout')
  const {DOCK}=load('power')
  const {MARINE_RADIUS}=load('marineSafety')
  const {RISER}=load('dockMechanism')
  const {rocks}=generateWorld()
  const configurations=new Set()
  for(let trial=1;trial<=100;trial++) {
    let state=trial
    const rng=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
    const positions=[]
    for(let i=0;i<22;i++) {
      const p=marineSpawn(i,rocks,positions,rng)
      assert(validMarinePosition(p.x,p.y,p.z,rocks));assert(Math.abs(p.x)<MARINE_BOUND&&Math.abs(p.z)<MARINE_BOUND)
      assert(Math.hypot(p.x-DOCK.x,p.y-DOCK.y,p.z-DOCK.z)>MARINE_RADIUS+1)
      assert(Math.hypot(p.x-RISER.x,p.z-RISER.z)>RISER.radius+.9)
      assert(positions.every(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>1.5))
      positions.push(p)
    }
    configurations.add(JSON.stringify(positions))
  }
  assert.equal(configurations.size,100)
  const fallback=marineSpawn(0,rocks,[],()=>.5)
  assert(validMarinePosition(fallback.x,fallback.y,fallback.z,rocks))
  console.log('PASS 100 distinct seeded layouts, 2,200 safe spawn locations, forced fallback')
  const ocean=fs.readFileSync(path.join(root,'src','ocean.ts'),'utf8')
  const marine=fs.readFileSync(path.join(root,'src','marine.ts'),'utf8')
  assert.match(ocean,/createMarineLife\(scene, rocks, Math\.random, environment\)/)
  assert.match(marine,/random: \(\) => number = Math\.random/)
  assert.match(ocean,/marineLife\.update\(dt,elapsed,fish\.position,/)
  assert.match(ocean,/if \(s\.running\) currentSeconds\+=dt/)
  assert.match(ocean,/if \(s\.running\) moveDebris\(current,dt\)/)
  for(const [name,source] of [['ocean.ts',ocean],['marine.ts',marine]]) {
    const result=ts.transpileModule(source,{fileName:name,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
    assert.equal((result.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
  }
  console.log('PASS source integration: ambient updates independent of running, mission and waste clocks unchanged; TS syntax')
} finally {fs.rmSync(out,{recursive:true,force:true})}
