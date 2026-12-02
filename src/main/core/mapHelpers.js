/**
 * Page-context helpers for GIS maps (OpenLayers). Like dragHelpers, these run INSIDE the
 * page via page.evaluate — they're stringified into the generated script and imported
 * directly by the replay path, so the two stay in lockstep.
 *
 * Why these exist: clicking a map by guessed pixel is fragile (lands in water, off-screen,
 * wrong at a different zoom). Instead we borrow the map's own projection to turn an exact
 * lat/lng into the precise pixel, then click that. Zoom is driven through the view API so it
 * zooms about the map CENTRE deterministically — not toward the cursor like a scroll wheel.
 *
 * Assumes the live map is reachable as window[mapVar] (default "map"). Works for any view
 * projection: EPSG:4326 is used as-is, EPSG:3857 (and others) go through ol.proj.fromLonLat
 * when the ol global exists, else an inline Web-Mercator transform as a last resort.
 *
 * IMPORTANT: each exported function MUST be self-contained — page.evaluate / .toString()
 * serialize only the one function, so no module-scope helpers can be referenced here.
 */

/**
 * Pin an exact lat/lng. Optionally recenters (and zooms) the view there first so the point
 * is guaranteed on-screen, then returns the precise page pixel for a real mouse click.
 * Returns { pageX, pageY, localX, localY, inView, zoom } or { error }.
 */
export async function mapPickPixel({ mapVar = 'map', lon, lat, zoom = null, recenter = true, settleMs = 3000 }) {
  const map = window[mapVar]
  if (!map || typeof map.getView !== 'function' || typeof map.getPixelFromCoordinate !== 'function') {
    return { error: `window.${mapVar} is not an OpenLayers map — the global may be named differently, or the map isn't initialised yet` }
  }
  const view = map.getView()

  // WGS84 [lon, lat] -> the view's own projection.
  const code = view.getProjection().getCode()
  let coord
  if (code === 'EPSG:4326' || code === 'CRS:84') {
    coord = [lon, lat]
  } else if (window.ol && window.ol.proj && window.ol.proj.fromLonLat) {
    coord = window.ol.proj.fromLonLat([lon, lat], code)
  } else {
    const R = 6378137
    coord = [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2))]
  }

  if (recenter) {
    view.setCenter(coord)
    if (zoom !== null && zoom !== undefined && !Number.isNaN(Number(zoom))) view.setZoom(Number(zoom))
    // Wait for one painted frame so getPixelFromCoordinate uses the fresh transform. Never
    // hangs: the timeout resolves it even if rendercomplete never fires.
    await new Promise((resolve) => {
      let done = false
      const finish = () => { if (!done) { done = true; resolve() } }
      map.once('rendercomplete', finish)
      map.render()
      setTimeout(finish, settleMs > 0 ? settleMs : 3000)
    })
  }

  const size = map.getSize()
  if (!size) return { error: 'map size unavailable — the map is not attached to the DOM yet' }
  const pixel = map.getPixelFromCoordinate(coord)
  if (!pixel) return { error: 'getPixelFromCoordinate returned null — the view is not initialised yet' }

  const rect = map.getViewport().getBoundingClientRect()
  const inView = pixel[0] >= 0 && pixel[1] >= 0 && pixel[0] <= size[0] && pixel[1] <= size[1]
  return {
    pageX: rect.left + pixel[0], pageY: rect.top + pixel[1],
    localX: pixel[0], localY: pixel[1],
    inView, zoom: view.getZoom()
  }
}

/**
 * Set the map zoom through the view API — zooms about the CENTRE, not the cursor, so it's
 * deterministic (unlike a scroll wheel). `zoom` sets an absolute level; otherwise `delta`
 * steps relative to the current level. Optionally recenters on a lat/lng first to anchor it.
 * Returns { zoom } or { error }.
 */
