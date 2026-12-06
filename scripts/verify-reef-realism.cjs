const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const ts=require('typescript')
const root=path.resolve(__dirname,'..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'robofish-reef-'))
try {
  const extra=Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',path.join(root,'src')]:[]
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...extra,'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',...['vegetationLayout','worldLayout'].map(n=>path.join(root,'src',n+'.ts'))],{cwd:root,stdio:'inherit'})
  const {habitatLayout}=require(path.join(out,'vegetationLayout.js'))
  const {generateWorld}=require(path.join(out,'worldLayout.js'))
  const world=generateWorld(),dock={x:0,z:2.6},riser={x:-3.8,z:2.6}
  let count=0,central=0
  for(const start of [9187,1,77,256,991,7777,11213,99121]) {
    let seed=start;const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
    const patches=habitatLayout(world.rocks,world.litter,90,dock,riser,rng)
    const close=patches.filter(p=>p.central)
    assert(close.length>=55);assert.equal(new Set(close.map(p=>p.kind)).size,6)
    assert(close.filter(p=>p.kind==='kelp'&&p.height>=3.5).length>=8)
    const margin=p=>p.kind==='kelp'?.9:['grass','leaf','fan'].includes(p.kind)?.35:.1
    for(const [i,p] of patches.entries()) {
      const r=p.radius+margin(p)
      assert(Math.hypot(p.x-dock.x,p.z-dock.z)>=6.5+r)
      assert(Math.hypot(p.x-riser.x,p.z-riser.z)>=3.5+r)
      assert(world.litter.every(([x,z])=>Math.hypot(p.x-x,p.z-z)>=r+2.1))
      assert(world.rocks.every(([x,z,rr])=>Math.hypot(p.x-x,p.z-z)>=rr*1.45+r+.2))
      assert(patches.slice(0,i).every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=r+q.radius+margin(q)+.15))
    }
    if(start===9187){count=patches.length;central=close.length}
  }
  assert.equal(world.rocks.length,36);assert.equal(world.litter.length,48)
  for(const name of ['reef','ocean']) {
    const source=fs.readFileSync(path.join(root,'src',name+'.ts'),'utf8')
    const result=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true})
    assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
  }
  console.log(`PASS: ${count} habitat formations (${central} central); six habitat types, dock/debris/rock clearance across eight layouts; TypeScript syntax`)
}finally{fs.rmSync(out,{recursive:true,force:true})}
