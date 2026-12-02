// Drives the real recorder listener against a live map and checks the Assert Map Layer suggestion.
//
// Why this exists: a layer tree is ordinary DOM, so nothing about clicking a checkbox says a map
// layer was switched — and the name a tester would need is usually not on the page at all. The
// recorder answers both by diffing what the map DRAWS across the click: the difference identifies
// the layer, and names it with the same identity the generated assertion matches on.
// Run: node scripts/test-rec-maplayer.mjs
import assert from 'node:assert'
import { createServer } from 'node:http'
import { chromium } from 'playwright'
import { installSelectorGen, recorderListener } from '../src/main/core/injectedScripts.js'
import { mapLayerState } from '../src/main/core/mapHelpers.js'

// The PPGIS shape: one tick lights up several ArcGIS sublayers that share an id (`LAYERGROUP1`),
// differ only by a numeric LAYERS index, and are named nowhere except the service URL.
const PAGE = `
  <input type="checkbox" id="pole"><span>Pole Inventory</span>
  <button id="zoomer">Zoom in</button>
  <button id="inert">Does nothing</button>
  <script>
    var SERVICE = 'https://host.example/arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer';
    function mk(props, url, layersParam, visible) {
      var vis = !!visible;
      return {
        getProperties: function () { return props },
        getVisible: function () { return vis },
        setVisible: function (v) { vis = v },
        getOpacity: function () { return 1 },
        getSource: function () {
          return {
            getParams: function () { return { LAYERS: layersParam } },
            getUrls: function () { return [url] }
          }
        }
      }
    }
    var base = mk({ title: 'Basemap' }, 'https://tiles.example/osm/base.png', null, true);
    var poles = [
      mk({ id: 'LAYERGROUP1' }, SERVICE, '0', false),
      mk({ id: 'LAYERGROUP1' }, SERVICE, '3', false),
      mk({ id: 'LAYERGROUP1' }, SERVICE, '4', false)
    ];
    var zoom = 12;
    window.map = {
      getLayers: function () { return { forEach: function (f) { [base].concat(poles).forEach(f) } } },
      getView: function () { return { getZoom: function () { return zoom }, getResolution: function () { return 100 } } }
    };
    document.getElementById('pole').addEventListener('click', function (e) {
      poles.forEach(function (l) { l.setVisible(e.target.checked) });
    });
    // A zoom turns the same layers on, but it also moves the view — the recorder must not read
    // that as a toggle.
    document.getElementById('zoomer').addEventListener('click', function () {
      zoom = 15; poles.forEach(function (l) { l.setVisible(true) });
    });
  </script>`

const server = createServer((_q, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(PAGE) }).listen(0)
const url = 'http://127.0.0.1:' + server.address().port + '/'

const browser = await chromium.launch({ headless: true })
const ctx = await browser.newContext()
const steps = []
await ctx.exposeBinding('__recordStep', (_s, p) => { steps.push(p) })
await ctx.exposeBinding('__recordDone', () => {})
await ctx.addInitScript(installSelectorGen)
// Exactly what src/main/ipc/recorder.js injects: the run's own reader, not a second copy.
await ctx.addInitScript({ content: 'window.__pdrLayerState = ' + mapLayerState.toString() + ';' })
await ctx.addInitScript(recorderListener)

const page = await ctx.newPage()
await page.goto(url)
await page.evaluate(() => { sessionStorage.setItem('__recArmed', '1'); sessionStorage.setItem('__recAssert', '0') })

// The suggestion lands 600ms after the click (the map has to repaint first), so each click is
// given room before the next one.
const clickAndSettle = async (sel) => { await page.click(sel); await page.waitForTimeout(1000) }
const layerSteps = () => steps.filter((s) => s.action === 'assertMapLayer')

await clickAndSettle('#pole')
assert.equal(layerSteps().length, 1, `ticking a layer should suggest one check — got ${JSON.stringify(steps)}`)
const on = layerSteps()[0]
// LAYERGROUP1 is the id of all three, so naming the layer by it would mean "all three must draw"
// — and it says nothing a tester would recognise. The service name is the usable one.
assert.equal(on.layer, 'POLE_INV1_GRP1_MIL1', `the service name identifies the toggle — got ${on.layer}`)
assert.equal(on.visible, true, 'a layer that started drawing is asserted ON')
assert.equal(on.smart, true, 'the step is a suggestion, and must carry the badge that says so')
// The click itself is still recorded — the assertion is extra, never a replacement.
assert.ok(steps.some((s) => s.action === 'click'), 'the toggle click must still be recorded')

await clickAndSettle('#pole')
assert.equal(layerSteps().length, 2, 'unticking should suggest a check too')
assert.equal(layerSteps()[1].visible, false, 'a layer that stopped drawing is asserted OFF')

// A zoom repaints the whole map: every zoom-constrained layer appears at once, and none of it is
// the toggle a tester means to check.
await clickAndSettle('#zoomer')
assert.equal(layerSteps().length, 2, `a zoom must not be read as a layer toggle — got ${JSON.stringify(layerSteps())}`)

await clickAndSettle('#inert')
assert.equal(layerSteps().length, 2, 'a click that changes nothing on the map suggests nothing')

// --- asking for the check, rather than being offered it -----------------------------------
// The automatic suggestion can only fire when a click changes what the map paints — and a
// layer that draws only at z15 changes nothing when it is ticked at z12. The tester zooms in
// first, and by then the toggle is long past, so the bar has to be able to add the check with
// no click to diff: it asks the map what it is painting and offers those names.
// (The map is left at z15 with the poles on by the zoom above.)
await page.click('#__recAssertBtn')
await page.click('#__recAssertMenu button:has-text("A map layer is drawing")')
await page.click('#__recAssertMenu button:has-text("POLE_INV1_GRP1_MIL1")')
const manual = layerSteps()[2]
assert.ok(manual, `the Assert menu must add a layer check with no toggle to diff — got ${JSON.stringify(layerSteps())}`)
assert.equal(manual.layer, 'POLE_INV1_GRP1_MIL1', 'the picked name is the one the map answers to')
assert.equal(manual.visible, true, 'picking from what IS painting asserts the layer draws')
assert.ok(!manual.smart, 'a check the tester asked for is not a suggestion — no auto badge')

await browser.close()
server.close()
console.log('✅ recorder Assert Map Layer: auto-suggest on toggle (ArcGIS naming, on/off, quiet on zoom) + manual pick from the bar')
