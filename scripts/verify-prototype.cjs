const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'robofish-verify-'))
const modules = ['navigation', 'collection', 'worldLayout', 'movement', 'vision', 'detection', 'visionNavigation', 'waterQuality', 'missionLog', 'missionReport']
const load = name => require(path.join(out, `${name}.js`))
try {
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), ...(Number(require('typescript').versionMajorMinor.split('.')[0]) >= 6 ? ['--ignoreConfig', '--moduleResolution', 'bundler', '--rootDir', path.resolve(__dirname, '../src')] : []), '--strict', '--skipLibCheck', '--target', 'ES2022', '--module', 'commonjs', '--outDir', out, '--noEmitOnError', ...modules.map(name => path.join(root, 'src', `${name}.ts`))], { cwd: root, stdio: 'inherit' })
  const { Collector } = load('collection')
  const { Navigator, safe, segmentSafe } = load('navigation')
  const { generateWorld } = load('worldLayout')
  const { movementAxes, updateHeld } = load('movement')
  const { enhancePixels, defaultVision } = load('vision')
  const { matchWaste, isFresh } = load('visionNavigation')
  const { decode, SIZE, labels } = load('detection')
  const { MissionLog } = load('missionLog')
  const { createMissionReport, missionCsv } = load('missionReport')
  const { sampleWater, appendWaterSample } = load('waterQuality')

  const world = generateWorld()
  assert.equal(world.rocks.length, 36)
  assert.equal(world.litter.length, 48)
  assert.deepEqual(world, generateWorld())
  assert.equal(new Set(world.litter.map(item => item[2])).size, 6)
  console.log('PASS: reproducible world layout (36 rocks, 48 items, six categories)')
  let keys = updateHeld([], 'forward', true)
  keys = updateHeld(keys, 'left', true)
  keys = updateHeld(keys, 'rise', true)
  assert.deepEqual(movementAxes(keys), { thrust: 2.25, turn: 1.55, vertical: 1.3 })
  assert.deepEqual(movementAxes(updateHeld(keys, 'left', false)), { thrust: 2.25, turn: 0, vertical: 1.3 })
  assert.equal(movementAxes(['forward', 'reverse']).thrust, 0)
  console.log('PASS: combined controls and independent key release')
  const pixels = new Uint8ClampedArray([30, 100, 170, 255, 40, 110, 180, 255])
  assert.deepEqual(enhancePixels(pixels, 2, 1, { ...defaultVision, strength: 0 }).pixels, pixels)
  assert.notDeepEqual(enhancePixels(pixels, 2, 1, defaultVision).pixels, pixels)
  assert.throws(() => enhancePixels(pixels, 3, 1, defaultVision))
  console.log('PASS: actual pixel processing and invalid frame rejection')
  const raw = new Float32Array([8, 16, 32].reduce((n, s) => n + (SIZE / s) ** 2, 0) * 85)
  const idx = (10 * (SIZE / 8) + 10) * 85
  raw[idx] = .5; raw[idx + 1] = .5; raw[idx + 2] = Math.log(4); raw[idx + 3] = Math.log(5); raw[idx + 4] = .9; raw[idx + 5 + labels.indexOf('bottle')] = .9
  const detections = decode(raw, SIZE, SIZE, .25)
  assert.equal(detections.length, 1)
  assert.equal(detections[0].label, 'bottle')
  const d = detections[0]
  const frame = { capturedAt: 1000, reset: 1, epoch: 2, objects: [{ id: 7, label: 'Plastic bottle', x: d.x / SIZE, y: d.y / SIZE, w: d.w / SIZE, h: d.h / SIZE }] }
  assert.equal(matchWaste([d, d], frame, SIZE, SIZE).length, 1)
  assert.equal(matchWaste([d], frame, SIZE, SIZE)[0].id, 7)
  assert(isFresh(frame, 3000, 1, 2))
  assert(!isFresh(frame, 7000, 1, 2))
  assert(!isFresh(frame, 3000, 2, 2))
  console.log('PASS: synthetic YOLO output decoding, target matching and stale-frame rejection (not inference)')

  const rocks = world.rocks.map(([x,z,r]) => ({x,z,radius:r*1.45}))
  const barriers = world.rocks.map(([x,z,r]) => ({x,z,radius:Math.sqrt(Math.max(0,(r*1.45+2.5)**2-(2.8-r*.48)**2))+.12}))
  const debris = world.litter.map(([x,z,k],id) => ({x,z,id,label:['Plastic bottle','Can','Plastic bag','Tire fragment','Food container','Fishing net'][k]}))
  const height = (x,z) => Math.sin(x*.08+Math.cos(z*.06))*.18+Math.cos(z*.12+x*.07)*.11+Math.sin(x*.7+z*.48)*.035-.24
  for (const assisted of [false, true]) {
    const nav = new Navigator(barriers, rocks, debris), collector = new Collector()
    nav.setVisionAssisted(assisted)
    let p = { x: 0, z: 2.6 }, h = Math.PI / 2
    const dt = .05
    for (let i = 0; i < 220000; i++) {
      if (collector.active) {
        const item = collector.advance(dt)
        if (item) nav.recordCollection(item)
        if (collector.snapshot().collected.length === debris.length) break
        continue
      }
      const a = nav.update(p, h, dt, 85)
      h = a.heading
      const q = { x: p.x + Math.sin(h)*a.speed*dt, z: p.z + Math.cos(h)*a.speed*dt }
      assert(safe(q, barriers)); assert(segmentSafe(p, q, barriers)); p = q; nav.addDistance(a.speed*dt)
      if (a.pickup) {
        const item = a.pickup
        assert(Math.hypot(p.x-item.x,p.z-item.z) <= 3.25)
        assert(Math.hypot(p.x-item.x,p.z-item.z,2.8-height(item.x,item.z)-.28) <= 4.8)
        assert(segmentSafe(p,item,rocks)); assert(collector.begin(item))
        assert.equal(nav.snapshot(p,h).targetSource, 'Sensor')
      }
      if (nav.snapshot(p,h).status === 'Search exhausted') break
    }
    assert.equal(collector.snapshot().collected.length, 48)
    assert.equal(nav.snapshot(p,h).inspected.length, 48)
    assert(!collector.begin(debris[0]))
    collector.reset(); assert.equal(collector.snapshot().collected.length, 0)
    console.log(`PASS: ${assisted ? 'YOLO-assisted fallback (zero detections)' : 'Sensor guided'} — 48/48 collected in logic test`)
  }
  const nav = new Navigator([], [], [{id:1,x:3,z:0,label:'Can'},{id:2,x:7,z:0,label:'Plastic bottle'}])
  nav.setVisionAssisted(true); nav.observeVision([2]); nav.update({x:0,z:0},Math.PI/2,.05,85)
  assert.equal(nav.snapshot({x:0,z:0},0).target.id, 2)
  assert.equal(nav.snapshot({x:0,z:0},0).targetSource, 'YOLO')
  console.log('PASS: AI target priority with synthetic evidence')

  const log = new MissionLog()
  let chart = []
  const make = (seconds, collected = 0) => ({...sampleWater({x:seconds/10,z:3,depth:9,visibility:85,seconds}),seconds,distanceM:seconds/10,speedMps:2,clearanceM:3,visibilityPercent:85,headingDeg:90,blocked:false,safetyStops:0,routePlans:1,located:2,collected,remaining:48-collected,mode:'auto',navigationMode:'yolo-assisted'})
  assert(sampleWater({x:0,z:0,depth:9,visibility:10,seconds:0}).turbidity > sampleWater({x:0,z:0,depth:9,visibility:100,seconds:0}).turbidity)
  for (let t=0;t<=600;t++) { assert(log.record(make(t,t>=300?1:0))); chart=appendWaterSample(chart,make(t)) }
  assert.equal(chart.length,120); assert.equal(log.snapshot().samples.length,601)
  assert(!log.record(make(600.4,1))); assert(log.record(make(600.5,1),true))
  const event={id:4,category:'Plastic bottle',seconds:300,x:3,z:2,depth:11.7,source:'YOLO'}
  assert(log.pickup(event)); assert(!log.pickup(event))
  const report=createMissionReport({total:48,running:false,mode:'auto',visionNavigation:true,visibility:85,status:'Standby',missionSeconds:600.5,missionDistance:60,depth:9,clearance:3,stops:0,collection:{collected:[{id:4,label:'Plastic bottle',x:3,z:2}],active:null,progress:0,message:'Stored'},waterSamples:chart,missionLog:log.snapshot()},'2026-12-05T00:00:00Z')
  assert.equal(report.sampleCount,602); assert.equal(report.collected,1); assert.equal(report.remaining,47); assert.equal(report.collectedItems[0].source,'YOLO'); assert.equal(report.collectedItems[0].collectedAtSeconds,300)
  assert.equal(JSON.parse(JSON.stringify(report)).missionSamples.length,602)
  const csv=missionCsv(report)
  assert.equal(csv.split('\r\n').filter(row=>row.startsWith('"sensor_sample"')).length,602)
  assert.equal(csv.split('\r\n').filter(row=>row.startsWith('"collected_item"')).length,1)
  log.reset(); assert.equal(log.snapshot().samples.length,0); assert.equal(log.snapshot().pickups.length,0)
  console.log('PASS: synthetic sensors, 602 samples, CSV/JSON, pickup deduplication and reset')
  console.log('\nStandalone regression suite passed. Browser rendering, inference and actual device tests remain separate.')
} finally {
  fs.rmSync(out, {recursive:true,force:true})
}
