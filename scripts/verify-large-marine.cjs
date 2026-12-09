const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const ts=require('typescript'), root=path.resolve(__dirname,'..'), out=fs.mkdtempSync(path.join(os.tmpdir(),'rf-large-'))
try {
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...(Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',path.join(root,'src')]:[]),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',path.join(root,'src','largeMarine.ts')],{stdio:'inherit'})
  const load=n=>require(path.join(out,n+'.js'))
  const {largeSpecies,largeProfiles,largeSpawn,largePositionValid}=load('largeMarine')
  const {marineSpawn}=load('marineSpawn'), {generateWorld}=load('worldLayout'),{DOCK}=load('power')
  const {marineMovementSafe,marinePickupSafe,marineSnapshot,MARINE_RADIUS}=load('marineSafety')
  assert.deepEqual(largeSpecies('ocean'),['reef-shark','reef-shark']);assert.deepEqual(largeSpecies('river'),['catfish']);assert.deepEqual(largeSpecies('lake'),['pike'])
  let count=0
  for(const env of ['ocean','river','lake'])for(let trial=1;trial<=100;trial++) {
    let seed=trial
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const {rocks}=generateWorld(env), species=largeSpecies(env), occupied=[]
    for(let i=0;i<22-species.length;i++)occupied.push(marineSpawn(i,rocks,occupied,rng))
    for(const name of species) {
      const radius=largeProfiles[name].radius,p=largeSpawn(rocks,occupied,radius,rng)
      assert(largePositionValid(p,rocks,radius));assert(Math.hypot(p.x-DOCK.x,p.y-DOCK.y,p.z-DOCK.z)>MARINE_RADIUS+radius+2)
      assert(occupied.every(q=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>radius+(q.radius??0)+1.5));occupied.push({...p,radius});count++
    }
    assert.equal(occupied.length,22)
  }
  assert(largeProfiles['reef-shark'].scale>=1.8);assert(largeProfiles.catfish.scale>=1.4);assert(largeProfiles.pike.scale>=1.4)
  const point=(x,y=0,z=0)=>({x,y,z}), shark={...point(0),radius:2.8}
  assert(!marineMovementSafe(point(-10,5),point(10,5),[shark]));assert(marineMovementSafe(point(-10,7),point(10,7),[shark]));assert(marineMovementSafe(point(5),point(5.1),[shark]));assert(!marineMovementSafe(point(5),point(4.9),[shark]));assert(!marinePickupSafe(point(7),point(3),[shark]));assert(marinePickupSafe(point(8),point(7),[shark]));assert.equal(marineSnapshot(point(7),[shark],0,false).nearby,1)
  const source=n=>fs.readFileSync(path.join(root,'src',n),'utf8')
  assert.match(source('marine.ts'),/createLargeMarine\(species\)/);assert.match(source('marine.ts'),/radius:profile.radius/);assert.match(source('marine.ts'),/advanceMarineSwimmer\(fish.steering,p,dt,fish.speed,fish.radius,rocks,robot,random,pickup,deterrent&&fish.species==='reef-shark'\)/);assert.match(source('marineSteering.ts'),/marineMovementSafe\(a,b,\[robot\],MARINE_RADIUS\+radius\)/)
  for(const n of ['marine.ts','largeMarineModel.ts'])assert.equal(ts.transpileModule(source(n),{fileName:n,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
  console.log(`PASS ${count} large-animal spawn placements across 300 environment layouts; size-aware motion and pickup safety; model source integration and syntax`)
}finally{fs.rmSync(out,{recursive:true,force:true})}
