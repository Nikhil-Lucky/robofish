const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const out = fs.mkdtempSync(path.join(os.tmpdir(),'robofish-environments-'))
try {
  const modules = ['power','collection','navigation','verticalRoute','worldLayout','missionReport','dockMechanism','currents','environments','waterQuality','vegetationLayout']
  const isolated=path.join(out,'source');fs.mkdirSync(isolated);for(const file of fs.readdirSync(path.join(__dirname,'..','src')).filter(n=>n.endsWith('.ts')))fs.copyFileSync(path.join(__dirname,'..','src',file),path.join(isolated,file));
  execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2022','--module','node16','--moduleResolution','node16','--outDir',out,'--rootDir',isolated,'--noEmitOnError',...modules.map(name=>path.join(isolated,name+'.ts'))],{cwd:isolated,stdio:'inherit'})
  const load = n=>require(path.join(out,n+'.js'))
  const {PowerManager,DOCK}=load('power'); const {Collector,STORAGE_CAPACITY}=load('collection')
  const {Navigator,segmentSafe}=load('navigation');const {generateWorld}=load('worldLayout');const {createMissionReport,missionCsv}=load('missionReport')
  const {DockMechanism,RISER,RISER_HEIGHTS,RISER_BASE_Y,RISER_OUTLET_Y,WATER_SURFACE_Y,cargoTransfer}=load('dockMechanism')
  assert.equal(WATER_SURFACE_Y,12);assert(RISER_BASE_Y<WATER_SURFACE_Y);assert(RISER_OUTLET_Y>=WATER_SURFACE_Y+5);assert(RISER_HEIGHTS.at(-1)>=RISER_OUTLET_Y-.5);
  const samples=Array.from({length:100},(_,i)=>cargoTransfer(0,1,i*.0048)).filter(Boolean);
  assert(samples.some(p=>p.y<WATER_SURFACE_Y));assert(samples.some(p=>p.y>WATER_SURFACE_Y));assert(samples.at(-1).y>WATER_SURFACE_Y+4);
  assert(samples.every(p=>p.y<=RISER_OUTLET_Y));
  console.log('PASS extended riser and waste path cross the waterline and reach the above-water outlet');
  const {waterCurrent,propulsionFactor,driftWaste,MAX_DRIFT}=load('currents')
  const flow=waterCurrent(0,100);assert(flow.speed>0);assert.equal(waterCurrent(0,0).speed,0);assert.notEqual(waterCurrent(0,100).heading,waterCurrent(30,100).heading)
  const theta=Math.atan2(flow.x,flow.z);assert(propulsionFactor(flow,theta)>propulsionFactor(flow,theta+Math.PI));assert.equal(propulsionFactor(waterCurrent(0,0),0),1)
  let light={x:0,z:0},heavy={x:0,z:0};const anchor={x:0,z:0}
  for(let i=0;i<400;i++){light=driftWaste(light,anchor,2,flow,.05,[]);heavy=driftWaste(heavy,anchor,3,flow,.05,[])}
  assert(Math.hypot(light.x,light.z)<=MAX_DRIFT+1e-9);assert(Math.hypot(light.x,light.z)>Math.hypot(heavy.x,heavy.z));assert.deepEqual(driftWaste(anchor,anchor,2,flow,0,[]),anchor)
  const barrier={x:flow.x*.1,z:flow.z*.1,radius:.03};let point=anchor;for(let i=0;i<100;i++){const next=driftWaste(point,anchor,2,flow,.05,[barrier]);assert(segmentSafe(point,next,[barrier]));point=next}
  console.log('PASS flow variation, zero current, bounded type-dependent drift, obstacle protection and propulsion resistance')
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
  const {environments,environmentIds}=load('environments');const {sampleWater}=load('waterQuality');
  const {habitatLayout}=load('vegetationLayout');const layouts=new Set();
  for(const environment of environmentIds) {
  const profile=environments[environment];
  const world=generateWorld(environment),rocks=world.rocks.map(([x,z,r])=>({x,z,radius:r*1.45}))
  const config={cruiseY:2.8,minY:2.5,maxY:9.5,obstacles:world.rocks.map(([x,z,r])=>({x,y:r*.48,z,radius:r*1.45+2.5+.08}))}
  const barriers=world.rocks.map(([x,z,r])=>({x,z,radius:Math.sqrt(Math.max(0,(r*1.45+2.5)**2-(2.8-r*.48)**2))+.12}))
  rocks.push({x:RISER.x,z:RISER.z,radius:RISER.radius});barriers.push({x:RISER.x,z:RISER.z,radius:RISER.radius+2.5+.12});for(const y of RISER_HEIGHTS)config.obstacles.push({x:RISER.x,y,z:RISER.z,radius:RISER.radius+2.5+.08});
  assert.equal(world.rocks.length,36);assert.equal(world.litter.length,48);
  assert.deepEqual(world,generateWorld(environment));layouts.add(JSON.stringify(world.litter));
  assert.deepEqual(world.rocks,generateWorld().rocks);
  assert(world.litter.every(([x,z])=>Math.hypot(x-DOCK.x,z-DOCK.z)>=3.8));
  assert(world.litter.every(([x,z])=>Math.hypot(x-RISER.x,z-RISER.z)>RISER.radius+1));
  let seed=9187;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const habitat=habitatLayout(world.rocks,world.litter,90,DOCK,RISER,rng,environment);
  assert(habitat.length>100);assert(habitat.some(p=>p.kind==='grass'));
  if(environment!=='ocean')assert(habitat.every(p=>['grass','leaf'].includes(p.kind)));
  const reading=sampleWater({environment,x:0,z:0,depth:9.2,visibility:profile.visibility,seconds:0});
  assert.equal(reading.ph,profile.ph);assert(Number.isFinite(reading.oxygen));
  console.log(`PASS ${profile.label} habitat (${habitat.length} formations), unique debris layout and synthetic readings`);
  const baseDebris=world.litter.map(([x,z,k],id)=>({x,z,id,label:['Plastic bottle','Can','Plastic bag','Tire fragment','Food container','Fishing net'][k]}))
  for(const strength of [profile.current]) for(const assisted of [false,true]) {
    const debris=baseDebris.map(d=>({...d}));const driftBarriers=[...rocks.map(o=>({...o,radius:o.radius+3.1})),{x:DOCK.x,z:DOCK.z,radius:3.4}];let movedWaste=false;
    const nav=new Navigator(barriers,rocks,debris,config), col=new Collector(STORAGE_CAPACITY), pm=new PowerManager();nav.setVisionAssisted(assisted);const mechanism=new DockMechanism()
    let pos={...DOCK}, heading=Math.PI/2, cycles=0, minCharge=100, reasons=new Set(), states=new Set()
    for(let i=0;i<450000;i++) {
      const before=pos;let turning=false;let service=false
      const current=waterCurrent(i*dt,strength),travelDt=dt*propulsionFactor(current,heading)
      for(const item of debris){if(col.has(item.id)||col.active?.id===item.id)continue;const next=driftWaste(item,baseDebris[item.id],world.litter[item.id][2],current,dt,driftBarriers);assert(Math.hypot(next.x-baseDebris[item.id].x,next.z-baseDebris[item.id].z)<=MAX_DRIFT+1e-8);if(next.x!==item.x||next.z!==item.z)movedWaste=true;Object.assign(item,next)}
      if(pm.operating&&!col.active){const reason=col.snapshot().collected.length===debris.length?'Mission complete':pm.low?'Low battery':col.full?'Storage full':null;if(reason){nav.interrupt();assert(pm.request(reason,nav.routeTo(pos,DOCK)));reasons.add(reason)}}
      const attachment=mechanism.update(dt,pm.atDock,heading);if(pm.atDock)heading=attachment.heading;
      if(pm.servicing){service=true;assert(Math.hypot(pos.x-DOCK.x,pos.y-DOCK.y,pos.z-DOCK.z)<.04);if(attachment.locked)pm.service(dt,col.onboardCount,()=>col.unload(),col.snapshot().collected.length<debris.length);if(pm.operating){cycles++;nav.interrupt()}}
      else if(attachment.latch>0){}
      else if(col.active){const d=col.advance(dt);if(d)nav.recordCollection(d)}
      else if(pm.returning||pm.operating){const a=pm.returning?pm.update(pos,heading,travelDt):nav.update(pos,heading,travelDt,profile.visibility);turning=Math.abs(a.heading-heading)>.00001;heading=a.heading;pos={x:pos.x+Math.sin(heading)*a.speed*travelDt,y:pos.y+(a.verticalSpeed??0)*travelDt,z:pos.z+Math.cos(heading)*a.speed*travelDt};nav.addDistance(Math.hypot(pos.x-before.x,pos.y-before.y,pos.z-before.z));if(a.pickup){assert(Math.hypot(pos.x-a.pickup.x,pos.z-a.pickup.z)<=3.25);assert(segmentSafe(pos,a.pickup,rocks));assert(col.begin(a.pickup))}}
      assert(config.obstacles.every(o=>Math.hypot(pos.x-o.x,pos.y-o.y,pos.z-o.z)>=o.radius-.08-1e-6));assert(pos.y>=2.5-1e-8&&pos.y<=9.5+1e-8)
      if(!service)pm.consume(dt,Math.hypot(pos.x-before.x,pos.y-before.y,pos.z-before.z),true,assisted,Boolean(col.active),turning)
      const s=pm.snapshot(pos), c=col.snapshot();states.add(s.state);minCharge=Math.min(minCharge,s.percent);assert(c.onboard<=STORAGE_CAPACITY);assert.equal(c.collected.length,c.onboard+c.unloaded);assert(!['Battery depleted','Dock route blocked'].includes(s.state),JSON.stringify(s));if(s.ready&&s.reason==='Mission complete')break
    }
    const c=col.snapshot(),s=pm.snapshot(pos);assert(movedWaste);assert.equal(c.collected.length,48);assert.equal(c.unloaded,48);assert.equal(c.onboard,0);assert.equal(s.percent,100);assert.equal(s.state,'Docked');assert(s.ready);assert(!pm.resume());assert(cycles>=3);assert(states.has('Unloading')&&states.has('Charging'))
    const report=createMissionReport({total:48,running:false,mode:'auto',visionNavigation:assisted,environment,visibility:profile.visibility,status:s.state,depth:9.2,stops:0,power:s,collection:c},'2026-12-06T00:00:00Z');assert.equal(report.unloadedWaste,48);assert.equal(report.onboardWaste,0);assert.equal(report.dockVisits,s.dockVisits);assert(missionCsv(report).includes('unloaded_count'));assert.equal(report.waterEnvironment,profile.label);assert(missionCsv(report).includes(profile.label))
    console.log(`PASS ${profile.label} current ${strength}% ${assisted?'YOLO-assisted sensor fallback':'Sensor-guided'}: 48/48 collected and unloaded, ${s.dockVisits} dock visits, ${cycles} automatic resumptions, final 100% charge, minimum ${minCharge.toFixed(1)}%; reasons: ${[...reasons].join(', ')}`)
  }
  }
  assert.equal(layouts.size,3);
} finally {fs.rmSync(out,{recursive:true,force:true})}
