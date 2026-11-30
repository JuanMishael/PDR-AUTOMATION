// Smoke test for Assert Map Layer — the layer-tree check. Toggling a layer off and back on
// normally fires no request (cached tiles, identical GetMap URL), so the network log is silent on
// exactly that interaction; this assert reads the live map instead. The fixture is a hand-rolled
// duck-typed map, not real OpenLayers — `ol` isn't a dependency, and the helper only ever touches
// getLayers/getVisible/getProperties/getSource, so the fake exercises the same surface.
// Run: node scripts/test-maplayer.mjs
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bundleCore } from './bundle-core.mjs'

const dir = join(tmpdir(), 'pdr-maplayer-test')
mkdirSync(dir, { recursive: true })

const { generateScript } = await bundleCore(['scriptGenerator.js'])

// Mirrors the real app's shape: a basemap, a WMS layer nested in a group (identified by LAYERNAME
// / LAYERID / its LAYERS param), a visible layer inside a HIDDEN group, and a toggled-off layer.
// The global is deliberately not called "map" — the helper has to duck-type its way to it.
const fixture = join(dir, 'fixture.html')
writeFileSync(fixture, `<!doctype html><title>Layer state</title>
<script>
function coll(arr) { return { forEach: function (f) { arr.forEach(f) } } }
function layer(props, visible, layersParam, opacity, url) {
  return {
    getProperties: function () { return props },
    getVisible: function () { return visible },
    getOpacity: function () { return opacity == null ? 1 : opacity },
    getSource: function () {
      if (layersParam == null && url == null) return null
      return {
        getParams: function () { return { LAYERS: layersParam } },
        getUrls: function () { return url == null ? [] : [url] }
      }
    }
  }
}
function group(children, visible, minZoom, title) {
  return {
    getLayers: function () { return coll(children) },
    getVisible: function () { return visible },
    getMinZoom: function () { return minZoom == null ? -Infinity : minZoom },
    getProperties: function () { return { title: title == null ? 'a group' : title } }
  }
}
window.notAMap = { getLayers: 1, getView: 1 };
window.gisMap = {
  // A real view, because the draw rules now depend on where it sits: z10 is below the
  // minZoom 14 the 'Pole Spans' group carries, so that one is switched on and still blank.
  getView: function () { return { getZoom: function () { return 10 }, getResolution: function () { return 1000 } } },
  getLayers: function () {
    return coll([
      layer({ title: 'Basemap' }, true, null),
      group([
        layer({ LAYERNAME: 'FOC PRIMARY AERIAL', LAYERID: 1453 }, true, '1453'),
        // Switched on, in range, and painting nothing: the opacity slider is at 0.
        layer({ LAYERNAME: 'FOC SECONDARY AERIAL', LAYERID: 1454 }, true, '1454', 0)
      ], true),
      // On, opaque — but the group only draws above z14 and the view is at z10.
      group([ layer({ title: 'Pole Spans' }, true, null) ], true, 14),
      // Branch nodes named like PPGIS's tree: the tester ticks "LCP", but nothing underneath is
      // called that. One child drawing is enough for the branch; NAP has none.
      group([
        layer({ title: 'Splitter Cabinets' }, true, null),
        layer({ title: 'Port Labels' }, false, null)
      ], true, null, 'LCP'),
      group([ layer({ title: 'Drop Points' }, false, null) ], true, null, 'NAP'),
      // The real PPGIS shape: one tick lights up several ArcGIS sublayers that share an id and
      // are told apart only by a numeric LAYERS index — the service name lives in the URL.
      layer({ id: 'LAYERGROUP1' }, true, '0', 1, 'https://host.example/arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer'),
      layer({ id: 'LAYERGROUP1' }, false, '3', 1, 'https://host.example/arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer'),
      layer({ id: 'LAYERGROUP1' }, false, '4', 1, 'https://host.example/arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer'),
      // A whole service with nothing switched on, and an XYZ basemap whose {z}/{x}/{y}.png
      // template must not be mistaken for a name.
      layer({ id: 'LAYERGROUP1' }, false, '0', 1, 'https://host.example/arcgisserver/services/MMP_SPANS_V2/MapServer/WMSServer'),
      layer({ id: 'LAYERGROUP1' }, false, '1', 1, 'https://host.example/arcgisserver/services/MMP_SPANS_V2/MapServer/WMSServer'),
      layer({ title: 'OSM' }, true, null, 1, 'https://tiles.example/osm/%7Bz%7D/%7Bx%7D/%7By%7D.png'),
      group([ layer({ title: 'Under Hidden Group' }, true, null) ], false),
      layer({ title: 'Route Geom Staging', LAYERID: 1400 }, false, '1400')
    ])
  }
};
</script>`)
const pageUrl = pathToFileURL(fixture).href

