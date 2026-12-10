const path = require('node:path')
const { spawnSync } = require('node:child_process')
const root = path.resolve(__dirname,'..')
// The Update 24 text-token check is obsolete after the reef redesign; the
// current reef realism, rock geometry and lighting suites supersede it.
const suites = [
  'stability','prototype','vertical','joystick-vision','power','service',
  'pollution','industrial-dock','currents','marine','marine-model','ambient-marine',
  'large-marine','marine-swimming','threat','defence','reef-realism','rock-reef','reef-lighting','environments','render-budget','replay','statistics','dashboard',
]
let passed = 0
for (const name of suites) {
  console.log(`\n--- ${name} ---`)
  const result = spawnSync(process.execPath,[path.join(__dirname,`verify-${name}.cjs`)],{cwd:root,stdio:'inherit'})
  if(result.error || result.status !== 0) {
    console.error(`FAILED: ${name} (${passed}/${suites.length} passed)`,result.error || '')
    process.exit(1)
  }
  passed++
}
console.log(`\nPASS ${passed}/${suites.length} current standalone suites. Browser rendering, real inference and device testing are separate.`)
