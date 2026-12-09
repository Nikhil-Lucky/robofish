const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const ts=require('typescript'),root=path.resolve(__dirname,'..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'rf-swim-'))
try {
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),...(Number(ts.versionMajorMinor.split('.')[0])>=6?['--ignoreConfig','--moduleResolution','bundler','--rootDir',path.join(root,'src')]:[]),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',path.join(root,'src','marineSteering.ts')],{stdio:'inherit'})
  const load=n=>require(path.join(out,n+'.js'))
  const {newSwimState,advanceMarineSwimmer,marinePathClear}=load('marineSteering')
  const {largeSpawn,largeProfiles,largeSpecies,largePositionValid}=load('largeMarine')
  const {marineSpawn,validMarinePosition}=load('marineSpawn')
  const {generateWorld}=load('worldLayout'),{wrapAngle}=load('navigation'),{MARINE_RADIUS}=load('marineSafety')
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
  const point=(x,y,z)=>({x,y,z})
  const robot=point(0,2.8,2.6),dt=.1
  let count=0,minimum=1e9,longestHold=0
  for(const env of ['ocean','river','lake']) {
    const {rocks}=generateWorld(env)
    for(let trial=1;trial<=5;trial++) {
      let seed=trial
      const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
      const species=largeSpecies(env),fish=[]
      for(let i=0;i<22-species.length;i++)fish.push({p:marineSpawn(i,rocks,fish.map(f=>f.p),rng),radius:0,speed:.65+rng()*.65,state:newSwimState(rng()*Math.PI*2)})
      for(const name of species){const {radius,speed}=largeProfiles[name];fish.push({p:largeSpawn(rocks,fish.map(f=>({...f.p,radius:f.radius})),radius,rng),radius,speed,state:newSwimState(rng()*Math.PI*2)})}
      for(const f of fish){let metres=0,hold=0,maxHold=0;for(let i=0;i<1200;i++) {
        const previous=f.state.heading,a=f.p
        const {position:b}=advanceMarineSwimmer(f.state,a,dt,f.speed,f.radius,rocks,robot,rng)
        assert(Math.abs(wrapAngle(f.state.heading-previous))<=(f.radius?.46:.82)*dt+1e-8,'heading must be continuous')
        assert(f.radius?largePositionValid(b,rocks,f.radius):validMarinePosition(b.x,b.y,b.z,rocks))
        if(d(a,b)>1e-8){assert(marinePathClear(a,b,rocks,f.radius));assert(d(b,robot)>=MARINE_RADIUS+f.radius-1e-8||d(b,robot)>d(a,robot));hold=0}else {hold+=dt;maxHold=Math.max(maxHold,hold)}
        metres+=d(a,b);f.p=b
      }
      assert(metres>=f.speed*120*.55,`insufficient roaming: ${env} radius ${f.radius} metres ${metres} speed ${f.speed}`)
      assert(maxHold<16,`excessive hold ${maxHold} ${env} radius ${f.radius}`)
      minimum=Math.min(minimum,metres/(f.speed*120));longestHold=Math.max(longestHold,maxHold);count++}
    }
  }
  // A blocked line of sight cannot be chosen as a straight path.
  assert(!marinePathClear(point(10,3,20),point(30,3,20),[[20,20,3]],0))
  // Robot encounter: turn and move away, without taking a shortcut through it.
  const p0=point(25,6,25),approaching=point(27,6,25),s=newSwimState(Math.PI/2);let p=p0
  s.goal=point(45,6,25)
  for(let i=0;i<150;i++){const old=p;p=advanceMarineSwimmer(s,p,dt,1.1,0,[],approaching,()=>.42).position;if(d(old,approaching)<MARINE_RADIUS)assert(d(p,approaching)>=d(old,approaching)-1e-8)}
  assert(d(p,approaching)>8,'fish should retreat after encounter')
  console.log(`PASS ${count} swimmers, 120 simulated seconds each; minimum travel ${(minimum*100).toFixed(1)}% of nominal distance; longest stop ${longestHold.toFixed(1)}s; bounded turns, terrain clearance, robot retreat`)
}finally{fs.rmSync(out,{recursive:true,force:true})}