export async function mapSetZoom({ mapVar = 'map', zoom = null, delta = null, lon = null, lat = null, settleMs = 3000 }) {
  const map = window[mapVar]
  if (!map || typeof map.getView !== 'function') {
    return { error: `window.${mapVar} is not an OpenLayers map — the global may be named differently, or the map isn't initialised yet` }
  }
  const view = map.getView()

  if (lon !== null && lat !== null && !Number.isNaN(Number(lon)) && !Number.isNaN(Number(lat))) {
    const code = view.getProjection().getCode()
    let coord
    if (code === 'EPSG:4326' || code === 'CRS:84') {
      coord = [Number(lon), Number(lat)]
    } else if (window.ol && window.ol.proj && window.ol.proj.fromLonLat) {
      coord = window.ol.proj.fromLonLat([Number(lon), Number(lat)], code)
    } else {
      const R = 6378137
      coord = [R * Number(lon) * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + (Number(lat) * Math.PI / 180) / 2))]
    }
    view.setCenter(coord)
  }

  if (zoom !== null && zoom !== undefined && !Number.isNaN(Number(zoom))) {
    view.setZoom(Number(zoom))
  } else if (delta !== null && delta !== undefined && !Number.isNaN(Number(delta))) {
    view.setZoom((view.getZoom() || 0) + Number(delta))
  } else {
    return { error: 'Map zoom needs either an absolute level or a relative step' }
  }

  await new Promise((resolve) => {
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    map.once('rendercomplete', finish)
    map.render()
    setTimeout(finish, settleMs > 0 ? settleMs : 3000)
  })
  return { zoom: view.getZoom() }
}

/**
 * Read which layers the live map is actually DRAWING, and why any match isn't.
 *
 * Why not just watch the network: toggling a layer off and back on usually fires NO request —
 * the tiles are already cached, so an identical GetMap URL never leaves the browser. The layer
 * tree's state lives on the map object, not on the wire, so that's where it has to be read.
 *
 * Why not just getVisible(): a layer reports visible:true while painting absolutely nothing —
 * opacity 0, or a view sitting outside its zoom/resolution window, or a group above it carrying
 * either. OL decides this in LayerGroup.getLayerStatesArray + inView(), so we carry state down
 * the same way it does (visible ANDs, opacity multiplies, zoom/resolution windows intersect)
 * instead of trusting the flag on the leaf.
 *
 * Identity is deliberately loose. A tester knows the layer by whatever the app's tree calls it,
 * so every scalar property on the layer is a candidate (title, name, LAYERNAME, LAYERID …) plus
 * each entry of the source's LAYERS param. Non-matches are returned in `names` so a failed
 * assertion doubles as "here's what IS on the map, copy the right string".
 *
 * A name can land three ways, and they are NOT the same question:
 *   one leaf       → that layer draws, or it doesn't.
 *   several leaves → ambiguous: we can't tell which was meant, so all of them have to draw.
 *   a GROUP name   → the tester ticked one node in the tree ("LCP"); it counts as drawing when
 *                    ANY layer under it draws. Leaf matches win, so a group is only consulted
 *                    when nothing matched by its own name.
 *
 * Returns { found, matched, drawn, names, hidden[{name,why}] } or { error }.
 */