let id = 0
const step = (action, label, params = {}) => ({ id: ++id, action, label, params, sort_order: id })
// Distinct query per scenario: navigate no-ops on an identical URL (that's how Run All carries a
// session across scenarios), which would skip the reload and leave the page untouched.
const go = (v) => step('navigate', 'open', { url: `${pageUrl}?v=${v}` })
const check = (label, params) => step('assertMapLayer', label, params)

// One assert per scenario — a failing assert ends its scenario, so sharing one would mask the rest.
const scenarios = [
  { id: 's1', name: 'visible layer inside a visible group', steps: [go(1), check('L1', { layer: 'FOC PRIMARY AERIAL', visible: true })] },
  { id: 's2', name: 'matched by its WMS LAYERS param', steps: [go(2), check('L2', { layer: '1453', visible: true })] },
  { id: 's3', name: 'toggled off, asserted on', steps: [go(3), check('L3', { layer: 'Route Geom Staging', visible: true })] },
  { id: 's4', name: 'toggled off, asserted off', steps: [go(4), check('L4', { layer: '1400', visible: false })] },
  { id: 's5', name: 'unknown layer lists what is there', steps: [go(5), check('L5', { layer: 'NOSUCHLAYER', visible: true })] },
  // The branch that a per-layer visible check would get wrong: the child says visible:true, but
  // its group is off, so nothing is drawn.
  { id: 's6', name: 'visible child of a hidden group', steps: [go(6), check('L6', { layer: 'Under Hidden Group', visible: true })] },
  // The three false greens the visible-only check used to wave through.
  { id: 's7', name: 'switched on at opacity 0', steps: [go(7), check('L7', { layer: 'FOC SECONDARY AERIAL', visible: true })] },
  { id: 's8', name: 'on, but the view is below the group minZoom', steps: [go(8), check('L8', { layer: 'Pole Spans', visible: true })] },
  { id: 's9', name: 'a loose name matching a drawn and an undrawn layer', steps: [go(9), check('L9', { layer: 'AERIAL', visible: true })] },
  { id: 's10', name: 'a group name, one child drawing', steps: [go(10), check('L10', { layer: 'LCP', visible: true })] },
  { id: 's11', name: 'a group name, nothing under it drawing', steps: [go(11), check('L11', { layer: 'NAP', visible: true })] },
  { id: 's12', name: 'named by its ArcGIS service URL', steps: [go(12), check('L12', { layer: 'POLE_INV1', visible: true })] },
  { id: 's13', name: 'a service with nothing switched on', steps: [go(13), check('L13', { layer: 'MMP_SPANS', visible: true })] }
]

