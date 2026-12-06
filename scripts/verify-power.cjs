const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'robofish-power-'))
try {
  for(const name of ['navigation','verticalRoute','environments', 'worldLayout','power','missionReport']) {
    const source=fs.readFileSync(path.join(__dirname,'..','src',name+'.ts'),'utf8')
    const result=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true})
    assert(!result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))
    fs.writeFileSync(path.join(out,name+'.js'),result.outputText)
  }
  const {PowerManager,DOCK,LOW_BATTERY}=require(path.join(out,'power.js'))
  const {Navigator}=require(path.join(out,'navigation.js'))
  const {segmentSafe3D}=require(path.join(out,'verticalRoute.js'))
  const {generateWorld}=require(path.join(out,'worldLayout.js'))
  const {createMissionReport,missionCsv}=require(path.join(out,'missionReport.js'))
  const world=generateWorld()
  const rocks=world.rocks.map(([x,z,r])=>({x,z,radius:r*1.45}))
  const config={cruiseY:2.8,minY:2.5,maxY:9.5,obstacles:world.rocks.map(([x,z,r])=>({x,y:r*.48,z,radius:r*1.45+2.5+.08}))}
  const barriers=world.rocks.map(([x,z,r])=>({x,z,radius:Math.sqrt(Math.max(0,(r*1.45+2.5)**2-(2.8-r*.48)**2))+.12}))
  const nav=new Navigator(barriers,rocks,[],config)
  let pm=new PowerManager();assert.equal(pm.snapshot(DOCK).percent,100)
  pm.consume(10,0,false,false,false,false);const idle=pm.snapshot(DOCK).percent
  pm.reset();pm.consume(10,20,true,true,true,true);assert(pm.snapshot(DOCK).percent<idle)
  pm.consume(0,2000,false,false,false,false);assert(pm.low);assert(pm.snapshot(DOCK).percent<=LOW_BATTERY)
  let checked=0,vertical=0
  // Starting at each dispersed debris location at the safe travel height.
  for(const [x,z] of world.litter) {
    let p={x,y:2.8,z},heading=0
    const route=nav.routeTo(p,DOCK);assert(route,'missing route')
    let prev=p;for(const q of route){const point={...q,y:q.y??2.8};assert(segmentSafe3D(prev,point,config));prev=point}
    if(route.some(q=>q.y>2.85))vertical++
    pm=new PowerManager();pm.consume(0,2000,false,false,false,false);assert(pm.low)
    assert(pm.request('Low battery',route))
    for(let i=0;i<16000&&pm.returning;i++) {
      const a=pm.update(p,heading,.05);heading=a.heading
      const q={x:p.x+Math.sin(heading)*a.speed*.05,y:p.y+a.verticalSpeed*.05,z:p.z+Math.cos(heading)*a.speed*.05}
      assert(segmentSafe3D(p,q,config));pm.consume(.05,Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),true,true,false,true);p=q
    }
    const snap=pm.snapshot(p);assert.equal(snap.state,'Docked');assert(snap.percent>0);assert(snap.distanceToDock<.04);checked++
  }
  pm=new PowerManager();assert.equal(pm.request('Manual request',null),false);assert.equal(pm.snapshot(DOCK).state,'Dock route blocked');pm.reset();assert.equal(pm.snapshot(DOCK).state,'Operating')
  assert(pm.request('Mission complete',[]));pm.update(DOCK,0,.05);assert.equal(pm.snapshot(DOCK).state,'Docked');const level=pm.snapshot(DOCK).percent;pm.consume(100,100,true,true,true,true);assert.equal(pm.snapshot(DOCK).percent,level)
  pm.reset();pm.consume(100000,0,true,true,true,true);assert.equal(pm.snapshot(DOCK).state,'Battery depleted')
  const report=createMissionReport({total:48,running:false,mode:'auto',visionNavigation:false,visibility:85,status:'Docked',depth:9.2,stops:0,power:pm.snapshot(DOCK)},'2026-12-06T00:00:00Z')
  assert.equal(report.batteryPercent,0);assert(missionCsv(report).includes('battery_percent'));assert(missionCsv(report).includes('Battery depleted'))
  console.log(`PASS ${checked}/48 safe low-battery returns (${vertical} elevated routes), battery drain, depletion, dock hold, reset and export`)
} finally {fs.rmSync(out,{recursive:true,force:true})}
