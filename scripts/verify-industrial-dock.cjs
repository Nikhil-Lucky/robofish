const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const out = fs.mkdtempSync(path.join(os.tmpdir(),'robofish-industrial-dock-'))
try {
  const modules = ['power','collection','navigation','verticalRoute','worldLayout','missionReport','dockMechanism']
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'), ...(Number(require('typescript').versionMajorMinor.split('.')[0]) >= 6 ? ['--ignoreConfig', '--moduleResolution', 'bundler', '--rootDir', path.resolve(__dirname, '../src')] : []),'--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--outDir',out,'--noEmitOnError',...modules.map(name=>path.join(__dirname,'..','src',name+'.ts'))],{stdio:'inherit'})
  const load = n=>require(path.join(out,n+'.js'))
  const {PowerManager,DOCK}=load('power'); const {Collector,STORAGE_CAPACITY}=load('collection')
  const {Navigator,segmentSafe}=load('navigation');const {generateWorld}=load('worldLayout');const {createMissionReport,missionCsv}=load('missionReport')
  const {DockMechanism,RISER,RISER_HEIGHTS,RISER_BASE_Y,RISER_OUTLET_Y,WATER_SURFACE_Y,cargoTransfer}=load('dockMechanism')
  assert.equal(WATER_SURFACE_Y,12);assert(RISER_BASE_Y<WATER_SURFACE_Y);assert(RISER_OUTLET_Y>=WATER_SURFACE_Y+5);assert(RISER_HEIGHTS.at(-1)>=RISER_OUTLET_Y-.5);
  const samples=Array.from({length:100},(_,i)=>cargoTransfer(0,1,i*.0048)).filter(Boolean);
  assert(samples.some(p=>p.y<WATER_SURFACE_Y));assert(samples.some(p=>p.y>WATER_SURFACE_Y));assert(samples.at(-1).y>WATER_SURFACE_Y+4);
  assert(samples.every(p=>p.y<=RISER_OUTLET_Y));
  console.log('PASS extended riser and waste path cross the waterline and reach the above-water outlet');
  const dt=.05
  const latch=new DockMechanism();let angle=Math.PI;let frame;
  for(let i=0;i<100;i++){frame=latch.update(dt,true,angle);angle=frame.heading;if(frame.locked)break}
  assert(frame.locked);assert(Math.abs(Math.sin(angle))<1e-6);assert.equal(latch.update(0,false,angle).latch,1);assert(!latch.update(dt,false,angle).locked);for(let i=0;i<20;i++)frame=latch.update(dt,false,angle);assert.equal(frame.latch,0);latch.reset();
  for(let i=0;i<12;i++){assert.equal(cargoTransfer(i,12,-.1),null);assert.equal(cargoTransfer(i,12,1),null);const start=.52*i/11;const first=cargoTransfer(i,12,start+.00001),last=cargoTransfer(i,12,start+.47999);assert(first&&last);assert(Math.abs(first.x-DOCK.x)<.01);assert(last.y>RISER_OUTLET_Y-.02);assert(Math.abs(last.x-RISER.x)<.01)}
  console.log('PASS cradle alignment, latch, paused release, staggered cargo travel to surface')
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
  rocks.push({x:RISER.x,z:RISER.z,radius:RISER.radius});barriers.push({x:RISER.x,z:RISER.z,radius:RISER.radius+2.5+.12});for(const y of RISER_HEIGHTS)config.obstacles.push({x:RISER.x,y,z:RISER.z,radius:RISER.radius+2.5+.08});
  const debris=world.litter.map(([x,z,k],id)=>({x,z,id,label:['Plastic bottle','Can','Plastic bag','Tire fragment','Food container','Fishing net'][k]}))
  for(const assisted of [false,true]) {
    const nav=new Navigator(barriers,rocks,debris,config), col=new Collector(STORAGE_CAPACITY), pm=new PowerManager();nav.setVisionAssisted(assisted);const mechanism=new DockMechanism()
    let pos={...DOCK}, heading=Math.PI/2, cycles=0, minCharge=100, reasons=new Set(), states=new Set()
    for(let i=0;i<450000;i++) {
      const before=pos;let turning=false;let service=false
      if(pm.operating&&!col.active){const reason=col.snapshot().collected.length===debris.length?'Mission complete':pm.low?'Low battery':col.full?'Storage full':null;if(reason){nav.interrupt();assert(pm.request(reason,nav.routeTo(pos,DOCK)));reasons.add(reason)}}
      const attachment=mechanism.update(dt,pm.atDock,heading);if(pm.atDock)heading=attachment.heading;
      if(pm.servicing){service=true;assert(Math.hypot(pos.x-DOCK.x,pos.y-DOCK.y,pos.z-DOCK.z)<.04);if(attachment.locked)pm.service(dt,col.onboardCount,()=>col.unload(),col.snapshot().collected.length<debris.length);if(pm.operating){cycles++;nav.interrupt()}}
      else if(attachment.latch>0){}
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