const script = generateScript({
  profile: { browser: 'chromium', headless: true, timeout: 10000, base_url: '' },
  scenarios,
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
let stderr = ''
proc.stdout.on('data', (c) => {
  for (const line of c.toString().split('\n').filter(Boolean)) {
    try { const m = JSON.parse(line); if (m.type === 'step') results[m.label] = m } catch { /* chatter */ }
  }
})
proc.stderr.on('data', (c) => { stderr += c.toString() })
await new Promise((done) => proc.on('close', done))

const got = (l) => results[l] || assert.fail(`step ${l} never reported — got ${Object.keys(results)}\n${stderr}`)

assert.equal(got('L1').status, 'passed', `named layer in a visible group should pass — ${got('L1').error}`)
assert.equal(got('L2').status, 'passed', `a WMS LAYERS entry should identify the layer — ${got('L2').error}`)

assert.equal(got('L3').status, 'failed', 'a toggled-off layer must not pass an "is showing" check')
assert.match(got('L3').error, /switched off/, got('L3').error)

assert.equal(got('L4').status, 'passed', `asserting it is OFF should pass — ${got('L4').error}`)

assert.equal(got('L5').status, 'failed', 'an unknown layer must fail')
assert.match(got('L5').error, /not on the map/, got('L5').error)
assert.match(got('L5').error, /Layers on the map:.*Basemap/, `the error should list what IS there: ${got('L5').error}`)

assert.equal(got('L6').status, 'failed', 'a hidden GROUP must hide its children, which each still report visible:true')
assert.match(got('L6').error, /inside a group that is switched off/, got('L6').error)

// Visible-but-not-drawing: each needs its own reason, or the tester can't tell which control to touch.
assert.equal(got('L7').status, 'failed', 'opacity 0 draws nothing, so it must not pass as showing')
assert.match(got('L7').error, /fully transparent/, got('L7').error)

assert.equal(got('L8').status, 'failed', 'a view below the layer minZoom draws nothing')
assert.match(got('L8').error, /outside its zoom range/, got('L8').error)
assert.match(got('L8').error, /z14.*z10|z10.*z14/, got('L8').error)

// 'AERIAL' hits both FOC layers; one draws, one is transparent. A pass here would be the tester
// being told 'yes' about a layer we can't prove they meant.
assert.equal(got('L9').status, 'failed', 'an ambiguous name must not pass on one of several matches')
assert.match(got('L9').error, /matches 2 layers but only 1/, got('L9').error)

// A tree node is one tick, so it asks one question: did anything under it paint? Requiring every
// child would fail every branch in a real tree, where sub-layers are routinely off.
assert.equal(got('L10').status, 'passed', `a group with one drawing child should pass — ${got('L10').error}`)

assert.equal(got('L11').status, 'failed', 'a group with nothing drawing under it must fail')
assert.match(got('L11').error, /Drop Points.*switched off/s, got('L11').error)
// The branch name has to be copyable out of the failure, even though no layer is called that.
assert.match(got('L5').error, /Layers on the map:.*LCP/s, `group names belong in the list: ${got('L5').error}`)

// On ArcGIS the layer properties are useless for identity (shared id, numeric index); without
// the URL segment there is no string a tester could possibly type.
// One endpoint backs many tree nodes; a tick switches on a few. Demanding every sublayer of the
// service would fail on a perfectly healthy map.
assert.equal(got('L12').status, 'passed', `one drawing sublayer should satisfy a service name — ${got('L12').error}`)

assert.equal(got('L13').status, 'failed', 'a service with nothing switched on must fail')
assert.match(got('L13').error, /switched off/, got('L13').error)
// Two identical rows collapse into one line with a count, instead of a wall of repeats.
assert.match(got('L13').error, /\u00d72/, `repeated reasons should be counted, not listed: ${got('L13').error}`)

assert.match(got('L5').error, /POLE_INV1_GRP1_MIL1/, `the service name belongs in the list: ${got('L5').error}`)
// A tile template is not a layer name.
assert.ok(!/%7B/i.test(got('L5').error), `tile templates must stay out of the list: ${got('L5').error}`)

console.log('✅ assertMapLayer: group nesting (visible/opacity/zoom), LAYERS-param identity, on/off both ways, unknown-layer listing, ambiguous names, group nodes, ArcGIS service URLs')
