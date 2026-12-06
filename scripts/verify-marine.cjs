const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const out = fs.mkdtempSync(path.join(os.tmpdir(),'robofish-marine-'))
try {
  const modules = ['marineSafety','collection','navigation','verticalRoute']
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'), ...(Number(require('typescript').versionMajorMinor.split('.')[0]) >= 6 ? ['--ignoreConfig', '--moduleResolution', 'bundler', '--rootDir', path.resolve(__dirname, '../src')] : []),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',...modules.map(name=>path.join(__dirname,'..','src',name+'.ts'))],{stdio:'inherit'})
  const {marineMovementSafe,marinePickupSafe,marineSnapshot,nearestOnSegment,MARINE_RADIUS} = require(path.join(out,'marineSafety.js'))
  const {Collector}=require(path.join(out,'collection.js'))
  const point=(x,y=0,z=0)=>({x,y,z})
  assert.equal(MARINE_RADIUS,3.6)
  assert(!marineMovementSafe(point(-5),point(5),[point(0)]),'crossing a fish must stop even when endpoints are safe')
  assert(marineMovementSafe(point(-5,4),point(5,4),[point(0)]),'vertical clearance permits crossing')
  assert(!marineMovementSafe(point(3),point(2.9),[point(0)]),'approaching from inside buffer is forbidden')
  assert(marineMovementSafe(point(3),point(3.1),[point(0)]),'retreat is permitted inside buffer')
  assert(!marineMovementSafe(point(3),point(-4),[point(0)]),'retreat cannot cross through fish')
  assert(marineMovementSafe(point(4),point(5),[point(0),point(30)]))
  assert(!marinePickupSafe(point(0),point(4),[point(4,0,1)]),'fish beside arm tip blocks pickup')
  assert(!marinePickupSafe(point(0),point(4),[point(0,3)]),'fish above hull blocks pickup')
  assert(marinePickupSafe(point(0),point(4),[point(4,0,2)]))
  assert.deepEqual(nearestOnSegment(point(0),point(4),point(2,3)),point(2))
  assert.deepEqual(marineSnapshot(point(0),[point(5),point(8),point(14)],2,true),{nearby:2,nearest:5,holds:2,waiting:true})
  assert.equal(marineSnapshot(point(0),[],0,false).nearest,null)
  console.log('PASS 3D swept clearance, retreat, arm corridor, proximity telemetry')
  const cargo=new Collector(12), waste={id:0,x:4,z:0,label:'Bottle'}
  assert(cargo.begin(waste));assert.equal(cargo.advance(1.5),null);assert(cargo.progress>.45)
  assert.equal(cargo.cancel('Collection stopped for marine life').id,0)
  assert.equal(cargo.active,null);assert.equal(cargo.onboardCount,0);assert(!cargo.has(0));assert.equal(cargo.snapshot().collected.length,0)
  assert(cargo.begin(waste));assert.equal(cargo.advance(3).id,0);assert.equal(cargo.onboardCount,1);assert.equal(cargo.unload(),1)
  assert(!cargo.begin(waste));assert.equal(cargo.snapshot().unloaded,1)
  console.log('PASS interrupted pickup does not count waste; safe retry collects/unloads exactly once')
  let robot=point(-5), swimmer=point(0), holds=0
  for(let i=0;i<250;i++) {
    const next=point(Math.min(5,robot.x+.1))
    if(marineMovementSafe(robot,next,[swimmer]))robot=next;else holds++
    swimmer=point(swimmer.x,swimmer.y,swimmer.z+.035)
    assert(Math.hypot(robot.x-swimmer.x,robot.y-swimmer.y,robot.z-swimmer.z)>=MARINE_RADIUS-1e-8)
    if(robot.x===5)break
  }
  assert(holds>0);assert.equal(robot.x,5)
  console.log('PASS synthetic moving-fish encounter: safety hold followed by successful passage')
} finally {fs.rmSync(out,{recursive:true,force:true})}