export async function mapLayerState({ mapVar = 'map', match = '' }) {
  let map = window[mapVar]
  if (!map || typeof map.getLayers !== 'function') {
    // The global may be named anything (or bundled under a different key than the recorder saw),
    // so duck-type a scan the way the recorder does before giving up.
    const keys = Object.keys(window)
    for (let i = 0; i < keys.length; i++) {
      let v
      try { v = window[keys[i]] } catch (e) { continue }   // some globals throw on access
      if (v && typeof v.getLayers === 'function' && typeof v.getView === 'function') { map = v; break }
    }
  }
  if (!map || typeof map.getLayers !== 'function') {
    return { error: `No OpenLayers map found on the page (looked for window.${mapVar}, then scanned the globals) — the map may not be initialised yet` }
  }

  // Where the view sits decides whether an in-range layer draws at all. A half-built map (or a
  // test fixture) may expose neither reading — then that rule simply isn't applied, rather than
  // failing a layer over a number we don't have.
  let zoom = null, res = null
  try {
    const view = map.getView()
    if (view && typeof view.getZoom === 'function') { const z = view.getZoom(); zoom = (z == null || Number.isNaN(z)) ? null : Number(z) }
    if (view && typeof view.getResolution === 'function') { const r = view.getResolution(); res = (r == null || Number.isNaN(r)) ? null : Number(r) }
  } catch (e) { /* no view — skip the zoom rule */ }

  // Rendering/geometry properties are never how a tester names a layer; skipping them keeps the
  // "layers found" list readable instead of a wall of numbers.
  const SKIP = { source: 1, map: 1, opacity: 1, visible: 1, zIndex: 1, extent: 1, className: 1, preload: 1, minZoom: 1, maxZoom: 1, minResolution: 1, maxResolution: 1 }
  // Boilerplate in a GIS endpoint path. Dropping it leaves the one segment that names the
  // service — .../arcgisserver/services/POLE_INV1_GRP1_MIL1/MapServer/WMSServer.
  const URL_SKIP = { arcgisserver: 1, geoserver: 1, services: 1, service: 1, mapserver: 1, wmsserver: 1, featureserver: 1, imageserver: 1, wms: 1, wmts: 1, wfs: 1, ows: 1, rest: 1, gwc: 1, tile: 1, tiles: 1, export: 1, api: 1, public: 1, geowebcache: 1 }
  const rows = []        // leaves: the things that actually paint
  const groupNames = []  // branch nodes: the things a tester clicks in the tree
  const num = (l, fn, dflt) => {
    try { const v = typeof l[fn] === 'function' ? l[fn]() : null; return (v == null || Number.isNaN(v)) ? dflt : Number(v) } catch (e) { return dflt }
  }
  const idsOf = (l) => {
    const ids = []      // this layer's own identity
    const srcIds = []   // the endpoint it comes from — shared with every sibling sublayer
    let props = {}
    try { props = l.getProperties ? l.getProperties() : {} } catch (e) { /* none */ }
    for (const k in props) {
      if (SKIP[k]) continue
      const v = props[k]
      if (typeof v === 'string' || typeof v === 'number') ids.push(String(v))
    }
    try {
      const src = typeof l.getSource === 'function' ? l.getSource() : null
      const params = src && src.getParams ? src.getParams() : null
      // WMS packs the real layer list into one param — a toggle usually rewrites THIS, not the
      // OL layer list, so it's the identity that actually tracks the tree.
      if (params && params.LAYERS != null) String(params.LAYERS).split(',').forEach((x) => ids.push(x.trim()))
      // …but on ArcGIS that param is a bare sublayer index ("0", "3"), and every layer of the
      // service can carry the SAME id property. The service name in the URL is then the only
      // thing a tester could recognise, so each distinctive path segment counts as a name —
      // a SERVICE name, held apart from the layer's own, because one endpoint can back dozens
      // of tree nodes that are independently switched.
      let urls = []
      if (src && typeof src.getUrls === 'function') urls = src.getUrls() || []
      else if (src && typeof src.getUrl === 'function') { const u = src.getUrl(); if (typeof u === 'string') urls = [u] }
      urls.forEach((u) => {
        let path = String(u)
        try { path = new URL(u, window.location.href).pathname } catch (e) { /* relative or odd — split as-is */ }
        path.split('/').forEach((seg) => {
          const s = seg.trim()
          // {z}/{x}/{y}.png and friends are a tile template, not a name — and they arrive
          // percent-encoded, which is how they slipped into the list as "%7Bz%7D".
          if (s.length <= 2 || URL_SKIP[s.toLowerCase()]) return
          if (s.indexOf('{') >= 0 || s.indexOf('}') >= 0 || s.indexOf('%7B') >= 0 || s.indexOf('%7b') >= 0) return
          srcIds.push(s)
        })
      })
    } catch (e) { /* no source */ }
    return { ids: ids.filter(Boolean), srcIds: srcIds.filter(Boolean) }
  }

  const walk = (coll, inh) => {
    coll.forEach((l) => {
      let ownVisible = true
      try { ownVisible = typeof l.getVisible === 'function' ? !!l.getVisible() : true } catch (e) { /* assume on */ }
      const ownOpacity = num(l, 'getOpacity', 1)
      // Exactly what OL does to a group's children: AND the visibility, multiply the opacity,
      // intersect both windows. Own values are kept too, so a failure can say whether it's this
      // layer or the group above it that's holding it back.
      const st = {
        ownVisible, parentVisible: inh.visible, visible: inh.visible && ownVisible,
        ownOpacity, opacity: inh.opacity * ownOpacity,
        minZoom: Math.max(inh.minZoom, num(l, 'getMinZoom', -Infinity)),
        maxZoom: Math.min(inh.maxZoom, num(l, 'getMaxZoom', Infinity)),
        minRes: Math.max(inh.minRes, num(l, 'getMinResolution', 0)),
        maxRes: Math.min(inh.maxRes, num(l, 'getMaxResolution', Infinity)),
        path: inh.path
      }
      const { ids, srcIds } = idsOf(l)
      // A branch in the tree is a name a tester will type ("FTTH", "LCP") but it paints nothing
      // itself, so it never becomes a row — it is remembered as a path on the leaves below it.
      if (typeof l.getLayers === 'function') {
        ids.forEach((x) => groupNames.push(x))
        return walk(l.getLayers(), { ...st, path: inh.path.concat(ids) })
      }
      rows.push({ ids, srcIds, path: inh.path, st })
    })
  }
  walk(map.getLayers(), { visible: true, opacity: 1, minZoom: -Infinity, maxZoom: Infinity, minRes: 0, maxRes: Infinity, path: [] })

  // OL's inView(), same comparisons: resolution is half-open, zoom is exclusive at the bottom.
  const drawn = (st) => st.visible && st.opacity > 0 &&
    (res == null || (res >= st.minRes && res < st.maxRes)) &&
    (zoom == null || (zoom > st.minZoom && zoom <= st.maxZoom))

  // The first rule that stops it, in the order a tester would go looking — and naming the control
  // they would actually touch (this layer's switch, or the group's).
  const why = (st) => {
    if (!st.ownVisible) return 'switched off'
    if (!st.parentVisible) return 'inside a group that is switched off'
    if (st.ownOpacity === 0) return 'fully transparent'
    if (st.opacity === 0) return 'inside a group that is fully transparent'
    const at = zoom == null ? '' : ', the map is at z' + (Math.round(zoom * 100) / 100)
    const bits = []
    if (st.minZoom > -Infinity) bits.push('above z' + st.minZoom)
    if (st.maxZoom < Infinity) bits.push('up to z' + st.maxZoom)
    if (bits.length) return 'outside its zoom range: draws ' + bits.join(' and ') + at
    return 'outside its resolution range' + (res == null ? '' : ' (the map is at ' + res + ')')
  }

  const needle = String(match || '').trim().toLowerCase()
  const hit = (list) => list.some((s) => s.toLowerCase().includes(needle))
  // Group and service names belong in the list too — "LCP" or "POLE_INV1" is what the tester
  // reads off the tree, so it has to be copyable out of a failure even though no leaf is
  // called that.
  const names = [...new Set(rows.reduce((a, r) => a.concat(r.ids, r.srcIds), groupNames.slice()))].slice(0, 40)
  // No name to match: this is a snapshot, not a question. The recorder diffs two of these
  // across a click to see which layer a toggle turned on, so it names a step with the very
  // identity the assertion will later match on — the two can never drift apart.
  if (!needle) {
    return {
      found: false, matched: 0, drawn: 0, names, hidden: [], zoom,
      drawing: rows.filter((r) => drawn(r.st)).map((r) => ({ ids: r.ids, srcIds: r.srcIds }))
    }
  }

  // 36 copies of "LAYERGROUP1 — switched off" help nobody. Say each distinct reason once, with
  // a count, and cap the list.
  const reasons = (list) => {
    const seen = []
    list.forEach((r) => {
      const name = r.ids[0] || r.srcIds[0] || '(unnamed layer)'
      const w = why(r.st)
      const same = seen.find((e) => e.name === name && e.why === w)
      if (same) { same.n++; return }
      seen.push({ name, why: w, n: 1 })
    })
    const out = seen.slice(0, 6).map((e) => ({ name: e.name, why: e.why + (e.n > 1 ? ' (\u00d7' + e.n + ')' : '') }))
    if (seen.length > 6) out.push({ name: '\u2026', why: (seen.length - 6) + ' more' })
    return out
  }

  // One tick in the tree is one question — did anything it covers paint? Used for a group node
  // and for a service name, because neither is a single layer.
  const anyOf = (list) => {
    const anyDrawn = list.some((r) => drawn(r.st))
    return { found: true, matched: 1, drawn: anyDrawn ? 1 : 0, names, hidden: anyDrawn ? [] : reasons(list) }
  }

  // Tier 1 — the layer's own name. Several matches here really are ambiguous: they are separate
  // layers that happen to be named alike, so we cannot tell which one was meant and all must draw.
  const leaves = rows.filter((r) => hit(r.ids))
  if (leaves.length) {
    const blocked = leaves.filter((r) => !drawn(r.st))
    return {
      found: true, matched: leaves.length, drawn: leaves.length - blocked.length, names,
      hidden: reasons(blocked)
    }
  }

  // Tier 2 — a branch the tester ticked.
  const under = rows.filter((r) => hit(r.path))
  if (under.length) return anyOf(under)

  // Tier 3 — an endpoint name. One ArcGIS service backs dozens of tree nodes (PPGIS: 39 OL
  // layers behind one URL), and a tick lights up a handful of them. Demanding all 39 would fail
  // every time; the honest question is the group one — did this service put anything on screen?
  const svc = rows.filter((r) => hit(r.srcIds))
  if (svc.length) return anyOf(svc)

  return { found: false, matched: 0, drawn: 0, names, hidden: [] }
}
