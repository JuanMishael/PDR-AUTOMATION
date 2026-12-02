/**
 * Scripts injected (via context.addInitScript) into the picker / recorder browser.
 * Each function runs in PAGE context and must be fully self-contained — they share
 * state only through window globals, never closures. Written in conservative ES5
 * style so bundler/minifier output still serializes cleanly to the page.
 */

/** Attaches window.__genSelector + window.__norm. Injected first; both listeners use it. */
export function installSelectorGen() {
  if (window.__genSelector) return

  function esc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&') }
  function uniq(sel) { try { return document.querySelectorAll(sel).length === 1 } catch (e) { return false } }
  function norm(t) { return (t || '').trim().replace(/\s+/g, ' ') }

  function cssPath(el) {
    var parts = [], node = el
    while (node && node.nodeType === 1 && node !== document.body && parts.length < 5) {
      if (node.id) { parts.unshift('#' + esc(node.id)); break }
      var part = node.tagName.toLowerCase(), parent = node.parentElement
      if (parent) {
        var same = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === node.tagName })
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')'
      }
      parts.unshift(part); node = node.parentElement
    }
    return parts.join(' > ')
  }

  // Legacy apps often REUSE the same id on many elements (e.g. id="imgdigitize" on every
  // nav icon). A bare "#id" then explodes at run time with a strict-mode violation, so when
  // an id isn't globally unique we scope it by the nearest ANCESTOR id that makes it unique
  // — e.g. "#Bimsnav #imgdigitize". Returns null if no id'd ancestor disambiguates it.
  function scopeById(el, idSel) {
    var node = el.parentElement
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.id) {
        var s = '#' + esc(node.id) + ' ' + idSel
        if (uniq(s)) return s
      }
      node = node.parentElement
    }
    return null
  }

  // Child-combinator tag path from an ancestor (exclusive) down to el.
  function relPath(fromAncestor, el) {
    var parts = [], node = el
    while (node && node !== fromAncestor && node.nodeType === 1) {
      var part = node.tagName.toLowerCase(), parent = node.parentElement
      if (parent) {
        var same = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === node.tagName })
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')'
      }
      parts.unshift(part); node = node.parentElement
    }
    return parts.join(' > ')
  }

  // Anchor a structural path on the nearest ancestor whose id is GLOBALLY UNIQUE — more
  // robust than a bare cssPath, which stops at the first id'd ancestor even if that id is
  // itself duplicated. e.g. a bare <a> inside <li id="BIMS_Nav_Create"> -> "#BIMS_Nav_Create > a".
  function uniqueAncestorScope(el) {
    var node = el.parentElement
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.id && uniq('#' + esc(node.id))) {
        var rel = relPath(node, el)
        var s = '#' + esc(node.id) + (rel ? ' > ' + rel : '')
        if (uniq(s)) return s
      }
      node = node.parentElement
    }
    return null
  }

  // Meaningful attributes — rungs 2-3 of docs/SELECTOR-RECIPES.md. An icon-only button (a
  // glyphicon/fa <button> with no text, no id, no name) otherwise falls straight through to a
  // class combo every other button on the page shares, or to a positional path. A legacy app's
  // inline onclick= is real application code: it outlives any class or DOM position.
  function attrSelectors(el, tag) {
    var out = []
    var get = function (n) { var v = el.getAttribute && el.getAttribute(n); v = (v || '').trim(); return v || null }
    var q = function (v) { return v.replace(/"/g, '\\"') }
    var push = function (n, v) { if (v && v.length <= 60) out.push(tag + '[' + n + '="' + q(v) + '"]') }
    push('title', get('title'))
    var oc = get('onclick')
    if (oc) {
      // Prefix on the handler NAME first: the full string often carries per-row arguments
      // (Delete(42)) that differ between otherwise identical buttons.
      var fn = oc.match(/^[A-Za-z_$][\w$]*/)
      if (fn) out.push(tag + '[onclick^="' + fn[0] + '"]')
      push('onclick', oc)
    }
    push('placeholder', get('placeholder'))
    push('alt', get('alt'))
    return out
  }

  window.__norm = norm
  window.__genSelector = function (el) {
    if (!el || el.nodeType !== 1) return 'body'
    // 1. id — globally unique wins; if the id is shared, scope it by an ancestor id
    if (el.id) {
      var idSel = '#' + esc(el.id)
      if (uniq(idSel)) return idSel
      var scopedId = scopeById(el, idSel)
      if (scopedId) return scopedId
    }
    // 2. test attributes
    var ta = ['data-testid', 'data-test', 'data-cy', 'data-qa']
    for (var i = 0; i < ta.length; i++) {
      var v = el.getAttribute && el.getAttribute(ta[i])
      if (v) { var s = '[' + ta[i] + '="' + v + '"]'; if (uniq(s)) return s }
    }
    var tag = el.tagName.toLowerCase()
    // 3. name / aria-label
    var name = el.getAttribute('name'); if (name) { var sn = tag + '[name="' + name + '"]'; if (uniq(sn)) return sn }
    var aria = el.getAttribute('aria-label'); if (aria) { var sa = tag + '[aria-label="' + aria.replace(/"/g, '\\"') + '"]'; if (uniq(sa)) return sa }
    // 4. text for interactive elements (beats brittle classes — the modal OK button case).
    // Use :text-is (EXACT) not :has-text (SUBSTRING): "Create" is inside "Bulk Create",
    // so :has-text would match both and explode in strict mode at run time.
    var text = norm(el.textContent)
    if (['button', 'a', 'label', 'summary'].indexOf(tag) >= 0 && text && text.length <= 40) {
      var c = Array.prototype.filter.call(document.querySelectorAll(tag), function (e) { return norm(e.textContent) === text }).length
      if (c === 1) return tag + ':text-is("' + text.replace(/"/g, '\\"') + '")'
    }
    // 5. a meaningful attribute (title / inline onclick / placeholder / alt)
    var attrs = attrSelectors(el, tag)
    for (var k = 0; k < attrs.length; k++) { if (uniq(attrs[k])) return attrs[k] }
    // 6. a single unique class, then a class combo
    if (el.classList && el.classList.length) {
      for (var j = 0; j < el.classList.length; j++) { var sc = tag + '.' + esc(el.classList[j]); if (uniq(sc)) return sc }
      var combo = tag + '.' + Array.prototype.map.call(el.classList, esc).join('.'); if (uniq(combo)) return combo
    }
    // 6. structural path anchored on a unique-id ancestor (preferred over a bare cssPath)
    var scoped = uniqueAncestorScope(el)
    if (scoped) return scoped
    // 7. last-resort structural fallback
    return cssPath(el)
  }

  // Ranked, validated selector candidates for an element AND its clickable ancestors.
  // Each entry: { selector, count, kind }. Used by the Pick chooser and Test "Strengthen"
  // to let the tester pick a robust, unique selector (and an optional .or() fallback)
  // instead of trusting a single guess. Unique (count===1) candidates rank first.
  window.__genCandidates = function (el) {
    if (!el || el.nodeType !== 1) return []
    var out = [], seen = {}
    function add(sel, kind) {
      if (!sel || seen[sel]) return
      seen[sel] = true
      var count
      try { count = document.querySelectorAll(sel).length } catch (e) { return }
      if (count > 0) out.push({ selector: sel, count: count, kind: kind })
    }
    var tag = el.tagName.toLowerCase()
    if (el.id) {
      add('#' + esc(el.id), 'id')
      add(scopeById(el, '#' + esc(el.id)), 'scoped-id')
    }
    var ta = ['data-testid', 'data-test', 'data-cy', 'data-qa']
    for (var i = 0; i < ta.length; i++) {
      var v = el.getAttribute && el.getAttribute(ta[i]); if (v) add('[' + ta[i] + '="' + v + '"]', 'test-attr')
    }
    var name = el.getAttribute && el.getAttribute('name'); if (name) add(tag + '[name="' + name + '"]', 'name')
    var aria = el.getAttribute && el.getAttribute('aria-label'); if (aria) add(tag + '[aria-label="' + aria.replace(/"/g, '\\"') + '"]', 'aria')
    var text = norm(el.textContent)
    if (['button', 'a', 'label', 'summary'].indexOf(tag) >= 0 && text && text.length <= 40) {
      // :text-is isn't a CSS selector, so querySelectorAll can't count it — count by hand.
      var _ts = tag + ':text-is("' + text.replace(/"/g, '\\"') + '")'
      if (!seen[_ts]) {
        var _tc = Array.prototype.filter.call(document.querySelectorAll(tag), function (e) { return norm(e.textContent) === text }).length
        if (_tc > 0) { seen[_ts] = true; out.push({ selector: _ts, count: _tc, kind: 'text' }) }
      }
    }
    var attrCands = attrSelectors(el, tag)
    for (var k = 0; k < attrCands.length; k++) add(attrCands[k], 'attr')
    add(uniqueAncestorScope(el), 'scoped-structural')
    // Clickable ancestors: clicking the <li id> that wraps an <a> is just as valid.
    var node = el.parentElement, hops = 0
    while (node && node.nodeType === 1 && node !== document.body && hops < 4) {
      if (node.id) { add('#' + esc(node.id), 'ancestor-id'); add('#' + esc(node.id) + ' ' + tag, 'ancestor-id-tag') }
      node = node.parentElement; hops++
    }
    add(cssPath(el), 'css-path')

    // An ANCESTOR is not the element: '#panel' re-finds the container, and clicking a container
    // usually does nothing while the step still reports green. It stays on the list (clicking the
    // <li id> that wraps an <a> is genuinely valid) but never outranks a hook on the element
    // itself — being unique is not the same as being right.
    var rank = { id: 1, 'scoped-id': 2, 'test-attr': 3, name: 4, aria: 5, text: 6, attr: 7,
      'scoped-structural': 8, 'ancestor-id-tag': 9, 'ancestor-id': 10, 'css-path': 11 }
    out.sort(function (a, b) {
      var au = a.count === 1 ? 0 : 1, bu = b.count === 1 ? 0 : 1
      if (au !== bu) return au - bu                         // unique matches first
      return (rank[a.kind] || 99) - (rank[b.kind] || 99)    // then by kind robustness
    })
    return out
  }
}

/**
 * Element picker: a draggable Start/Cancel pill + one-shot capture (sent via
 * window.__pickerPick). Starts DISARMED so the tester can log in / navigate to the
 * target first — clicks are only captured after they press "Start picking", so a
 * login form or link won't be grabbed by accident. Armed state lives in sessionStorage
 * and the bar rebuilds on every load, so a login redirect doesn't drop the picker.
 */
export function pickerListener() {
  if (window.__pickInstalled) return
  window.__pickInstalled = true
  var norm = window.__norm || function (t) { return (t || '').trim() }

  function armed() { try { return sessionStorage.getItem('__pickArmed') === '1' } catch (e) { return false } }
  function setArmed(on) { try { sessionStorage.setItem('__pickArmed', on ? '1' : '0') } catch (e) {} render() }
  function inBar(t) { return t && t.closest && t.closest('#__pickerBar') }

  var last = null
  function outline(el, on) {
    if (!el || !el.style || inBar(el)) return
    el.style.outline = on ? '2px solid #6C63FF' : ''
    el.style.outlineOffset = on ? '1px' : ''
  }

  document.addEventListener('mousemove', function (e) {
    if (!armed()) return
    if (inBar(e.target)) { if (last) { outline(last, false); last = null } return }
    if (last && last !== e.target) outline(last, false)
    last = e.target; outline(last, true)
  }, true)

  document.addEventListener('click', function (e) {
    if (!armed()) return
    if (inBar(e.target)) return
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation()
    var el = e.target; outline(el, false); setArmed(false)
    var lbl = document.getElementById('__pickerLabel')
    var bar = document.getElementById('__pickerBar')
    if (lbl) lbl.textContent = '✓ Captured — back to the app'
    if (bar) bar.style.background = '#10B981'
    try {
      var candidates = window.__genCandidates ? window.__genCandidates(el) : []
      window.__pickerPick({
        selector: window.__genSelector(el),
        tag: el.tagName.toLowerCase(),
        text: norm(el.textContent).slice(0, 60),
        candidates: candidates
      })
    } catch (err) { /* binding not ready */ }
  }, true)

  // Esc cancels arming so a mis-press doesn't force a capture.
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && armed()) setArmed(false)
  }, true)

  function render() {
    var lbl = document.getElementById('__pickerLabel')
    var btn = document.getElementById('__pickerToggle')
    var bar = document.getElementById('__pickerBar')
    if (!lbl || !btn || !bar) return
    if (armed()) {
      lbl.textContent = '🎯 Click any element to capture it'
      btn.textContent = 'Cancel'; btn.style.background = '#9CA3AF'
      bar.style.background = '#6C63FF'
    } else {
      lbl.textContent = 'Log in / navigate, then'
      btn.textContent = '▶ Start picking'; btn.style.background = '#6C63FF'
      bar.style.background = '#1b1b2b'
    }
  }

  function buildBar() {
    var existing = document.getElementById('__pickerBar'); if (existing) existing.remove()
    var bar = document.createElement('div'); bar.id = '__pickerBar'
    bar.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;' +
      'display:inline-flex;align-items:center;gap:10px;background:#1b1b2b;color:#fff;' +
      'font:600 13px system-ui,-apple-system,sans-serif;padding:7px 9px 7px 12px;border-radius:999px;' +
      'box-shadow:0 6px 24px rgba(0,0,0,.5);cursor:grab;user-select:none'

    var grip = document.createElement('span')
    grip.textContent = '⠿'; grip.title = 'Drag to move'
    grip.style.cssText = 'opacity:.5;font-size:14px;letter-spacing:-1px'
    var lbl = document.createElement('span'); lbl.id = '__pickerLabel'; lbl.style.cssText = 'opacity:.9'
    var btn = document.createElement('button'); btn.id = '__pickerToggle'
    btn.style.cssText = 'cursor:pointer;border:none;border-radius:999px;padding:6px 14px;font:inherit;color:#fff'

    btn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation()
      setArmed(!armed())
    }, true)

    // Drag-to-reposition so the pill can be moved off whatever it covers.
    var drag = false, sx = 0, sy = 0, ox = 0, oy = 0
    bar.addEventListener('mousedown', function (ev) {
      if (ev.target === btn || btn.contains(ev.target)) return
      var r = bar.getBoundingClientRect()
      drag = true; sx = ev.clientX; sy = ev.clientY; ox = r.left; oy = r.top
      bar.style.transform = 'none'; bar.style.left = r.left + 'px'; bar.style.top = r.top + 'px'; bar.style.bottom = 'auto'
      bar.style.cursor = 'grabbing'
      ev.preventDefault(); ev.stopPropagation()
    }, true)
    document.addEventListener('mousemove', function (ev) {
      if (!drag) return
      var maxX = window.innerWidth - bar.offsetWidth, maxY = window.innerHeight - bar.offsetHeight
      bar.style.left = Math.max(0, Math.min(maxX, ox + ev.clientX - sx)) + 'px'
      bar.style.top = Math.max(0, Math.min(maxY, oy + ev.clientY - sy)) + 'px'
      ev.preventDefault()
    }, true)
    document.addEventListener('mouseup', function () { if (drag) { drag = false; bar.style.cursor = 'grab' } }, true)

    bar.appendChild(grip); bar.appendChild(lbl); bar.appendChild(btn)
    document.documentElement.appendChild(bar)
    render()
  }

  // Kept for the main process's post-replay call; just ensures the bar exists.
  window.__pickerArm = function () { if (!document.getElementById('__pickerBar')) buildBar() }

  if (document.body) buildBar()
  else document.addEventListener('DOMContentLoaded', buildBar)
}

/**
 * Continuous recorder: a Start/Stop bar + capture of click / fill / selectOption /
 * pressKey, each sent via window.__recordStep. Armed state + step count live in
 * sessionStorage so recording survives same-tab navigations (e.g. a login redirect),
 * because addInitScript re-runs this on every new document.
 */
export function recorderListener() {
  if (window.__recInstalled) return
  window.__recInstalled = true
  var norm = window.__norm || function (t) { return (t || '').trim() }

  // --- Smart waits ----------------------------------------------------------
  // Notice when an element appears on the page WHILE the tester pauses, then emit
  // a "wait for it visible" before the action that uses it — instead of recording
  // the raw pause as a hard sleep (the flaky anti-pattern). A MutationObserver
  // stamps every newly-added node; a click after a real pause looks for the
  // container that appeared during that pause.
  var SMART_GAP_MS = 400       // below this it's back-to-back clicking, not a wait
  var pageReadyTs = Infinity   // nothing counts as "appeared" until the load settles
  var lastActionTs = Date.now()

  // Initial-parse nodes are added before load; bounding "appeared" by pageReadyTs
  // keeps them from being mistaken for content that showed up mid-flow.
  window.addEventListener('load', function () { pageReadyTs = Date.now(); lastActionTs = Date.now() }, true)

  try {
    var mo = new MutationObserver(function (muts) {
      var t = Date.now()
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes
        for (var j = 0; j < added.length; j++) {
          var n = added[j]
          if (n && n.nodeType === 1 && n.__recAddedAt == null) n.__recAddedAt = t
        }
      }
    })
    mo.observe(document.documentElement || document, { childList: true, subtree: true })
  } catch (e) { /* observer unsupported */ }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false
    var r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) return false
    var st = window.getComputedStyle ? getComputedStyle(el) : null
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false
    return true
  }

  // The outermost STRICT ancestor of the target that appeared after the last action
  // (e.g. the modal/panel wrapping a freshly clicked button). Strict-ancestor only:
  // Playwright already auto-waits for the action's own target, so a wait for it would
  // be redundant — the value is waiting for the container that gates it.
  function appearedContainer(target) {
    var node = target.parentElement, best = null
    while (node && node.nodeType === 1 && node !== document.body && node !== document.documentElement) {
      if (node.__recAddedAt != null && node.__recAddedAt > lastActionTs && node.__recAddedAt > pageReadyTs) best = node
      node = node.parentElement
    }
    return best
  }

  function maybeSmartWait(target) {
    if (Date.now() - lastActionTs < SMART_GAP_MS) return
    var cont = appearedContainer(target)
    if (!cont || !isVisible(cont)) return
    var sel = window.__genSelector(cont)
    if (!sel || sel === 'body') return
    send({ action: 'waitForSelector', selector: sel, state: 'visible', smart: true,
      label: 'Wait for ' + (norm(cont.textContent).slice(0, 30) || sel) })
  }

  function armed() { try { return sessionStorage.getItem('__recArmed') === '1' } catch (e) { return false } }
  function setArmed(v) { try { sessionStorage.setItem('__recArmed', v ? '1' : '0') } catch (e) {} }
  // Assert mode: the NEXT click marks its target as a "check this is visible" step
  // (e.g. a success toast) instead of performing/recording a normal click. One-shot.
  function assertMode() { try { return sessionStorage.getItem('__recAssert') === '1' } catch (e) { return false } }
  function setAssert(v) { try { sessionStorage.setItem('__recAssert', v ? '1' : '0') } catch (e) {} }
  // WHICH check the pending assert is: 'visible' (the element is on screen) or 'region' (that part
  // of the screen repainted). Chosen from the Assert menu before the target is clicked — the two
  // answer different questions, and the click alone can't say which one the tester wants.
  function assertKind() { try { return sessionStorage.getItem('__recAssertKind') === 'region' ? 'region' : 'visible' } catch (e) { return 'visible' } }
  function setAssertKind(k) { try { sessionStorage.setItem('__recAssertKind', k) } catch (e) {} }
  var renderBar = null   // set by buildBar so capture handlers can refresh the bar
  function getCount() { try { return parseInt(sessionStorage.getItem('__recCount') || '0', 10) } catch (e) { return 0 } }
  function setCount(n) { try { sessionStorage.setItem('__recCount', String(n)) } catch (e) {} }
  // Recorder chrome — the toolbar and the map-region grid. Never recorded as page interaction.
  function inBar(t) { return t && t.closest && !!(t.closest('#__recBar') || t.closest('#__recGrid') || t.closest('#__recGridTip')) }

  // What a tester would call this control. Deliberately NOT its textContent: a <select>'s
  // textContent is every option run together, so the card read "SelectArm StagingCabinet
  // StagingDP Stagi…" — the dropdown's contents, which looks like a list of things the tester
  // picked and never touched.
  function fieldName(t) {
    if (!t.getAttribute) return ''
    var a = t.getAttribute('aria-label'); if (a) return norm(a)
    var by = t.getAttribute('aria-labelledby')
    if (by) { var e = document.getElementById(by); if (e) return norm(e.textContent) }
    if (t.id) {
      var esc = (window.CSS && CSS.escape) ? CSS.escape(t.id) : t.id
      try { var l = document.querySelector('label[for="' + esc + '"]'); if (l) return norm(l.textContent) } catch (err) { /* unusable id */ }
    }
    return norm(t.getAttribute('title') || t.getAttribute('placeholder') || t.getAttribute('name') || t.id || '')
  }

  function labelOf(t) {
    var tn = (t.tagName || '').toLowerCase()
    // A form control names itself; everything else (button, link, cell) is named by its text.
    if (tn !== 'select' && tn !== 'input' && tn !== 'textarea') {
      var x = norm(t.textContent || ''); if (x) return x.slice(0, 40)
    }
    return (fieldName(t) || tn).slice(0, 40)
  }

  function send(step) {
    if (!armed()) return
    var n = getCount() + 1; setCount(n)
    var lbl = document.getElementById('__recCount')
    if (lbl) lbl.textContent = n + ' step' + (n === 1 ? '' : 's') + ' recorded'
    try { window.__recordStep(step) } catch (e) { /* binding not ready */ }
    lastActionTs = Date.now()   // reset the pause baseline after every emitted step
  }

  // --- Typing ---------------------------------------------------------------
  // An advanced-search / autocomplete box reacts to KEYSTROKES, not to a value being
  // set, so these record as `type` (per-key, with a delay) rather than `fill`: a
  // wholesale fill() never opens the suggestion dropdown the tester then clicks.
  // We listen on 'input', not 'change', because 'change' only fires on blur — and
  // picking a suggestion usually keeps focus in the box, so it never fires at all.
  // Debounced so one word is one step, and flushed before any other step is emitted
  // so the typing always lands ahead of the click that follows it.
  var TYPE_IDLE_MS = 600
  var typeEl = null, typeTimer = null, lastInputTs = 0

  function flushType() {
    if (typeTimer) { clearTimeout(typeTimer); typeTimer = null }
    var el = typeEl; typeEl = null
    if (!el) return
    el.__recTyped = el.value   // lets a blur-time 'change' skip re-recording the same edit
    send({ action: 'type', selector: window.__genSelector(el), value: el.value, label: labelOf(el) })
    // The pause a smart wait measures is the one since the last KEYSTROKE, not since this
    // flush — flushing on mousedown would otherwise swallow the gap and the suggestion
    // dropdown that appeared while typing would never get its "wait for visible" step.
    lastActionTs = lastInputTs
  }

  document.addEventListener('input', function (e) {
    if (!armed() || assertMode()) return
    var t = e.target; if (inBar(t)) return
    if (!e.isTrusted) return   // a value the page set itself isn't typing
    if (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA') return
    var ity = ((t.getAttribute('type') || 'text') + '').toLowerCase()
    if (['checkbox', 'radio', 'file', 'button', 'submit', 'range', 'color'].indexOf(ity) >= 0) return
    if (typeEl && typeEl !== t) flushType()   // moved to another field mid-word
    typeEl = t; lastInputTs = Date.now()
    if (typeTimer) clearTimeout(typeTimer)
    typeTimer = setTimeout(flushType, TYPE_IDLE_MS)
  }, true)

  // --- Map / canvas gestures: drag-to-move, wheel-zoom, positioned canvas clicks ----
  var DRAG_MIN = 8                 // px of movement before a press counts as a drag
  var down = null, dragged = false // mousedown anchor; dragged → suppress the tail click
  var wheelAcc = 0, wheelEl = null, wheelTimer = null

  function relPos(el, clientX, clientY) {
    try { var r = el.getBoundingClientRect(); return { x: Math.round(clientX - r.left), y: Math.round(clientY - r.top) } }
    catch (e) { return { x: 0, y: 0 } }
  }

  // --- Map awareness -------------------------------------------------------------
  // A recorded canvas pixel is worthless at replay: a different window size, zoom or pan
  // puts that same pixel somewhere else entirely. So when the click lands on a live
  // OpenLayers map we record the COORDINATE under the cursor instead (pinCoordinate), which
  // mapHelpers.mapPickPixel projects back to a pixel at run time. This is that inverse.
  //
  // The map has to be reachable as a window global for replay to find it again — we scan for
  // the duck type rather than assuming "map", and record the key we found as mapVar. No map
  // global (bundled/module-scoped) → fall through to the old pixel behaviour.
  var mapHit = null   // {name, map} — cached; a page rarely swaps its map global

  function isMapFor(m, el) {
    try { var vp = m.getViewport(); return !!(vp && el && vp.contains(el)) } catch (e) { return false }
  }

  function findMap(el) {
    if (mapHit && isMapFor(mapHit.map, el)) return mapHit
    var keys = Object.keys(window)
    for (var i = 0; i < keys.length; i++) {
      var v
      try { v = window[keys[i]] } catch (e) { continue }   // some globals throw on access
      if (v && typeof v.getEventCoordinate === 'function' && typeof v.getView === 'function' && isMapFor(v, el)) {
        mapHit = { name: keys[i], map: v }
        return mapHit
      }
    }
    return null
  }

  // Event pixel -> WGS84 [lon, lat]. EPSG:4326 views are already lon/lat; anything else goes
  // through ol.proj.toLonLat, falling back to the inverse Web-Mercator when the ol global
  // isn't exposed. Mirrors the forward transform in mapHelpers.
  function lonLatAt(map, ev) {
    var coord
    try { coord = map.getEventCoordinate(ev) } catch (e) { return null }
    if (!coord) return null
    var code = ''
    try { code = map.getView().getProjection().getCode() } catch (e) {}
    if (code === 'EPSG:4326' || code === 'CRS:84') return [coord[0], coord[1]]
    if (window.ol && window.ol.proj && window.ol.proj.toLonLat) {
      try { return window.ol.proj.toLonLat(coord, code) } catch (e) {}
    }
    var R = 6378137
    return [coord[0] / R * 180 / Math.PI, (2 * Math.atan(Math.exp(coord[1] / R)) - Math.PI / 2) * 180 / Math.PI]
  }

  function mapZoomOf(hit) {
    try { var z = hit.map.getView().getZoom(); return z == null ? null : +z.toFixed(2) } catch (e) { return null }
  }

  // --- Layer-toggle awareness ----------------------------------------------------
  // A layer tree is ordinary DOM — a checkbox in a sidebar — so nothing about the click
  // itself says a layer was switched. What says so is the MAP: compare what it draws before
  // and after, and the difference names the layer. That matters because the name a tester
  // would type is usually not on the page at all (the tree's label is the sidebar's, while
  // the map knows the layer by a numeric index or a service URL), so this is the one moment
  // where the right string can be captured without anyone having to find it.
  //
  // window.__pdrLayerState is mapHelpers.mapLayerState, injected by the recorder session —
  // the same function the generated assertion runs, so a suggested step cannot disagree with
  // the check it becomes.
  var LAYER_SETTLE_MS = 600   // a real WMS layer needs longer than a repaint to show up
  var layerBefore = null

  function snapLayers(cb) {
    var p = null
    if (typeof window.__pdrLayerState === 'function') {
      try { p = window.__pdrLayerState({}) } catch (e) { p = null }
    }
    // Always answers, even with null: a menu waiting on a snapshot that never came would sit
    // on "Reading the map…" with no way back.
    if (!p || typeof p.then !== 'function') return cb(null)
    p.then(cb, function () { cb(null) })
  }

  function drawnKeys(snap) {
    var m = {}
    var list = (snap && snap.drawing) || []
    for (var i = 0; i < list.length; i++) m[list[i].ids.join('|') + '#' + list[i].srcIds.join('|')] = list[i]
    return m
  }

  // Which name to put in the step. A service name is preferred when every changed layer shares
  // one: on ArcGIS a single tick lights up several sublayers that differ only by a number and
  // share an id, so the layer's own identity would either be meaningless or match the whole
  // service strictly. Falling back to a lone layer's own name covers simpler maps. Anything
  // else stays quiet — a wrong suggestion costs more than no suggestion.
  function pickLayerName(list) {
    if (!list.length) return null
    var common = list[0].srcIds.filter(function (s) {
      for (var i = 1; i < list.length; i++) if (list[i].srcIds.indexOf(s) < 0) return false
      return true
    })
    if (common.length) return common[common.length - 1]   // deepest path segment = most specific
    if (list.length === 1 && list[0].ids.length) return list[0].ids[0]
    return null
  }

  // What to offer a tester who points at the MAP instead of at a tree node: one entry per
  // distinct name among the layers that are actually painting. An ArcGIS service's dozens of
  // sublayers collapse to the one service name that identifies them.
  function layerChoices(snap) {
    var out = [], seen = {}
    var list = (snap && snap.drawing) || []
    for (var i = 0; i < list.length; i++) {
      var n = pickLayerName([list[i]])
      if (!n || seen[n]) continue
      seen[n] = 1; out.push(n)
    }
    return out.slice(0, 15)
  }

  // Taken at mousedown, because a promise from the click handler would resolve only after the
  // app's own handler has already flipped the layer — "before" would be the after.
  document.addEventListener('mousedown', function (e) {
    if (!armed() || assertMode() || inBar(e.target)) return
    layerBefore = null
    snapLayers(function (s) { layerBefore = s })
  }, true)

  function maybeLayerAssert() {
    // Consumed, not just read: clicking a <label> fires a second click on its <input> without a
    // second mousedown, so the duplicate finds no snapshot and stays quiet. One gesture, one
    // suggestion — without a time window that would also swallow a real tick-then-untick pair.
    var before = layerBefore
    if (!before || before.error) return
    layerBefore = null
    setTimeout(function () {
      snapLayers(function (after) {
        if (!after || after.error) return
        // A zoom repaints everything: every zoom-constrained layer appears or vanishes at once,
        // and none of that is the toggle the tester clicked.
        if (after.zoom !== before.zoom) return
        var b = drawnKeys(before), a = drawnKeys(after), k
        var added = [], removed = []
        for (k in a) if (!b[k]) added.push(a[k])
        for (k in b) if (!a[k]) removed.push(b[k])
        var on = added.length > 0
        var changed = on ? added : removed
        if (!changed.length) return
        var name = pickLayerName(changed)
        if (!name) return
        send({ action: 'assertMapLayer', layer: name, visible: on, smart: true,
          label: 'Assert map layer: ' + name + (on ? '' : ' is off') })
      })
    }, LAYER_SETTLE_MS)
  }

  document.addEventListener('mousedown', function (e) {
    flushType()   // the word just typed must be recorded BEFORE the click on the suggestion
    if (!armed() || assertMode()) { down = null; return }
    if (inBar(e.target)) { down = null; return }
    down = { el: e.target, x: e.clientX, y: e.clientY }; dragged = false
  }, true)

  document.addEventListener('mouseup', function (e) {
    if (!down) return
    var dx = e.clientX - down.x, dy = e.clientY - down.y
    if (armed() && (Math.abs(dx) >= DRAG_MIN || Math.abs(dy) >= DRAG_MIN)) {
      var s = relPos(down.el, down.x, down.y)
      send({ action: 'dragByOffset', selector: window.__genSelector(down.el),
        dx: Math.round(dx), dy: Math.round(dy), x: s.x, y: s.y,
        label: 'Drag by (' + Math.round(dx) + ', ' + Math.round(dy) + ')' })
      dragged = true
    }
    down = null
  }, true)

  // The nine boxes Assert Map Changed can watch, laid over the map so the tester picks one by
  // pointing at it. The box decides pass/fail — a layer that draws in the corner is invisible to
  // the centre box — so it's worth SEEING before the step is written, not typed in afterwards.
  var REGION_NAMES = ['top-left', 'top', 'top-right', 'left', 'centre', 'right', 'bottom-left', 'bottom', 'bottom-right']

  // Held outside showRegionGrid so EVERY exit can reach it — Escape, the Cancel button, a click
  // off the map, and the toolbar's own Pause/Stop/Assert buttons. Without this the grid could be
  // left painted over the page after assert mode had already been switched off.
  var gridClose = null
  function closeRegionGrid() { var f = gridClose; gridClose = null; if (f) f() }
  // Abandon the whole pending check: boxes away, assert mode off, toolbar back to '✓ Assert'.
  function cancelPick() { closeRegionGrid(); setAssert(false); if (renderBar) renderBar() }

  function showRegionGrid(el) {
    closeRegionGrid()
    var r = el.getBoundingClientRect()
    if (!r.width || !r.height) return

    var wrap = document.createElement('div')
    wrap.id = '__recGrid'
    wrap.style.cssText = 'position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height +
      'px;z-index:2147483646;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);' +
      'font:12px system-ui,sans-serif'

    // The tip is a SIBLING, not a child: inside the grid it would lay out as a tenth cell.
    // It carries a real Cancel button — Escape alone is invisible, and a tester who wants to zoom
    // the map first has no reason to guess at a keyboard shortcut.
    var tip = document.createElement('div')
    tip.id = '__recGridTip'
    tip.style.cssText = 'position:fixed;left:' + r.left + 'px;top:' + Math.max(0, r.top - 30) +
      'px;z-index:2147483647;background:#222;color:#fff;padding:4px 6px 4px 10px;border-radius:6px;' +
      'font:12px system-ui,sans-serif;display:flex;align-items:center;gap:8px'
    var tipText = document.createElement('span')
    tipText.textContent = 'Click the part to watch'
    var btnCancel = document.createElement('button')
    btnCancel.id = '__recGridCancel'
    btnCancel.textContent = '✕ Cancel'
    btnCancel.style.cssText = 'cursor:pointer;border:none;border-radius:999px;padding:3px 10px;' +
      'font:inherit;color:#fff;background:rgba(255,255,255,.18)'
    btnCancel.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation()
      cancelPick()
    }, true)
    tip.appendChild(tipText); tip.appendChild(btnCancel)

    function close() {
      wrap.remove(); tip.remove()
      document.removeEventListener('keydown', onKey, true)
    }
    function onKey(ev) { if (ev.key === 'Escape') { ev.preventDefault(); cancelPick() } }
    document.addEventListener('keydown', onKey, true)
    gridClose = close

    var idle = 'rgba(0,0,0,0.12)'
    REGION_NAMES.forEach(function (name) {
      var cell = document.createElement('div')
      cell.textContent = name
      cell.style.cssText = 'border:1px dashed rgba(255,255,255,0.85);box-shadow:inset 0 0 0 1px rgba(0,0,0,0.35);' +
        'background:' + idle + ';color:#fff;text-shadow:0 1px 2px #000;display:flex;align-items:center;' +
        'justify-content:center;cursor:pointer;user-select:none'
      cell.addEventListener('mouseenter', function () { cell.style.background = 'rgba(80,160,255,0.45)' })
      cell.addEventListener('mouseleave', function () { cell.style.background = idle })
      cell.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation()
        closeRegionGrid()
        var msel = window.__genSelector(el)
        send({ action: 'assertMapChanged', selector: msel, region: name,
          label: 'Assert map changed: ' + name + ' of ' + msel })
        setAssert(false)
        if (renderBar) renderBar()
      }, true)
      wrap.appendChild(cell)
    })

    document.body.appendChild(wrap)
    document.body.appendChild(tip)
  }

  document.addEventListener('click', function (e) {
    if (!armed()) return
    var t = e.target; if (inBar(t)) return
    // Assert mode: don't perform the click — mark the target as a visibility check
    // (the success-notification case) and emit an assertVisible step. One-shot.
    // A click anywhere else closes an open Assert menu, and is swallowed rather than recorded —
    // dismissing a menu is not an action the tester meant to put in the script.
    var openMenu = document.getElementById('__recAssertMenu')
    if (openMenu && openMenu.style.display === 'flex') {
      openMenu.style.display = 'none'
      e.preventDefault(); e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      return
    }
    // Boxes are up and the click landed somewhere else (inBar already let the grid's own clicks
    // through): the tester wants out — to pan, to zoom, to go do something first. Cancel rather
    // than record that click, which they only made to escape the picker.
    if (gridClose) {
      e.preventDefault(); e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      cancelPick()
      return
    }
    if (assertMode()) {
      e.preventDefault(); e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      if (assertKind() === 'region') {
        // On a live map, watch the map CONTAINER rather than whatever child was clicked — the
        // canvas, an overlay or a control all sit inside it, and the container is the stable
        // element to screenshot. Anything else (a modal, a chart, a panel) is watched as itself.
        var ahit = findMap(t)
        showRegionGrid(ahit ? ((ahit.map.getTargetElement && ahit.map.getTargetElement()) || ahit.map.getViewport()) : t)
        return   // stays in assert mode until a box is picked
      }
      var asel = window.__genSelector(t)
      send({ action: 'assertVisible', selector: asel, label: 'Assert visible: ' + (labelOf(t) || asel) })
      setAssert(false)
      if (renderBar) renderBar()
      return
    }
    if (dragged) { dragged = false; return }   // this click is the tail end of a drag
    // A native <select> is recorded by its selectOption step alone. Opening the list fires a
    // click, and Chromium fires another when it closes, so one pick used to land as three steps
    // — and neither click does anything at replay, since selectOption picks without opening it.
    // Custom div-based dropdowns are unaffected: they still record the clicks they need.
    if (t.tagName === 'SELECT') return
    maybeSmartWait(t)   // may emit a "wait for the container that just appeared" first
    if (t.tagName === 'CANVAS') {
      // Map controls are real DOM buttons, so gating on CANVAS keeps them recording as
      // normal clicks — only the map surface itself becomes a coordinate.
      var hit = findMap(t), ll = hit && lonLatAt(hit.map, e)
      if (ll) {
        // recenter:true + the recorded zoom is what makes this resolution-independent —
        // replay puts the point dead centre at a known level instead of hoping it's on screen.
        var zl = mapZoomOf(hit)
        send({ action: 'pinCoordinate', lat: +ll[1].toFixed(6), lng: +ll[0].toFixed(6),
          zoom: zl == null ? '' : zl, recenter: true, mapVar: hit.name,
          label: 'Pin ' + ll[1].toFixed(5) + ', ' + ll[0].toFixed(5) })
      } else {
        var p = relPos(t, e.clientX, e.clientY)
        send({ action: 'clickAt', selector: window.__genSelector(t), x: p.x, y: p.y,
          label: 'Click map @ (' + p.x + ', ' + p.y + ')' })
      }
    } else {
      send({ action: 'click', selector: window.__genSelector(t), label: labelOf(t) })
      maybeLayerAssert()   // did this click switch a map layer on or off?
    }
  }, true)

  // Coalesce a wheel-zoom gesture (many events) into ONE step with the summed delta.
  document.addEventListener('wheel', function (e) {
    if (!armed() || assertMode()) return
    var t = e.target; if (inBar(t)) return
    wheelAcc += e.deltaY; wheelEl = t
    if (wheelTimer) clearTimeout(wheelTimer)
    wheelTimer = setTimeout(function () {
      var d = Math.round(wheelAcc); wheelAcc = 0
      if (!d || !wheelEl) return
      // On a map, record the LEVEL the gesture settled on, not the wheel delta: a replayed
      // wheel zooms toward the cursor, so the same delta lands on a different view. The 450ms
      // debounce is already past OL's 250ms zoom animation, so getZoom() has settled.
      var hit = findMap(wheelEl), z = hit ? mapZoomOf(hit) : null
      if (z != null) {
        send({ action: 'mapZoom', zoom: z, mapVar: hit.name, label: 'Map zoom to level ' + z })
      } else {
        send({ action: 'zoom', selector: window.__genSelector(wheelEl), deltaY: d, times: 1,
          label: (d < 0 ? 'Zoom in' : 'Zoom out') + ' (' + d + ')' })
      }
      wheelEl = null
    }, 450)
  }, true)

  document.addEventListener('change', function (e) {
    if (!armed() || assertMode()) return
    var t = e.target; if (inBar(t)) return
    var tn = t && t.tagName
    if (tn === 'SELECT') {
      // Name the option that was CHOSEN — its visible text is often not its value, and the
      // value is already on the card, so repeating it teaches the tester nothing.
      var opt = t.options && t.options[t.selectedIndex]
      var chose = opt ? norm(opt.textContent) : ''
      var fld = labelOf(t)
      send({ action: 'selectOption', selector: window.__genSelector(t), value: t.value,
        label: (chose ? fld + ': ' + chose : fld).slice(0, 60) })
      return
    }
    if (tn === 'INPUT' || tn === 'TEXTAREA') {
      var type = ((t.getAttribute('type') || 'text') + '').toLowerCase()
      if (['checkbox', 'radio', 'file', 'button', 'submit'].indexOf(type) >= 0) return
      // Keyboard edits are already captured by the 'input' listener as a `type` step;
      // reaching here means the value arrived another way (autofill, a date picker).
      if (typeEl === t) { flushType(); return }
      if (t.__recTyped === t.value) return
      send({ action: 'fill', selector: window.__genSelector(t), value: t.value, label: labelOf(t) })
    }
  }, true)

  document.addEventListener('keydown', function (e) {
    if (!armed() || assertMode()) return
    var t = e.target; if (inBar(t)) return
    if (['Enter', 'Tab', 'Escape'].indexOf(e.key) >= 0) {
      flushType()   // Enter-to-search: the typing must be recorded before the key
      send({ action: 'pressKey', selector: window.__genSelector(t), key: e.key, label: e.key })
    }
  }, true)

  function buildBar() {
    var existing = document.getElementById('__recBar'); if (existing) existing.remove()
    var bar = document.createElement('div'); bar.id = '__recBar'
    // Compact pill, bottom-centre — stays clear of the site's own top header.
    bar.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;' +
      'display:inline-flex;align-items:center;gap:10px;background:#1b1b2b;color:#fff;' +
      'font:600 13px system-ui,-apple-system,sans-serif;padding:7px 9px 7px 12px;border-radius:999px;' +
      'box-shadow:0 6px 24px rgba(0,0,0,.5);cursor:grab;user-select:none'

    var grip = document.createElement('span')
    grip.textContent = '⠿'; grip.title = 'Drag to move'
    grip.style.cssText = 'opacity:.5;font-size:14px;letter-spacing:-1px'
    var dot = document.createElement('span')

    // Three controls. Pause flips the armed flag WITHOUT calling __recordDone, so the
    // tester can pan the map / re-pick a pin / re-login without it being recorded, then
    // Resume right where they left off. Assert marks the next click as a visibility
    // check. Only Stop & save ends the whole session.
    function mkBtn() { var b = document.createElement('button'); b.style.cssText = 'cursor:pointer;border:none;border-radius:999px;padding:6px 13px;font:inherit;color:#fff'; return b }
    var btnMain = mkBtn()
    var btnAssert = mkBtn(); btnAssert.id = '__recAssertBtn'
    var btnStop = mkBtn()
    var info = document.createElement('span'); info.id = '__recCount'; info.style.cssText = 'opacity:.85;padding-right:4px'
    info.textContent = getCount() + ' steps'

    // Assert opens a menu instead of arming one fixed check. It sits inside #__recBar, so inBar()
    // already keeps its own clicks out of the recording.
    var menu = document.createElement('div')
    menu.id = '__recAssertMenu'
    menu.style.cssText = 'position:absolute;bottom:calc(100% + 10px);left:50%;transform:translateX(-50%);' +
      'display:none;flex-direction:column;gap:2px;background:#1b1b2b;color:#fff;border-radius:12px;padding:6px;' +
      'box-shadow:0 6px 24px rgba(0,0,0,.5);min-width:250px;cursor:default;text-align:left'

    function mkItem(title, sub, kind, fn) {
      var b = document.createElement('button')
      b.style.cssText = 'display:block;width:100%;text-align:left;cursor:pointer;border:none;' +
        'background:transparent;color:#fff;font:inherit;padding:8px 10px;border-radius:8px'
      var t1 = document.createElement('div'); t1.textContent = title
      var t2 = document.createElement('div'); t2.textContent = sub
      t2.style.cssText = 'font-weight:400;font-size:11px;opacity:.65;margin-top:2px'
      b.appendChild(t1); b.appendChild(t2)
      b.addEventListener('mouseenter', function () { b.style.background = 'rgba(255,255,255,.12)' })
      b.addEventListener('mouseleave', function () { b.style.background = 'transparent' })
      b.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation()
        if (fn) return fn()              // the item does its own thing instead of arming a click
        setAssertKind(kind); setAssert(true)
        menu.style.display = 'none'
        render()
      }, true)
      return b
    }

    // The third check can't be "now click the thing" like the other two: a layer's name lives on
    // the MAP, not in the tree the tester is reading — and it only counts as drawing at a zoom
    // where it actually paints. So the menu asks the map what it is painting RIGHT NOW and the
    // tester picks from that. Whatever they pick is true at the moment they pick it.
    var pickGen = 0   // a slow snapshot must not overwrite a menu that has moved on

    function fillMenu() {
      pickGen++
      menu.innerHTML = ''
      menu.appendChild(mkItem('✓ Element is visible', 'A message, a button, a modal — click it', 'visible'))
      menu.appendChild(mkItem('▦ Part of the screen repainted', 'A map or panel — then pick one of nine boxes', 'region'))
      menu.appendChild(mkItem('🗺 A map layer is drawing', 'Pick from what the map is painting now', null, showLayerPicker))
    }

    function showLayerPicker() {
      var gen = ++pickGen
      var head = document.createElement('div')
      head.style.cssText = 'font-size:11px;opacity:.65;padding:6px 10px'
      head.textContent = 'Reading the map…'
      menu.innerHTML = ''
      menu.appendChild(head)
      snapLayers(function (snap) {
        if (gen !== pickGen) return
        var names = layerChoices(snap)
        head.textContent = (!snap || snap.error) ? 'No map found on this page.'
          : names.length ? 'Painting right now — pick the one you switched on'
            : 'Nothing is painting. Zoom to where the layer shows, then try again.'
        var list = document.createElement('div')
        list.style.cssText = 'max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:2px'
        names.forEach(function (n) {
          list.appendChild(mkItem('\uD83D\uDDFA ' + n, 'Check this layer is drawing', null, function () {
            send({ action: 'assertMapLayer', layer: n, visible: true, label: 'Assert map layer: ' + n })
            menu.style.display = 'none'; fillMenu(); render()
          }))
        })
        menu.appendChild(list)
        menu.appendChild(mkItem('\u2190 Back', 'The other checks', null, fillMenu))
      })
    }
    fillMenu()

    function render() {
      if (armed()) {
        dot.textContent = '●'; dot.style.color = '#EF4444'
        btnMain.textContent = '⏸ Pause'
      } else {
        dot.textContent = getCount() ? '❚❚' : '○'; dot.style.color = getCount() ? '#F59E0B' : '#9CA3AF'
        btnMain.textContent = getCount() ? '▶ Resume' : '▶ Start Recording'
      }
      btnMain.style.background = '#6C63FF'
      // Assert applies only while recording; dim it when paused/stopped.
      var on = assertMode()
      btnAssert.textContent = on ? (assertKind() === 'region' ? '▦ Click the area…' : '✓ Click target…') : '✓ Assert ▾'
      btnAssert.style.background = on ? '#F59E0B' : 'rgba(255,255,255,.14)'
      btnAssert.style.opacity = armed() ? '1' : '.45'
      btnStop.textContent = '■ Stop & save'; btnStop.style.background = '#EF4444'
    }
    renderBar = render

    btnMain.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation()
      setArmed(!armed())
      if (!armed()) { setAssert(false); closeRegionGrid() }   // leaving record mode clears a pending assert
      render()
    }, true)

    btnAssert.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation()
      if (!armed()) return             // assert is a recording-time check
      // Already waiting for a target → this click cancels it. Otherwise offer the two checks.
      if (assertMode()) { setAssert(false); closeRegionGrid(); menu.style.display = 'none'; render(); return }
      menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex'
      if (menu.style.display === 'flex') fillMenu()   // reopening starts at the three checks
      render()
    }, true)

    btnStop.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation()
      setArmed(false); setAssert(false); closeRegionGrid()
      render(); info.textContent = '✓ ' + getCount() + ' saved'
      try { window.__recordDone() } catch (e) {}
    }, true)

    // Drag-to-reposition (so it can be moved off whatever it covers on any layout).
    var drag = false, sx = 0, sy = 0, ox = 0, oy = 0
    bar.addEventListener('mousedown', function (ev) {
      if (ev.target.closest && ev.target.closest('button')) return
      var r = bar.getBoundingClientRect()
      drag = true; sx = ev.clientX; sy = ev.clientY; ox = r.left; oy = r.top
      bar.style.transform = 'none'; bar.style.left = r.left + 'px'; bar.style.top = r.top + 'px'; bar.style.bottom = 'auto'
      bar.style.cursor = 'grabbing'
      ev.preventDefault(); ev.stopPropagation()
    }, true)
    document.addEventListener('mousemove', function (ev) {
      if (!drag) return
      var maxX = window.innerWidth - bar.offsetWidth, maxY = window.innerHeight - bar.offsetHeight
      bar.style.left = Math.max(0, Math.min(maxX, ox + ev.clientX - sx)) + 'px'
      bar.style.top = Math.max(0, Math.min(maxY, oy + ev.clientY - sy)) + 'px'
      ev.preventDefault()
    }, true)
    document.addEventListener('mouseup', function () { if (drag) { drag = false; bar.style.cursor = 'grab' } }, true)

    bar.appendChild(grip); bar.appendChild(dot)
    bar.appendChild(btnMain); bar.appendChild(btnAssert); bar.appendChild(btnStop)
    bar.appendChild(info); bar.appendChild(menu)
    document.documentElement.appendChild(bar)
    render()
  }

  if (document.body) buildBar()
  else document.addEventListener('DOMContentLoaded', buildBar)
}
