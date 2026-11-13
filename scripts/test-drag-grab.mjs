// A drag must press where the tester pressed. The recorder already captures the grab point
// (x, y from the element's top-left) for every drag — replay threw it away and always pressed
// the element's CENTRE, so a map box-select drawn in the corner replayed from the middle of the
// canvas. Blank x/y (a hand-written step) must still press the centre.
// Run: node scripts/test-drag-grab.mjs
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bundleCore } from './bundle-core.mjs'

const dir = join(tmpdir(), 'pdr-drag-test')
mkdirSync(dir, { recursive: true })
const { generateScript } = await bundleCore(['scriptGenerator.js'])

// #map stands in for the map canvas: 600x400, offset from the page corner so a bug that uses
// page coordinates instead of element-relative ones shows up. mouseup is on document because a
// drag often ends outside the element.
const fixture = join(dir, 'fixture.html')
writeFileSync(fixture, `<!doctype html><title>Drag</title>
<body style="margin:0">
<div id="map" style="position:absolute;left:50px;top:40px;width:600px;height:400px;background:#def"></div>
<input id="out" value="" style="position:absolute;top:460px">
<script>
  var m = document.getElementById('map'), out = document.getElementById('out'), r = null
  m.addEventListener('mousedown', function (e) {
    r = m.getBoundingClientRect()
    out.value = 'down:' + Math.round(e.clientX - r.left) + ',' + Math.round(e.clientY - r.top)
  })
  document.addEventListener('mouseup', function (e) {
    if (!r) return
    out.value += ' up:' + Math.round(e.clientX - r.left) + ',' + Math.round(e.clientY - r.top)
    r = null
  })
</script>`)

let id = 0
const step = (action, label, params) => ({ id: ++id, action, label, params, sort_order: id })
const steps = [
  step('navigate', 'open', { url: pathToFileURL(fixture).href }),
  // Recorded in the top-left quarter of the map and dragged down-right — nowhere near the centre.
  step('dragByOffset', 'D1', { selector: '#map', x: 120, y: 60, dx: 100, dy: 80 }),
  step('assertValue', 'D2', { selector: '#out', value: 'down:120,60 up:220,140' }),
  // Blank grab point: the old centre press, still the right default for a hand-written step.
  step('dragByOffset', 'D3', { selector: '#map', dx: -40, dy: -30 }),
  step('assertValue', 'D4', { selector: '#out', value: 'down:300,200 up:260,170' }),
  // A grab point past the element's edge (window smaller at replay) is clamped inside it,
  // never pressed outside where it would hit another element or the chrome.
  step('dragByOffset', 'D5', { selector: '#map', x: 9999, y: 9999, dx: 10, dy: 10 }),
  step('assertValue', 'D6', { selector: '#out', value: 'down:599,399 up:609,409' })
]

const script = generateScript({
  profile: { browser: 'chromium', headless: true, timeout: 10000, base_url: '' },
  scenarios: [{ id: 's1', name: 'drag', steps }],
  settings: { settle_before_action: '0', record_video: '0' },
  outputDir: dir
})
const scriptPath = join(dir, 'run.js')
writeFileSync(scriptPath, script, 'utf-8')

const nodeModules = resolve(import.meta.dirname, '..', 'node_modules')
const proc = spawn(process.execPath, [scriptPath], {
  cwd: dir,
  env: { ...process.env, NODE_PATH: process.env.NODE_PATH ? `${nodeModules};${process.env.NODE_PATH}` : nodeModules }
})
const results = {}
let stderr = '', buf = ''
proc.stdout.on('data', (c) => {
  buf += c.toString()
  const lines = buf.split('\n')
  buf = lines.pop()
  for (const line of lines.filter(Boolean)) {
    try { const m = JSON.parse(line); if (m.type === 'step') results[m.label] = m } catch { /* chatter */ }
  }
})
proc.stderr.on('data', (c) => { stderr += c.toString() })
await new Promise((done) => proc.on('close', done))

const got = (l) => results[l] || assert.fail(`step ${l} never reported — got ${Object.keys(results)}\n${stderr}`)
assert.equal(got('D2').status, 'passed', `the press must land on the recorded grab point — ${got('D2').error}`)
assert.equal(got('D4').status, 'passed', `a blank grab point must still press the centre — ${got('D4').error}`)
assert.equal(got('D6').status, 'passed', `an out-of-range grab point must clamp inside the element — ${got('D6').error}`)

console.log('ok — drag presses where the tester pressed')
