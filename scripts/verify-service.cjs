const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const out = fs.mkdtempSync(path.join(os.tmpdir(),'robofish-service-'))
try {
  const modules = ['power','collection','navigation','verticalRoute','worldLayout','missionReport']
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'), ...(Number(require('typescript').versionMajorMinor.split('.')[0]) >= 6 ? ['--ignoreConfig', '--moduleResolution', 'bundler', '--rootDir', path.resolve(__dirname, '../src')] : []),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',...modules.map(name=>path.join(__dirname,'..','src',name+'.ts'))],{stdio:'inherit'})
  const load = n=>require(path.join(out,n+'.js'))
  const {PowerManager,DOCK}=load('power'); const {Collector,STORAGE_CAPACITY}=load('collection')
  const {Navigator,segmentSafe}=load('navigation');const {generateWorld}=load('worldLayout');const {createMissionReport,missionCsv}=load('missionReport')
  const dt=.05
  const cargo=new Collector(1), pwr=new PowerManager(), item={x:0,z:1,id:1,label:'Bottle'}
  assert(cargo.begin(item));assert(cargo.advance(3));assert(cargo.full);assert(!cargo.begin({...item,id:2}));assert(pwr.request('Manual request',[]));pwr.update(DOCK,0,dt)
  pwr.service(1,cargo.onboardCount,()=>cargo.unload(),true);assert.equal(pwr.snapshot(DOCK).state,'Unloading');assert.equal(cargo.onboardCount,1)
  pwr.service(0,cargo.onboardCount,()=>cargo.unload(),true);assert.equal(cargo.onboardCount,1);assert(!pwr.resume())
  pwr.service(2,cargo.onboardCount,()=>cargo.unload(),true);assert.equal(cargo.onboardCount,0);assert.equal(cargo.snapshot().unloaded,1);assert(cargo.has(1));assert(!cargo.begin(item));pwr.service(dt,0,()=>cargo.unload(),true);assert(pwr.snapshot(DOCK).ready);assert(!pwr.operating);assert(pwr.resume());assert(pwr.operating)
  cargo.reset();pwr.reset();assert.equal(cargo.snapshot().unloaded,0);assert.equal(pwr.snapshot(DOCK).dockVisits,0)
  pwr.consume(0,2000,false,false,false,false);assert(pwr.low);assert(pwr.request('Low battery',[]));pwr.update(DOCK,0,dt);pwr.service(dt,0,()=>{throw Error('No cargo')},true);assert.equal(pwr.snapshot(DOCK).state,'Charging');assert(!pwr.resume());for(let i=0;i<300&&pwr.servicing;i++)pwr.service(dt,0,()=>0,true);assert(pwr.operating);assert.equal(pwr.snapshot(DOCK).percent,100)
  console.log('PASS storage limits, unload deduplication, manual hold/resume, low-battery charging, reset and zero-dt service')
  const world=generateWorld(),rocks=world.rocks.map(([x,z,r])=>({x,z,radius:r*1.45}))
  const config={cruiseY:2.8,minY:2.5,maxY:9.5,obstacles:world.rocks.map(([x,z,r])=>({x,y:r*.48,z,radius:r*1.45+2.5+.08}))}
  const barriers=world.rocks.map(([x,z,r])=>({x,z,radius:Math.sqrt(Math.max(0,(r*1.45+2.5)**2-(2.8-r*.48)**2))+.12}))
  const debris=world.litter.map(([x,z,k],id)=>({x,z,id,label:['Plastic bottle','Can','Plastic bag','Tire fragment','Food container','Fishing net'][k]}))
  for(const assisted of [false,true]) {
    const nav=new Navigator(barriers,rocks,debris,config), col=new Collector(STORAGE_CAPACITY), pm=new PowerManager();nav.setVisionAssisted(assisted)
    let pos={...DOCK}, heading=Math.PI/2, cycles=0, minCharge=100, reasons=new Set(), states=new Set()
    for(let i=0;i<450000;i++) {
      const before=pos;let turning=false;let service=false
      if(pm.operating&&!col.active){const reason=col.snapshot().collected.length===debris.length?'Mission complete':pm.low?'Low battery':col.full?'Storage full':null;if(reason){nav.interrupt();assert(pm.request(reason,nav.routeTo(pos,DOCK)));reasons.add(reason)}}
      if(pm.servicing){service=true;assert(Math.hypot(pos.x-DOCK.x,pos.y-DOCK.y,pos.z-DOCK.z)<.04);pm.service(dt,col.onboardCount,()=>col.unload(),col.snapshot().collected.length<debris.length);if(pm.operating){cycles++;nav.interrupt()}}
      else if(col.active){const d=col.advance(dt);if(d)nav.recordCollection(d)}
      else if(pm.returning||pm.operating){const a=pm.returning?pm.update(pos,heading,dt):nav.update(pos,heading,dt,85);turning=Math.abs(a.heading-heading)>.00001;heading=a.heading;pos={x:pos.x+Math.sin(heading)*a.speed*dt,y:pos.y+(a.verticalSpeed??0)*dt,z:pos.z+Math.cos(heading)*a.speed*dt};nav.addDistance(Math.hypot(pos.x-before.x,pos.y-before.y,pos.z-before.z));if(a.pickup){assert(segmentSafe(pos,a.pickup,rocks));assert(col.begin(a.pickup))}}
      assert(config.obstacles.every(o=>Math.hypot(pos.x-o.x,pos.y-o.y,pos.z-o.z)>=o.radius-.08-1e-6));assert(pos.y>=2.5-1e-8&&pos.y<=9.5+1e-8)
      if(!service)pm.consume(dt,Math.hypot(pos.x-before.x,pos.y-before.y,pos.z-before.z),true,assisted,Boolean(col.active),turning)
      const s=pm.snapshot(pos), c=col.snapshot();states.add(s.state);minCharge=Math.min(minCharge,s.percent);assert(c.onboard<=STORAGE_CAPACITY);assert.equal(c.collected.length,c.onboard+c.unloaded);assert(!['Battery depleted','Dock route blocked'].includes(s.state),JSON.stringify(s));if(s.ready&&s.reason==='Mission complete')break
    }
    const c=col.snapshot(),s=pm.snapshot(pos);assert.equal(c.collected.length,48);assert.equal(c.unloaded,48);assert.equal(c.onboard,0);assert.equal(s.percent,100);assert.equal(s.state,'Docked');assert(s.ready);assert(!pm.resume());assert(cycles>=3);assert(states.has('Unloading')&&states.has('Charging'))
    const report=createMissionReport({total:48,running:false,mode:'auto',visionNavigation:assisted,visibility:85,status:s.state,depth:9.2,stops:0,power:s,collection:c},'2026-12-06T00:00:00Z');assert.equal(report.unloadedWaste,48);assert.equal(report.onboardWaste,0);assert.equal(report.dockVisits,s.dockVisits);assert(missionCsv(report).includes('unloaded_count'))
    console.log(`PASS ${assisted?'YOLO-assisted sensor fallback':'Sensor-guided'}: 48/48 collected and unloaded, ${s.dockVisits} dock visits, ${cycles} automatic resumptions, final 100% charge, minimum ${minCharge.toFixed(1)}%; reasons: ${[...reasons].join(', ')}`)
  }
} finally {fs.rmSync(out,{recursive:true,force:true})}
