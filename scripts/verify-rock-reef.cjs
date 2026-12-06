const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const ts=require('typescript')
const root=path.resolve(__dirname,'..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'robofish-rock-reef-'))
try {
  const extra=Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',path.join(root,'src')]:[]
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...extra,'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',...['rockReef','vegetationLayout','worldLayout'].map(n=>path.join(root,'src',n+'.ts'))],{cwd:root,stdio:'inherit'})
  const {reefRockPoint,rockColonies}=require(path.join(out,'rockReef.js'))
  const {habitatLayout}=require(path.join(out,'vegetationLayout.js'))
  const {generateWorld}=require(path.join(out,'worldLayout.js'))
  let samples=0,colonies=0,visible=0
  for(let variant=0;variant<9;variant++) {
    for(let i=0;i<=100;i++)for(let j=0;j<180;j++){
      const p=reefRockPoint(i/100,j*Math.PI*2/180,variant)
      assert(Math.hypot(p.x,p.y,p.z)<=1.45,`rock surface exceeds collision sphere: ${JSON.stringify(p)}`);samples++
    }
    for(const large of [false,true]) {
      const patches=rockColonies(variant,large)
      assert.equal(patches.length,large?7:4)
      for(const p of patches){assert(Math.hypot(Math.hypot(p.x,p.z)+p.radius,Math.max(Math.abs(p.y),Math.abs(p.y+p.height)))<=1.400001);assert(p.height>.1&&p.radius>.1)}
    }
  }
  const world=generateWorld()
  world.rocks.forEach(([x,z,r],i)=>{const n=rockColonies(i%9,r>=2.6).length;colonies+=n;if(Math.abs(x)<=22&&Math.abs(z)<=22)visible+=n})
  let seed=9187;const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const patches=habitatLayout(world.rocks,world.litter,90,{x:0,z:2.6},{x:-3.8,z:2.6},rng)
  assert(patches.filter(p=>p.kind==='kelp').every(p=>p.height>=4.8&&p.height<=7.2))
  assert(patches.filter(p=>p.kind==='grass').every(p=>p.height>=1&&p.height<=1.65))
  for(const name of ['reef','ocean']){
    const source=fs.readFileSync(path.join(root,'src',name+'.ts'),'utf8')
    const result=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},reportDiagnostics:true})
    assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
  }
  console.log(`PASS ${samples} rock-surface samples, attached colony bounds, ${colonies} rock-mounted colonies (${visible} central), taller vegetation and TypeScript syntax`)
}finally{fs.rmSync(out,{recursive:true,force:true})}
