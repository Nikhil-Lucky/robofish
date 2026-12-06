const fs = require('fs')
const path = require('path')

const ocean = fs.readFileSync(path.join(process.cwd(), 'src', 'ocean.ts'), 'utf8')
const reef = fs.readFileSync(path.join(process.cwd(), 'src', 'reef.ts'), 'utf8')

const requiredOcean = [
  'function plantPatch',
  "type: 'meadow' | 'rock' | 'background'",
  'function nearRock',
  'group.userData.swayStrength',
  'Dense foreground and mid-ground meadows.',
]
for (const token of requiredOcean) {
  if (!ocean.includes(token)) throw new Error(`Missing expected ocean change: ${token}`)
}

const requiredReef = [
  '0x517b58',
  '0x8c945d',
  'const leaves = 8 + Math.floor(random() * 6)',
]
for (const token of requiredReef) {
  if (!reef.includes(token)) throw new Error(`Missing expected reef change: ${token}`)
}

console.log('PASS natural vegetation placement, richer palettes and varied sway are present')
