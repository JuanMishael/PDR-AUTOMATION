import { useEffect, useState, useRef } from 'react'
import { ACTION_DEFS, ACTION_CATEGORIES, actionsForPlatform } from '../components/actionDefs'
import { confirmDialog } from '../lib/confirm'
import { TOKEN_GROUPS } from '../lib/tokens'
import { useTab, useTabFocus } from '../lib/tabs'
import ApiWorkspace from './ApiWorkspace'
import CopyToProject from '../components/CopyToProject'
import NativePickButton from '../components/NativePickButton'
import ImageDrop from '../components/ImageDrop'
import CodeArea from '../components/CodeArea'
import { expandUnits as expandUnitsIn, isBlockEnd, isBlockStart, placeAfter, unitRange } from '../lib/stepUnits'

// ponytail: one recording at a time across all tabs, because captured steps stream on one shared
// channel. Tag recorder events with a key, like runs, if two at once is ever wanted.
let recorderBusy = false

// Default keyword per action category
const CATEGORY_KEYWORD = {
  Navigation: 'Given',
  Interaction: 'When',
  Mouse: 'When',
  Assertions: 'Then',
  Waits: 'When',
  Flow: 'When',
  Variables: 'When',
  Util: 'When'
}

// Group markers wrap a range of steps (loopStart/loopEnd are legacy repeat-group aliases).
const isGroupStart = a => a === 'groupStart' || a === 'loopStart'
const isGroupEnd = a => a === 'groupEnd' || a === 'loopEnd'
// Blocks = groups OR if-conditionals. Used for depth/indent/nesting/drag so an If-block moves,
// selects, deletes and nests as one unit just like a group. `elseStart` is depth-NEUTRAL (a divider
// inside an if-block), so it's neither a start nor an end.

// Does the if-block opening at startIdx already have an Else divider at its own level?
function blockHasElse(steps, startIdx) {
  let depth = 1
  for (let j = startIdx + 1; j < steps.length; j++) {
    const a = steps[j].action
    if (a === 'ifStart') depth++
    else if (a === 'ifEnd') { depth--; if (depth === 0) return false }
    else if (a === 'elseStart' && depth === 1) return true
  }
  return false
}

const KEYWORD_COLOR = {
  Given: '#3B82F6',
  When: '#F59E0B',
  Then: '#10B981',
  And:  '#6B7280'
}

// Turn a recorded action payload into step params (keyword + action-specific fields)
function buildRecordedParams(p) {
  // The recorder's payload IS the params — everything but the keys that are transport only:
  // the action itself, the card's label, and `smart` (which becomes the _smart flag).
  // Copying beats a per-action whitelist, which silently dropped the params of any action
  // nobody remembered to add a branch for: that's how `type` steps arrived on the canvas with
  // a blank selector and nothing to type.
  const { action, label, smart, ...rest } = p
  const keyword = action === 'navigate' ? 'Given' : action.indexOf('assert') === 0 ? 'Then' : 'When'
  const params = { _keyword: keyword, ...rest }
  // Flagged _smart so the card shows the wait was auto-suggested (the tester can delete it).
  if (action === 'waitForSelector') { params.state = p.state || 'visible'; params._smart = !!smart }
  // A layer check the recorder worked out from the map is a suggestion too: same badge, and
  // the tester deletes it if the toggle wasn't what they were testing.
  if (action === 'assertMapLayer') params._smart = !!smart
  return params
}

// ─── Test Selector Button ─────────────────────────────────────────────────────

function TestSelectorButton({ selector, baseUrl, browser, mobile = false, priorSteps = [], setupSteps = [], onUse, onUseFallback, onUseChain }) {
  const [open, setOpen]         = useState(false)
  const [url, setUrl]           = useState('')
  const [testing, setTesting]   = useState(false)
  const [result, setResult]     = useState(null)
  const [runFromTop, setRunFromTop] = useState(true)
  const ref = useRef(null)

  // Strengthen: dedupe each match's candidate selectors into one ranked list so an
  // ambiguous selector (0 or many matches) can be swapped for a unique, robust one.
  const strengthenOptions = (() => {
    if (!result?.elements) return []
    const seen = {}, list = []
    for (const el of result.elements) for (const c of (el.candidates || [])) {
      if (!seen[c.selector]) { seen[c.selector] = true; list.push(c) }
    }
    return list.filter(c => c.selector !== selector)
  })()

  const hasPriorSteps = priorSteps.length > 0

  // Pre-fill URL when opening
  function toggle() {
    if (!open) {
      setUrl(baseUrl || '')
      setResult(null)
      setRunFromTop(true)
    }
    setOpen(o => !o)
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handle(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  async function runTest() {
    if (!selector?.trim()) return
    const replay = runFromTop && hasPriorSteps
    setTesting(true)
    setResult(null)
    try {
      const res = await window.api.testSelector({
        url,
        selector,
        browser: browser || 'chromium',
        mobile: !!mobile,
        baseUrl: baseUrl || '',
        steps: replay ? priorSteps : [],
        setupSteps,                       // login/prereq chain — replayed best-effort to reach gated pages
        runSteps: replay
      })
      setResult(res)
    } catch (e) {
      setResult({ ok: false, error: e?.message || 'Unexpected error — check DevTools console' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        onClick={toggle}
        title="Test this selector — optionally after running the steps above it"
        style={{
          padding: '0 8px', height: 30, borderRadius: 6, fontSize: 12, fontWeight: 600,
          background: open ? 'var(--accent-dim)' : 'var(--surface2)',
          border: `1px solid ${open ? 'rgba(108,99,255,0.3)' : 'var(--border)'}`,
          color: open ? 'var(--accent)' : 'var(--text-muted)', cursor: 'pointer',
          whiteSpace: 'nowrap'
        }}>
        ⊙ Test
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 36, right: 0, zIndex: 200,
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 10, padding: 14, width: 320,
          boxShadow: '0 8px 32px rgba(0,0,0,0.4)'
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
            Test Selector
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Selector</div>
          <div style={{
            background: 'var(--surface2)', border: '1px solid var(--border)',
            borderRadius: 6, padding: '6px 10px', fontSize: 12, fontFamily: 'monospace',
            color: 'var(--accent)', marginBottom: 10, wordBreak: 'break-all'
          }}>
            {selector || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>no selector entered</span>}
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>URL to test on</div>
          <input
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder="https://yourapp.com/login"
            onKeyDown={e => e.key === 'Enter' && runTest()}
            style={{ fontSize: 12, marginBottom: 10, width: '100%' }}
          />

          {hasPriorSteps && (
            <label style={{
              display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 10,
              padding: '8px 10px', borderRadius: 6, cursor: 'pointer',
              background: runFromTop ? 'var(--accent-dim)' : 'var(--surface2)',
              border: `1px solid ${runFromTop ? 'rgba(108,99,255,0.3)' : 'var(--border)'}`
            }}>
              <input type="checkbox" checked={runFromTop}
                onChange={e => setRunFromTop(e.target.checked)}
                style={{ width: 'auto', marginTop: 2 }} />
              <span style={{ fontSize: 11, lineHeight: 1.4, color: 'var(--text)' }}>
                Run the <strong>{priorSteps.length}</strong> step{priorSteps.length !== 1 ? 's' : ''} above first,
                then test
                <span style={{ display: 'block', color: 'var(--text-muted)', marginTop: 2 }}>
                  Needed for elements that only appear mid-flow (e.g. a modal after login).
                </span>
              </span>
            </label>
          )}

          <button
            onClick={runTest}
            disabled={testing || !selector?.trim()}
            className="btn-primary"
            style={{ width: '100%', fontSize: 12, padding: '7px 0' }}>
            {testing ? '⏳ Testing…' : '▶ Run Test'}
          </button>

          {result && (
            <div style={{ marginTop: 10 }}>
              {result.ok ? (
                <>
                  {result.ranSteps > 0 && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                      Ran {result.ranSteps} step{result.ranSteps !== 1 ? 's' : ''} above, then tested:
                    </div>
                  )}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
                    padding: '6px 10px', borderRadius: 6,
                    background: result.count > 0 ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                    border: `1px solid ${result.count > 0 ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`
                  }}>
                    <span style={{ fontSize: 15 }}>{result.count > 0 ? '✓' : '✗'}</span>
                    <span style={{ fontSize: 13, fontWeight: 700,
                      color: result.count > 0 ? '#10B981' : '#EF4444' }}>
                      {result.count > 0
                        ? `${result.count} element${result.count !== 1 ? 's' : ''} found`
                        : 'No elements found'}
                    </span>
                  </div>

                  {result.elements.map((el, i) => (
                    <div key={i} style={{
                      background: 'var(--surface2)', border: '1px solid var(--border)',
                      borderRadius: 6, padding: '6px 10px', marginBottom: 4, fontSize: 11
                    }}>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 3, alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontFamily: 'monospace', color: 'var(--accent)' }}>
                          &lt;{el.tag}&gt;
                        </span>
                        {el.id && (
                          <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>#{el.id}</span>
                        )}
                        <span style={{
                          marginLeft: 'auto', padding: '1px 6px', borderRadius: 999, fontSize: 10, fontWeight: 700,
                          background: el.visible ? 'rgba(16,185,129,0.15)' : 'rgba(156,163,175,0.2)',
                          color: el.visible ? '#10B981' : '#6B7280'
                        }}>
                          {el.visible ? 'visible' : 'hidden'}
                        </span>
                      </div>
                      {el.text && (
                        <div style={{ color: 'var(--text-muted)', overflow: 'hidden',
                          textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          "{el.text}"
                        </div>
                      )}
                      {el.class && (
                        <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)',
                          fontSize: 10, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          .{el.class.split(' ').join(' .')}
                        </div>
                      )}
                    </div>
                  ))}

                  {result.count > result.elements.length && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 4 }}>
                      +{result.count - result.elements.length} more — consider a more specific selector
                    </div>
                  )}

                  {result.count !== 1 && strengthenOptions.length > 0 && (onUse || onUseFallback) && (
                    <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                        🛠 Strengthen this selector
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, lineHeight: 1.4 }}>
                        Unique selectors that pin a single matched element — pick one to replace your selector.
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {strengthenOptions.slice(0, 6).map(c => (
                          <div key={c.selector} style={{
                            border: '1px solid rgba(16,185,129,0.4)', borderRadius: 8, padding: '7px 9px',
                            background: 'rgba(16,185,129,0.06)'
                          }}>
                            <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--accent)',
                              wordBreak: 'break-all', marginBottom: 6 }}>{c.selector}</div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {onUse && (
                                <button onClick={() => {
                                  onUse(c.selector)
                                  const alt = onUseFallback ? bestFallback(strengthenOptions, c.selector) : null
                                  if (alt) onUseFallback(alt.selector)
                                  if (onUseChain) onUseChain(healingChain(strengthenOptions, c.selector, alt?.selector))
                                  setOpen(false)
                                }} className="btn-primary"
                                  style={{ fontSize: 11, padding: '4px 10px' }}>Use</button>
                              )}
                              {onUseFallback && (
                                <button onClick={() => onUseFallback(c.selector)} className="btn-ghost"
                                  title="Set as the Alt Selector fallback (.or())"
                                  style={{ fontSize: 11, padding: '4px 10px' }}>+ fallback</button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{
                  padding: '8px 10px', borderRadius: 6, fontSize: 12,
                  background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
                  color: '#EF4444'
                }}>
                  ✗ {result.error}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Pick Button (element picker) ─────────────────────────────────────────────

function PickButton({ baseUrl, browser, mobile = false, priorSteps = [], setupSteps = [], onPicked, onPickedFallback, onPickedChain }) {
  const [picking, setPicking] = useState(false)
  const [msg, setMsg] = useState(null)
  const [candidates, setCandidates] = useState(null)   // non-null → chooser open
  const ref = useRef(null)

  // Close the chooser on outside click
  useEffect(() => {
    if (!candidates) return
    function handle(e) { if (ref.current && !ref.current.contains(e.target)) setCandidates(null) }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [candidates])

  async function pick() {
    if (!baseUrl?.trim()) { setMsg({ type: 'err', text: 'Set a Base URL in the profile first' }); return }
    setPicking(true)
    setMsg(null)
    try {
      const res = await window.api.pickElement({
        url: baseUrl,
        browser: browser || 'chromium',
        mobile: !!mobile,
        baseUrl: baseUrl || '',
        steps: priorSteps,
        setupSteps,                       // login/prereq chain — replayed best-effort to reach gated pages
        runSteps: priorSteps.length > 0
      })
      if (res?.ok) {
        const list = res.candidates || []
        // More than one viable selector → let the tester choose the most robust one.
        if (list.length > 1) {
          setCandidates(list)
        } else {
          onPicked(res.selector)
          setMsg({ type: 'ok', text: `Captured <${res.tag}>${res.ranSteps ? ` (after ${res.ranSteps} steps)` : ''}` })
          setTimeout(() => setMsg(null), 4000)
        }
      } else if (res?.cancelled) {
        setMsg(null)
      } else {
        setMsg({ type: 'err', text: res?.error || 'Could not capture element' })
      }
    } catch (e) {
      setMsg({ type: 'err', text: e?.message || 'Picker error — check DevTools console' })
    } finally {
      setPicking(false)
    }
  }

  function use(sel) {
    onPicked(sel)
    let withFallback = false
    const alt = onPickedFallback ? bestFallback(candidates, sel) : null
    if (alt) { onPickedFallback(alt.selector); withFallback = true }
    // Auto self-healing chain from the remaining unique candidates.
    let chainN = 0
    if (onPickedChain) {
      const chain = healingChain(candidates, sel, alt?.selector)
      onPickedChain(chain); chainN = chain.length
    }
    setCandidates(null)
    const extra = [withFallback && 'fallback', chainN && `${chainN} healing`].filter(Boolean).join(' + ')
    setMsg({ type: 'ok', text: extra ? `Selector + ${extra} set` : 'Selector set' })
    setTimeout(() => setMsg(null), 3500)
  }

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        onClick={pick}
        disabled={picking}
        title="Open the page and click the element — its selector is captured for you"
        style={{
          padding: '0 8px', height: 30, borderRadius: 6, fontSize: 12, fontWeight: 600,
          background: picking ? 'var(--accent-dim)' : 'var(--surface2)',
          border: `1px solid ${picking ? 'rgba(108,99,255,0.3)' : 'var(--border)'}`,
          color: picking ? 'var(--accent)' : 'var(--text-muted)',
          cursor: picking ? 'default' : 'pointer', whiteSpace: 'nowrap'
        }}>
        {picking ? '◎ Opening…' : '🎯 Pick'}
      </button>

      {candidates && (
        <SelectorChooser
          title="Choose a robust selector"
          candidates={candidates}
          onUse={use}
          onFallback={onPickedFallback ? (sel => { onPickedFallback(sel); setMsg({ type: 'ok', text: 'Fallback set' }) }) : null}
          onClose={() => setCandidates(null)}
        />
      )}

      {msg && (
        <div style={{
          position: 'absolute', top: 36, right: 0, zIndex: 200, width: 210,
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
          padding: '8px 10px', fontSize: 11, lineHeight: 1.4,
          color: msg.type === 'err' ? '#EF4444' : '#10B981',
          boxShadow: '0 8px 24px rgba(0,0,0,0.35)'
        }}>
          {msg.type === 'err' ? '✗ ' : '✓ '}{msg.text}
        </div>
      )}
    </div>
  )
}

// Collections a scenario actually references — via a {{Name.field}} token or a repeating group's
// collectionId — so the Run picker lists only relevant sets, not every collection in the DB.
function collectionsUsedInSteps(steps, collections) {
  if (!collections.length) return []
  const names = new Set(), ids = new Set()
  const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g
  for (const s of steps || []) {
    let p; try { p = typeof s.params === 'string' ? JSON.parse(s.params) : (s.params || {}) } catch { p = {} }
    if (p.collectionId) ids.add(String(p.collectionId))
    for (const v of Object.values(p)) {
      if (typeof v !== 'string') continue
      let m; TOKEN.lastIndex = 0
      while ((m = TOKEN.exec(v))) {
        const raw = m[1].trim(), dot = raw.indexOf('.')
        if (dot > 0) names.add(raw.slice(0, dot).trim().toLowerCase())
      }
    }
  }
  return collections.filter(c => ids.has(String(c.id)) || names.has(c.name.toLowerCase()))
}

// "Run against" data-set picker beside each Run button — one compact select so the tester chooses
// positive/negative BEFORE running (not after, on the run screen). A set is one coherent row, so the
// choice is per-run. Auto (null) = each collection's first positive set. Hidden when no sets apply.
function RunDataPicker({ options, value, onChange, compact = false }) {
  if (!options || !options.length) return null
  const fs = compact ? 11 : 12
  return (
    <select value={value || ''} onChange={e => onChange(e.target.value || null)}
      title="Data set to run against. Auto = each collection's first positive set."
      style={{ fontSize: fs, maxWidth: 220, padding: compact ? '4px 8px' : '6px 10px', cursor: 'pointer' }}>
      <option value="">🧪 Auto — first positive</option>
      {options.map(o => <option key={o.id} value={o.id}>🧪 {o.label}</option>)}
    </select>
  )
}

// Best auto-fallback for a chosen primary: a DIFFERENT unique candidate, preferring a
// different strategy (kind) so the .or() is genuine redundancy, not a near-duplicate.
// All candidates derive from the same clicked element, so any of them re-finds it.
function bestFallback(candidates, primarySel) {
  if (!candidates) return null
  const primary = candidates.find(c => c.selector === primarySel)
  const uniques = candidates.filter(c => c.count === 1 && c.selector !== primarySel)
  return uniques.find(c => c.kind !== primary?.kind) || uniques[0] || null
}

// Self-healing chain: every OTHER unique candidate (all derive from the same clicked
// element, so any re-finds it), one per kind so the chain is genuine redundancy, capped.
// Excludes the chosen primary and the manual fallback. Feeds params.selectorChain.
function healingChain(candidates, primarySel, fallbackSel) {
  if (!candidates) return []
  const skip = new Set([primarySel, fallbackSel])
  const out = [], kinds = new Set()
  for (const c of candidates) {
    if (c.count !== 1 || skip.has(c.selector) || kinds.has(c.kind)) continue
    kinds.add(c.kind); out.push(c.selector)
    if (out.length >= 3) break
  }
  return out
}

// Shared ranked-candidate list used by both Pick (choose a robust selector) and
// Test → Strengthen (disambiguate a selector that matched 0 or many elements).
// First unique candidate is flagged ★ recommended.
function SelectorChooser({ title, candidates, onUse, onFallback, onClose }) {
  const firstUnique = candidates.findIndex(c => c.count === 1)
  return (
    <div style={{
      position: 'absolute', top: 36, right: 0, zIndex: 300, width: 340,
      background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10,
      padding: 12, boxShadow: '0 10px 36px rgba(0,0,0,0.45)'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
          {title}
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 15 }}>×</button>
      </div>
      <div style={{ display: 'grid', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
        {candidates.map((c, i) => {
          const unique = c.count === 1
          return (
            <div key={c.selector} style={{
              border: `1px solid ${i === firstUnique ? 'rgba(16,185,129,0.4)' : 'var(--border)'}`,
              borderRadius: 8, padding: '7px 9px',
              background: i === firstUnique ? 'rgba(16,185,129,0.06)' : 'var(--surface2)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 999,
                  color: unique ? '#10B981' : '#F59E0B',
                  background: unique ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)'
                }}>
                  {unique ? '✓ 1 match' : `⚠ ${c.count} matches`}
                </span>
                {i === firstUnique && <span style={{ fontSize: 10, color: '#10B981', fontWeight: 700 }}>★ recommended</span>}
              </div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--accent)', wordBreak: 'break-all', marginBottom: 6 }}>
                {c.selector}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => onUse(c.selector)} className="btn-primary"
                  style={{ fontSize: 11, padding: '4px 10px' }}>Use</button>
                {onFallback && (
                  <button onClick={() => onFallback(c.selector)} className="btn-ghost"
                    title="Set as the Alt Selector fallback (.or())"
                    style={{ fontSize: 11, padding: '4px 10px' }}>+ fallback</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Canvas Step ─────────────────────────────────────────────────────────────

function CanvasStep({ step, index, total, onChange, onDelete, onMove, onRemoveGroupEnd, onAddElse, onRemoveIfBlock, hasElse = false, profile, priorSteps = [], setupSteps = [], collections = [], reloadCollections = null, groupCollectionId = null, indent = 0, groupCollapsed = false, onToggleGroup, onUngroup, expanded = true, onToggleExpand, selected = false, onToggleSelect, dragId = null, overId = null, dragGroupActive = false, active = false, onDragStartStep, onDragOverStep, onDropStep, onDragEndStep, onActivate, onContextMenuStep }) {
  // Drag-and-drop wiring shared by the normal card and the group cards.
  const dragging = dragId === step.id || (dragGroupActive && selected)
  const showDropLine = overId === step.id && dragId && dragId !== step.id
  const dragHandlers = {
    onDragOver: dragId ? (e => { e.preventDefault(); onDragOverStep && onDragOverStep(step.id) }) : undefined,
    onDrop: dragId ? (e => { e.preventDefault(); onDropStep && onDropStep(step.id) }) : undefined,
    onMouseDown: () => onActivate && onActivate(step.id),
    // Right-click anywhere on the card — except inside a field, where the native menu
    // (spellcheck, paste text) is the one you want.
    onContextMenu: (e) => {
      if (!onContextMenuStep || isTyping(e.target)) return
      e.preventDefault(); e.stopPropagation()
      onActivate && onActivate(step.id)
      onContextMenuStep(step.id, e.clientX, e.clientY)
    }
  }
  const gripProps = {
    draggable: true,
    onDragStart: (e) => { e.stopPropagation(); try { e.dataTransfer.effectAllowed = 'move' } catch {} ; onDragStartStep && onDragStartStep(step.id) },
    onDragEnd: () => onDragEndStep && onDragEndStep(),
    title: 'Drag to move',
    style: { cursor: 'grab', color: 'var(--text-muted)', fontSize: 13, flexShrink: 0, userSelect: 'none', padding: '0 2px' }
  }
  const params = typeof step.params === 'string' ? JSON.parse(step.params) : (step.params || {})
  const def = ACTION_DEFS[step.action] || { label: step.action, params: [], category: 'Interaction' }

  const keyword = params._keyword || CATEGORY_KEYWORD[def.category] || 'When'
  const screenshot = !!params._screenshot
  const skipped = !!params._skip
  const netTrace = params._netTrace === true
  const noSettle = params._noSettle === true

  let summary = ''
  try { summary = (def.summary ? def.summary(params) : (params.selector || params.url || '')) || '' } catch { summary = '' }

  function updateParam(key, value) {
    const updated = { ...step, params: { ...params, [key]: value } }
    onChange(updated)
  }

  // Set several params in one update — needed when a single action (e.g. the native picker)
  // fills more than one field at once; calling updateParam twice would use stale `params`.
  function updateParams(patch) {
    onChange({ ...step, params: { ...params, ...patch } })
  }

  function cycleKeyword() {
    const opts = ['Given', 'When', 'Then']
    const next = opts[(opts.indexOf(keyword) + 1) % opts.length]
    updateParam('_keyword', next)
  }

  const isLoop = isGroupStart(step.action) || isGroupEnd(step.action)
  const borderColor = isLoop ? 'var(--accent)' : (KEYWORD_COLOR[keyword] || KEYWORD_COLOR.When)

  // --- Group start: a named, collapsible block with an optional "repeat per data set" ---
  if (isGroupStart(step.action)) {
    const col = collections.find(c => c.id === params.collectionId)
    const grp = params.group || 'positive'
    const grpSets = col ? col.sets.filter(s => grp === 'all' || s.group_type === grp) : []
    const pinnedSet = params.dataSetId ? grpSets.find(s => String(s.id) === String(params.dataSetId)) : null
    const n = pinnedSet ? 1 : grpSets.length
    const repeat = step.action === 'loopStart' || !!params.repeat
    return (
      <div {...dragHandlers} style={{ border: `1px solid ${active ? 'var(--accent)' : 'var(--accent)'}`, borderRadius: 8, marginBottom: 8, marginLeft: indent * 18,
        background: 'var(--accent-dim)', opacity: dragging ? 0.4 : (skipped ? 0.55 : 1),
        boxShadow: showDropLine ? '0 -3px 0 -1px var(--accent)' : (active ? '0 0 0 2px var(--accent)' : undefined) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', flexWrap: 'wrap' }}>
          <span {...gripProps}>⠿</span>
          {onToggleSelect && (
            <input type="checkbox" checked={selected} readOnly
              onClick={e => { e.stopPropagation(); onToggleSelect(e.shiftKey) }} title="Select the whole group (its steps too) · Shift-click to select a range"
              style={{ width: 'auto', flexShrink: 0, cursor: 'pointer', margin: 0 }} />
          )}
          <button onClick={onToggleGroup} title={groupCollapsed ? 'Expand group' : 'Collapse group'}
            style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
            {groupCollapsed ? '▸' : '▾'} ⊞
          </button>
          <input value={step.label || ''} onChange={e => onChange({ ...step, label: e.target.value })}
            placeholder="Group name" style={{ fontFamily: 'var(--font-hand)', fontSize: 15, color: 'var(--ink)',
              background: 'transparent', border: 'none', borderBottom: '1px dashed var(--border)', minWidth: 120 }} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={repeat} onChange={e => updateParam('repeat', e.target.checked)}
              style={{ width: 'auto', margin: 0 }} disabled={step.action === 'loopStart'} />
            🔁 repeat for each data set
          </label>
          {repeat && (
            <>
              <select value={params.collectionId || ''}
                onChange={e => onChange({ ...step, params: { ...params, collectionId: e.target.value, dataSetId: undefined } })}
                style={{ fontSize: 12 }}>
                <option value="">— collection —</option>
                {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={grp}
                onChange={e => onChange({ ...step, params: { ...params, group: e.target.value, dataSetId: undefined } })}
                style={{ fontSize: 12 }}>
                <option value="positive">📗 Positive</option>
                <option value="negative">📕 Negative</option>
                <option value="edge">📒 Edge</option>
                <option value="all">All groups</option>
              </select>
              {col && (
                <select value={params.dataSetId || ''}
                  onChange={e => updateParam('dataSetId', e.target.value || undefined)} style={{ fontSize: 12 }}
                  title="Loop every set, or pin one for a single run">
                  <option value="">↻ all {grp === 'all' ? '' : grp + ' '}sets</option>
                  {grpSets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </>
          )}
          {skipped && (
            <span title="This group is skipped — none of its steps run. Click ⊘ to re-enable."
              style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', background: 'var(--surface2)',
                border: '1px solid var(--border)', borderRadius: 999, padding: '1px 7px' }}>SKIPPED</span>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, alignItems: 'center' }}>
            <button onClick={() => updateParam('_skip', !skipped)}
              title={skipped ? 'Skipped — click to re-enable this group' : 'Skip this whole group (don’t run its steps)'}
              style={{ background: skipped ? 'rgba(245,158,11,0.14)' : 'none',
                border: skipped ? '1px solid rgba(245,158,11,0.4)' : '1px solid transparent',
                color: skipped ? '#F59E0B' : 'var(--text-muted)', borderRadius: 6, padding: '3px 7px', fontSize: 13, cursor: 'pointer' }}>⊘</button>
            <button onClick={() => onMove(step.id, 'up')} title="Move group up"
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer' }}>↑</button>
            <button onClick={() => onMove(step.id, 'down')} title="Move group down"
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer' }}>↓</button>
            <button onClick={onUngroup} title="Remove the group (keep the steps)"
              style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>⊟ Ungroup</button>
          </div>
        </div>
        {repeat && (
          <div style={{ padding: '0 12px 8px', fontSize: 11, color: 'var(--text-muted)' }}>
            {!col ? 'Pick a collection to repeat over.'
              : pinnedSet ? `↻ Steps run once — with set "${pinnedSet.name}"'s {{tokens}}.`
              : `↻ Steps in this group run ${n} time${n !== 1 ? 's' : ''} — once per ${grp === 'all' ? '' : grp + ' '}set, with that set's {{tokens}}.`}
          </div>
        )}
      </div>
    )
  }

  // --- Group end: a thin closing marker (also a drop target → drop here = last in group).
  // Has its own grip (drag moves the whole group, kept balanced) and an ✕ to remove it. ---
  if (isGroupEnd(step.action)) {
    return (
      <div {...dragHandlers} style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: indent * 18,
        marginBottom: 8, padding: '3px 12px', borderLeft: '2px dashed var(--accent)',
        opacity: dragging ? 0.4 : 0.75,
        boxShadow: showDropLine ? '0 -3px 0 -1px var(--accent)' : (active ? '0 0 0 2px var(--accent)' : undefined) }}>
        <span {...gripProps}>⠿</span>
        <span style={{ flex: 1, fontSize: 10, fontWeight: 700, letterSpacing: '0.05em',
          textTransform: 'uppercase', color: 'var(--accent)' }}>⊞ end group</span>
        <button onClick={() => onRemoveGroupEnd && onRemoveGroupEnd(step.id)} title="Remove this group marker"
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
            fontSize: 13, padding: '0 4px', lineHeight: 1 }}>✕</button>
      </div>
    )
  }

  // --- If start: a conditional block. Its condition is evaluated live at run time; the body runs
  // only when it holds (Else, if present, runs otherwise). Distinct purple styling from groups. ---
  if (step.action === 'ifStart') {
    const IF = '#8B5CF6'
    const cond = params.cond || {}
    const setCond = (patch) => updateParam('cond', { ...cond, ...patch })
    const type = cond.type || 'visible'
    const needsSelector = !['url', 'title'].includes(type)
    const needsExpected = ['text', 'value', 'url', 'title'].includes(type)
    const needsMode = ['text', 'value'].includes(type)
    const needsWait = ['visible', 'hidden'].includes(type)
    const ghost = { background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }
    return (
      <div {...dragHandlers} style={{ border: `1px solid ${IF}`, borderRadius: 8, marginBottom: 8, marginLeft: indent * 18,
        background: 'rgba(139,92,246,0.08)', opacity: dragging ? 0.4 : (skipped ? 0.55 : 1),
        boxShadow: showDropLine ? `0 -3px 0 -1px ${IF}` : (active ? `0 0 0 2px ${IF}` : undefined) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', flexWrap: 'wrap' }}>
          <span {...gripProps}>⠿</span>
          {onToggleSelect && (
            <input type="checkbox" checked={selected} readOnly
              onClick={e => { e.stopPropagation(); onToggleSelect(e.shiftKey) }} title="Select the whole If-block (its steps too)"
              style={{ width: 'auto', flexShrink: 0, cursor: 'pointer', margin: 0 }} />
          )}
          <button onClick={onToggleGroup} title={groupCollapsed ? 'Expand' : 'Collapse'}
            style={{ background: 'none', border: 'none', color: IF, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
            {groupCollapsed ? '▸' : '▾'} 🔀
          </button>
          <span style={{ fontWeight: 800, fontSize: 13, color: IF }}>IF</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={!!cond.negate} onChange={e => setCond({ negate: e.target.checked })} style={{ width: 'auto', margin: 0 }} /> NOT
          </label>
          <select value={type} onChange={e => setCond({ type: e.target.value })} style={{ fontSize: 12 }}>
            <option value="visible">is visible</option>
            <option value="hidden">is hidden</option>
            <option value="exists">exists</option>
            <option value="enabled">is enabled</option>
            <option value="checked">is checked</option>
            <option value="text">text</option>
            <option value="value">input value</option>
            <option value="url">URL</option>
            <option value="title">page title</option>
          </select>
          {needsMode && (
            <select value={cond.mode || 'contains'} onChange={e => setCond({ mode: e.target.value })} style={{ fontSize: 12 }}>
              <option value="contains">contains</option>
              <option value="exact">equals</option>
            </select>
          )}
          {skipped && (
            <span title="This block is skipped — none of its steps run."
              style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', background: 'var(--surface2)',
                border: '1px solid var(--border)', borderRadius: 999, padding: '1px 7px' }}>SKIPPED</span>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, alignItems: 'center' }}>
            {!hasElse && (
              <button onClick={() => onAddElse && onAddElse(step.id)} title="Add an Else branch (runs when the condition is false)" style={ghost}>＋ Else</button>
            )}
            <button onClick={() => onMove(step.id, 'up')} title="Move up" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer' }}>↑</button>
            <button onClick={() => onMove(step.id, 'down')} title="Move down" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer' }}>↓</button>
            <button onClick={() => onRemoveIfBlock && onRemoveIfBlock(step.id)} title="Remove the If (keep the inner steps)" style={ghost}> × Remove</button>
          </div>
        </div>
        {!groupCollapsed && (
          <div style={{ padding: '0 12px 10px', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {needsSelector && (
              <div style={{ display: 'flex', gap: 4, alignItems: 'center', flex: 1, minWidth: 220 }}>
                <input value={cond.selector || ''} onChange={e => setCond({ selector: e.target.value })}
                  placeholder=".cookie-banner" style={{ fontSize: 12, flex: 1, minWidth: 0 }} />
                <PickButton baseUrl={profile?.base_url} browser={profile?.browser} mobile={profile?.mobile}
                  priorSteps={priorSteps} setupSteps={setupSteps} onPicked={sel => setCond({ selector: sel })} />
                <TestSelectorButton selector={cond.selector} baseUrl={profile?.base_url} browser={profile?.browser} mobile={profile?.mobile}
                  priorSteps={priorSteps} setupSteps={setupSteps} onUse={sel => setCond({ selector: sel })} />
              </div>
            )}
            {needsExpected && (
              <input value={cond.expected || ''} onChange={e => setCond({ expected: e.target.value })}
                placeholder={type === 'url' ? '/dashboard' : type === 'title' ? 'My App' : 'expected text'}
                style={{ fontSize: 12, flex: 1, minWidth: 120 }} />
            )}
            {needsWait && (
              <input type="number" value={cond.timeoutMs || ''} onChange={e => setCond({ timeoutMs: e.target.value })}
                placeholder="wait up to (ms)" title="Optional — wait up to N ms for it to appear/disappear before deciding (default: check instantly)"
                style={{ fontSize: 12, width: 130 }} />
            )}
          </div>
        )}
      </div>
    )
  }

  // --- Else divider: splits an if-block's then/else. Depth-neutral; rendered dedented. ---
  if (step.action === 'elseStart') {
    const IF = '#8B5CF6'
    return (
      <div {...dragHandlers} style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: indent * 18,
        marginBottom: 8, padding: '3px 12px', borderLeft: `2px dashed ${IF}`, opacity: dragging ? 0.4 : 0.9,
        boxShadow: showDropLine ? `0 -3px 0 -1px ${IF}` : (active ? `0 0 0 2px ${IF}` : undefined) }}>
        <span {...gripProps}>⠿</span>
        <span style={{ flex: 1, fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: IF }}>⎇ else</span>
        <button onClick={() => onDelete(step.id)} title="Remove the Else divider (merges its steps into the If branch)"
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 13, padding: '0 4px', lineHeight: 1 }}>✕</button>
      </div>
    )
  }

  // --- If end: a thin closing marker for the conditional block. ---
  if (step.action === 'ifEnd') {
    const IF = '#8B5CF6'
    return (
      <div {...dragHandlers} style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: indent * 18,
        marginBottom: 8, padding: '3px 12px', borderLeft: `2px dashed ${IF}`, opacity: dragging ? 0.4 : 0.75,
        boxShadow: showDropLine ? `0 -3px 0 -1px ${IF}` : (active ? `0 0 0 2px ${IF}` : undefined) }}>
        <span {...gripProps}>⠿</span>
        <span style={{ flex: 1, fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: IF }}>🔀 end if</span>
      </div>
    )
  }

  // --- Comment: a free-text note for human readers; does nothing at run time ---
  if (step.action === 'comment') {
    return (
      <div {...dragHandlers} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginLeft: indent * 18,
        marginBottom: 8, padding: '8px 10px', border: '1px dashed #E2C770', borderRadius: 8,
        background: 'rgba(245,200,80,0.10)', opacity: dragging ? 0.4 : 1,
        boxShadow: showDropLine ? '0 -3px 0 -1px var(--accent)' : (active ? '0 0 0 2px var(--accent)' : undefined) }}>
        <span {...gripProps} style={{ ...gripProps.style, paddingTop: 2 }}>⠿</span>
        <span style={{ fontSize: 13, flexShrink: 0, paddingTop: 1 }}>💬</span>
        <textarea value={params.text || ''} onChange={e => updateParam('text', e.target.value)} rows={1}
          placeholder="Note for QA readers — ignored when running…"
          style={{ flex: 1, resize: 'vertical', border: 'none', background: 'transparent', fontSize: 12,
            color: 'var(--text)', fontStyle: 'italic', outline: 'none', padding: 0, lineHeight: 1.5 }} />
        <button onClick={() => onDelete(step.id)} title="Delete note"
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
            fontSize: 13, padding: '0 4px', lineHeight: 1 }}>✕</button>
      </div>
    )
  }

  return (
    <div {...dragHandlers} style={{
      border: `1px solid ${selected ? 'rgba(108,99,255,0.45)' : 'var(--border)'}`,
      borderLeft: `3px solid ${borderColor}`,
      borderRadius: 8,
      marginBottom: 8,
      marginLeft: indent * 18,
      opacity: dragging ? 0.4 : (skipped ? 0.55 : 1),
      boxShadow: showDropLine ? '0 -3px 0 -1px var(--accent)' : (active ? '0 0 0 2px var(--accent)' : undefined),
      background: selected ? 'var(--accent-dim)' : (isLoop ? 'var(--accent-dim)' : 'var(--bg)')
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px' }}>
        <span {...gripProps}>⠿</span>
        {onToggleSelect && (
          <input type="checkbox" checked={selected} readOnly
            onClick={e => { e.stopPropagation(); onToggleSelect(e.shiftKey) }} title="Select for bulk actions · Shift-click to select a range"
            style={{ width: 'auto', flexShrink: 0, cursor: 'pointer', margin: 0 }} />
        )}
        <button onClick={cycleKeyword} title="Click to cycle keyword" style={{
          padding: '2px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700,
          background: borderColor + '1a', color: borderColor,
          border: `1px solid ${borderColor}44`, cursor: 'pointer', whiteSpace: 'nowrap',
          flexShrink: 0
        }}>
          {keyword}
        </button>

        <button onClick={onToggleExpand} title={expanded ? 'Collapse' : 'Expand'} style={{
          display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0,
          background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0
        }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 10, flexShrink: 0, width: 10 }}>{expanded ? '▾' : '▸'}</span>
          <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)', flexShrink: 0,
            textDecoration: skipped ? 'line-through' : 'none' }}>{def.label}</span>
          {skipped && (
            <span title="This step is skipped — it won't run. Click ⊘ to re-enable."
              style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', background: 'var(--surface2)',
                border: '1px solid var(--border)', borderRadius: 999, padding: '1px 7px', flexShrink: 0 }}>
              SKIPPED
            </span>
          )}
          {params._smart && (
            <span title="Auto-suggested while recording — a smart wait inserted because this appeared during your pause. Delete it if not needed."
              style={{ fontSize: 10, fontWeight: 700, color: '#A78BFA', background: 'rgba(167,139,250,0.12)',
                border: '1px solid rgba(167,139,250,0.3)', borderRadius: 999, padding: '1px 7px', flexShrink: 0 }}>
              ✨ auto
            </span>
          )}
          {!expanded && summary && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</span>
          )}
          {!expanded && step.label && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic', flexShrink: 0 }}>· {step.label}</span>
          )}
        </button>

        <div style={{ display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 }}>
          <button onClick={() => updateParam('_skip', !skipped)}
            title={skipped ? 'Skipped — click to re-enable this step' : 'Skip this step (keep it, but don’t run it)'}
            style={{
              background: skipped ? 'rgba(245,158,11,0.14)' : 'none',
              border: skipped ? '1px solid rgba(245,158,11,0.4)' : '1px solid transparent',
              color: skipped ? '#F59E0B' : 'var(--text-muted)',
              borderRadius: 6, padding: '3px 7px', fontSize: 13, cursor: 'pointer'
            }}>⊘</button>
          <button onClick={() => updateParam('_screenshot', !screenshot)}
            title={screenshot ? 'Screenshot ON — click to disable' : 'Click to capture screenshot after this step'}
            style={{
              background: screenshot ? 'rgba(16,185,129,0.12)' : 'none',
              border: screenshot ? '1px solid rgba(16,185,129,0.35)' : '1px solid transparent',
              color: screenshot ? '#10B981' : 'var(--text-muted)',
              borderRadius: 6, padding: '3px 7px', fontSize: 13, cursor: 'pointer'
            }}>📷</button>
          <button onClick={() => updateParam('_netTrace', !netTrace)}
            title={netTrace ? 'Network trace ON — this step’s API calls are included in the result' : 'Include this step’s network trace (XHR/fetch) in the result'}
            style={{
              background: netTrace ? 'rgba(245,158,11,0.14)' : 'none',
              border: netTrace ? '1px solid rgba(245,158,11,0.4)' : '1px solid transparent',
              color: netTrace ? '#F59E0B' : 'var(--text-muted)',
              borderRadius: 6, padding: '3px 7px', fontSize: 13, cursor: 'pointer'
            }}>⚡</button>
          <button onClick={() => onMove(step.id, 'up')} disabled={index === 0}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer', opacity: index === 0 ? 0.3 : 1 }}>↑</button>
          <button onClick={() => onMove(step.id, 'down')} disabled={index === total - 1}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: '3px 5px', cursor: 'pointer', opacity: index === total - 1 ? 0.3 : 1 }}>↓</button>
          <button onClick={() => onDelete(step.id)}
            style={{ background: 'none', border: 'none', color: 'var(--error)', padding: '3px 6px', cursor: 'pointer', fontSize: 15 }}>×</button>
        </div>
      </div>

      {/* Step label + params */}
      {expanded && (
      <div style={{ padding: '0 12px 12px', display: 'grid', gap: 6 }}>
        <ParamRow label="Label">
          <input value={step.label || ''} placeholder="Step description (optional)"
            onChange={e => onChange({ ...step, label: e.target.value })}
            style={{ fontSize: 12 }} />
        </ParamRow>

        {def.params.map(p => {
          const isSelector = p.key === 'selector' || p.key === 'selector2' || p.key === 'source' || p.key === 'target'
          const isNativeLocator = profile?.type === 'android' && p.key === 'locator'
          return (
            <ParamRow key={p.key} label={p.label}>
              {p.type === 'boolean' ? (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={!!(params[p.key] ?? p.default)}
                    onChange={e => updateParam(p.key, e.target.checked)} style={{ width: 'auto' }} />
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.label}</span>
                </label>
              ) : p.type === 'select' ? (
                <select value={params[p.key] || p.default || ''}
                  onChange={e => updateParam(p.key, e.target.value)} style={{ fontSize: 12 }}>
                  {p.options.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : p.type === 'image' ? (
                <ImageDrop value={params[p.key] || ''} onChange={v => updateParam(p.key, v)} hint={p.placeholder} />
              ) : p.type === 'textarea' ? (
                <div style={{ display: 'grid', gap: 4 }}>
                  {p.lang ? (
                    // Code params (Custom Code, JS expressions) get the same tinted editor as the
                    // API body — plain prose params stay a plain textarea.
                    <CodeArea value={params[p.key] || ''} onChange={v => updateParam(p.key, v)}
                      kind={p.lang} placeholder={p.placeholder || ''} height={p.key === 'code' ? 160 : 72} />
                  ) : (
                  <textarea rows={2} value={params[p.key] || ''} placeholder={p.placeholder || ''}
                    onChange={e => updateParam(p.key, e.target.value)} style={{ fontSize: 12 }} />
                  )}
                  {collections.length > 0 && (
                    <div style={{ justifySelf: 'end' }}>
                      <TokenButton collections={collections} groupCollectionId={groupCollectionId} onInsert={tok => updateParam(p.key, (params[p.key] || '') + tok)} />
                    </div>
                  )}
                </div>
              ) : isSelector ? (
                <div style={{ display: 'grid', gap: 4 }}>
                <VarInput value={params[p.key] || ''} onChange={v => updateParam(p.key, v)} placeholder={p.placeholder}
                  collections={collections} groupCollectionId={groupCollectionId} reload={reloadCollections}>
                  <PickButton
                    baseUrl={profile?.base_url}
                    browser={profile?.browser}
                    mobile={profile?.mobile}
                    priorSteps={priorSteps}
                    setupSteps={setupSteps}
                    onPicked={sel => updateParam(p.key, sel)}
                    onPickedFallback={p.key === 'selector' ? (sel => updateParam('selector2', sel)) : null}
                    onPickedChain={p.key === 'selector' ? (arr => updateParam('selectorChain', arr)) : null}
                  />
                  <TestSelectorButton
                    selector={params[p.key]}
                    baseUrl={profile?.base_url}
                    browser={profile?.browser}
                    mobile={profile?.mobile}
                    priorSteps={priorSteps}
                    setupSteps={setupSteps}
                    onUse={sel => updateParam(p.key, sel)}
                    onUseFallback={p.key === 'selector' ? (sel => updateParam('selector2', sel)) : null}
                    onUseChain={p.key === 'selector' ? (arr => updateParam('selectorChain', arr)) : null}
                  />
                </VarInput>
                {p.key === 'selector' && Array.isArray(params.selectorChain) && params.selectorChain.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--text-muted)' }}
                    title={'Self-healing fallbacks — tried if the selector drifts:\n' + params.selectorChain.join('\n')}>
                    <span>🩹 {params.selectorChain.length} self-healing fallback{params.selectorChain.length > 1 ? 's' : ''}</span>
                    <button onClick={() => updateParam('selectorChain', [])}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 10, textDecoration: 'underline', padding: 0 }}>
                      clear
                    </button>
                  </div>
                )}
                </div>
              ) : isNativeLocator ? (
                <VarInput value={params[p.key] || ''} onChange={v => updateParam(p.key, v)} placeholder={p.placeholder}
                  collections={collections} groupCollectionId={groupCollectionId} reload={reloadCollections}>
                  <NativePickButton onPick={(strategy, locator) => updateParams({ strategy, locator })} />
                </VarInput>
              ) : (p.type !== 'number' || p.varOk) ? (
                // varOk lets an otherwise-numeric field (e.g. clickAt X/Y) hold a {{token}};
                // the generator coerces the resolved string back to a number.
                <VarInput value={params[p.key] || ''} onChange={v => updateParam(p.key, v)} placeholder={p.placeholder}
                  type={p.varOk ? 'text' : (p.type || 'text')}
                  collections={collections} groupCollectionId={groupCollectionId} reload={reloadCollections}>
                  {collections.length > 0 && p.type !== 'number' && (
                    <TokenButton collections={collections} groupCollectionId={groupCollectionId} onInsert={tok => updateParam(p.key, (params[p.key] || '') + tok)} />
                  )}
                </VarInput>
              ) : (
                <input type={p.type || 'text'} value={params[p.key] || ''} placeholder={p.placeholder || ''}
                  onChange={e => updateParam(p.key, e.target.value)} style={{ fontSize: 12, flex: 1, minWidth: 0 }} />
              )}
            </ParamRow>
          )
        })}

        <div style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 8, display: 'grid', gap: 6 }}>
          <ParamRow label="Notes">
            <input value={params._notes || ''} placeholder="What this step does"
              onChange={e => updateParam('_notes', e.target.value)} style={{ fontSize: 12 }} />
          </ParamRow>
          <ParamRow label="Expected">
            <input value={params._expected || ''} placeholder="Expected result"
              onChange={e => updateParam('_expected', e.target.value)} style={{ fontSize: 12 }} />
          </ParamRow>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 2 }}>
            <input type="checkbox" checked={noSettle} style={{ width: 'auto' }}
              onChange={e => updateParam('_noSettle', e.target.checked)} />
            <span style={{ fontSize: 12, color: noSettle ? '#F59E0B' : 'var(--text-muted)' }}>
              Skip calm-playback wait on this step (for polling/streaming screens)
            </span>
          </label>
        </div>
      </div>
      )}
    </div>
  )
}

// Insert a Test Data token ({{Collection.field}}) or a dynamic value into a param — so
// testers don't have to remember the token syntax. Context-aware: when the step sits inside
// a repeat group, that group's collection is surfaced first (its fields are the ones that
// actually vary per pass); other collections collapse behind a toggle so a project with many
// collections doesn't flood the menu. The "Dynamic" section is the shared catalog (lib/tokens.js).
function TokenButton({ collections, onInsert, groupCollectionId = null }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [showOthers, setShowOthers] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function handle(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  function pick(token) { onInsert(token); setOpen(false); setQ('') }

  const primary = groupCollectionId != null
    ? collections.find(c => String(c.id) === String(groupCollectionId)) : null
  const others = collections.filter(c => c !== primary)

  const needle = q.trim().toLowerCase()
  const fieldHit = f => !needle || f.name.toLowerCase().includes(needle)
  // A collection is shown if its name OR any field matches; when only the name matches we keep
  // all its fields, otherwise just the matching ones.
  const fieldsFor = c => (needle && !c.name.toLowerCase().includes(needle)) ? c.fields.filter(fieldHit) : c.fields
  const colHit = c => !needle || c.name.toLowerCase().includes(needle) || c.fields.some(fieldHit)
  const dynGroups = TOKEN_GROUPS
    .map(g => ({ ...g, tokens: g.tokens.filter(t => !needle ||
      t.token.toLowerCase().includes(needle) || t.label.toLowerCase().includes(needle) || t.desc.toLowerCase().includes(needle)) }))
    .filter(g => g.tokens.length)

  // Collections are collapsed by default — only the repeat group's collection (the "primary")
  // is promoted, because that's the only one whose fields actually vary per pass. Every other
  // collection token just yields the field's stored default, so they live behind a toggle (or
  // a search) rather than flooding the menu. Searching always reveals them.
  const othersVisible = others.filter(colHit)
  const showOtherList = showOthers || !!needle

  const hdr = { fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
    color: 'var(--text-muted)', padding: '8px 10px 2px' }
  const item = { display: 'block', width: '100%', textAlign: 'left', padding: '5px 10px', background: 'none',
    border: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-mono)' }
  const Field = ({ c, f }) => (
    <button type="button" style={item} onClick={() => pick(`{{${c.name}.${f.name}}}`)}>{f.name}</button>
  )
  const CollectionBlock = ({ c, tag }) => {
    const fields = fieldsFor(c)
    return (
      <div>
        <div style={hdr}>{c.name}{tag && <span style={{ color: 'var(--accent)', marginLeft: 6 }}>{tag}</span>}</div>
        {fields.length === 0
          ? <div style={{ ...item, color: 'var(--text-muted)', cursor: 'default', fontFamily: 'inherit' }}>no fields</div>
          : fields.map(f => <Field key={f.id} c={c} f={f} />)}
      </div>
    )
  }

  const nothing = (primary ? fieldsFor(primary).length === 0 : true) && othersVisible.length === 0 && dynGroups.length === 0

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button type="button" title="Insert a token" onClick={() => setOpen(o => !o)}
        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6,
          color: 'var(--accent)', padding: '5px 8px', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
        {'{ }'}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 30, marginTop: 4, width: 250, maxHeight: 320,
          display: 'flex', flexDirection: 'column', background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 6, boxShadow: '0 6px 20px rgba(0,0,0,.18)' }}>
          {others.length > 0 && (
            <div style={{ padding: 6, borderBottom: '1px solid var(--border)' }}>
              <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search tokens…"
                style={{ width: '100%', fontSize: 12 }} />
            </div>
          )}
          <div style={{ overflowY: 'auto' }}>
            {primary && <CollectionBlock c={primary} tag="· this group's set" />}

            {showOtherList && othersVisible.map(c => <CollectionBlock key={c.id} c={c} />)}
            {!showOthers && !needle && others.length > 0 && (
              <button type="button" onClick={() => setShowOthers(true)}
                style={{ ...item, color: 'var(--accent)', fontFamily: 'inherit', fontSize: 11 }}>
                + {primary ? 'Other collections' : 'Collections'} ({others.length}) — fields use their stored default
              </button>
            )}

            {dynGroups.map(g => (
              <div key={g.name}>
                <div style={hdr}>{g.name}</div>
                {g.tokens.map(t => (
                  <button key={t.token} type="button" style={{ ...item, fontFamily: 'inherit' }}
                    title={t.token} onClick={() => pick(t.token)}>{t.label}</button>
                ))}
              </div>
            ))}

            {nothing && (
              <div style={{ ...item, color: 'var(--text-muted)', cursor: 'default', fontFamily: 'inherit' }}>No matches.</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Strip a string down to a token-safe field name (letters, digits, underscore).
function sanitizeVar(s) {
  return String(s || '').trim().replace(/[^a-zA-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30)
}

// A text/selector/number input with a {+} "make variable" button. Highlight a literal in the
// field, click {+}, and it creates (or reuses) a {{Collection.field}} — the highlighted text
// becomes that field's default value — then swaps the selection for the token, all without
// leaving the step box. No selection = it just inserts a token at the caret. `children` render
// between the input and {+} (e.g. the Pick/Test or { } buttons a field already had).
function VarInput({ value, onChange, placeholder, type = 'text', multiline = false, rows = 2,
                   collections = [], groupCollectionId = null, reload, children }) {
  const ref = useRef(null)
  const selRef = useRef({ start: 0, end: 0 })
  const [form, setForm] = useState(null)
  const [data, setData] = useState(null)   // inline "edit this field's data across all sets" popover

  // If the field holds a {{Collection.field}} token pointing at a REAL field, offer inline editing
  // of that field's value across every set — so changing what a step types doesn't mean a trip to
  // Test Data → the collection → the positive/negative section. Ignores faker/unique/now namespaces
  // (their collection lookup just fails).
  const editable = (() => {
    const raw = (String(value || '').match(/\{\{\s*([^{}]+?)\s*\}\}/) || [])[1]
    if (!raw) return null
    const dot = raw.indexOf('.')
    if (dot <= 0) return null
    const colName = raw.slice(0, dot).trim().toLowerCase(), fieldRaw = raw.slice(dot + 1).trim().toLowerCase()
    const col = collections.find(c => c.name.toLowerCase() === colName)
    const field = col && (col.fields || []).find(f => f.name.toLowerCase() === fieldRaw)
    return field ? { col, field: field.name } : null
  })()

  function openData() {
    const rows = (editable.col.sets || []).map(s => {
      let v = {}; try { v = JSON.parse(s.field_values || '{}') } catch {}
      return { id: s.id, name: s.name, group_type: s.group_type, sort_order: s.sort_order, values: v, val: v[editable.field] ?? '' }
    })
    setData({ field: editable.field, colName: editable.col.name, rows })
  }
  async function saveData() {
    for (const r of data.rows) {
      if ((r.values[data.field] ?? '') === r.val) continue   // only write changed sets
      await window.api.saveDataSet({ id: r.id, name: r.name, group_type: r.group_type,
        sort_order: r.sort_order, values: { ...r.values, [data.field]: r.val } })
    }
    await reload?.()
    setData(null)
  }

  function trackSel() {
    const el = ref.current
    if (el && el.selectionStart != null) selRef.current = { start: el.selectionStart, end: el.selectionEnd }
  }
  function openForm() {
    const { start, end } = selRef.current
    const sel = end > start ? String(value).slice(start, end) : ''
    setForm({ start, end, name: sanitizeVar(sel), val: sel,
      collectionId: groupCollectionId || collections[0]?.id || '__new__', newCol: 'Variables' })
  }
  async function create() {
    const name = sanitizeVar(form.name)
    if (!name) return
    let cid = form.collectionId, colName
    if (cid === '__new__') {
      const wanted = (form.newCol || 'Variables').trim() || 'Variables'
      const existing = collections.find(c => c.name.toLowerCase() === wanted.toLowerCase())
      if (existing) { cid = existing.id; colName = existing.name }
      else { const r = await window.api.saveCollection({ name: wanted }); cid = r.id; colName = wanted }
    } else {
      colName = collections.find(c => c.id === cid)?.name || ''
    }
    // Reuse a same-named field if it already exists (don't clobber its default); else create one.
    const dup = collections.find(c => c.id === cid)?.fields?.some(x => x.name.toLowerCase() === name.toLowerCase())
    if (!dup) await window.api.saveField({ collection_id: cid, name, default_token: form.val })
    const token = `{{${colName}.${name}}}`
    onChange(String(value).slice(0, form.start) + token + String(value).slice(form.end))
    await reload?.()
    setForm(null)
  }

  const Tag = multiline ? 'textarea' : 'input'
  const lbl = { fontSize: 11, color: 'var(--text-muted)', display: 'grid', gap: 3 }
  const previewName = (collections.find(c => c.id === form?.collectionId)?.name) || form?.newCol || 'Collection'
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: multiline ? 'flex-start' : 'center', position: 'relative', flex: 1, minWidth: 0 }}>
      <Tag ref={ref} {...(multiline ? { rows } : { type })} value={value ?? ''} placeholder={placeholder || ''}
        onChange={e => onChange(e.target.value)} onSelect={trackSel} onKeyUp={trackSel} onMouseUp={trackSel}
        style={{ fontSize: 12, flex: 1, minWidth: 0 }} />
      {children}
      <button type="button" title="Highlight text first, then click to turn it into a reusable {{variable}}"
        onMouseDown={e => { e.preventDefault(); trackSel(); openForm() }}
        style={{ flexShrink: 0, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6,
          color: 'var(--accent)', padding: '5px 7px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
        {'{+}'}
      </button>
      {editable && (
        <button type="button" title={`Edit ${editable.col.name} · ${editable.field} for every set — no trip to Test Data`}
          onMouseDown={e => { e.preventDefault(); openData() }}
          style={{ flexShrink: 0, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6,
            color: 'var(--accent)', padding: '5px 7px', fontSize: 12, cursor: 'pointer' }}>
          ✎
        </button>
      )}
      {data && (
        <>
          <div onClick={() => setData(null)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 41, marginTop: 4, width: 320,
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)', display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontFamily: 'var(--font-mono)' }}>
              {data.colName} · {data.field}
            </div>
            {data.rows.length === 0
              ? <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>No data sets yet — add one in Test Data.</div>
              : <div style={{ display: 'grid', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                  {data.rows.map((r, i) => (
                    <label key={r.id} style={{ display: 'grid', gap: 2, fontSize: 10, color: 'var(--text-muted)' }}>
                      <span>{r.group_type} · {r.name}</span>
                      <input value={r.val}
                        onChange={e => setData(d => ({ ...d, rows: d.rows.map((x, j) => j === i ? { ...x, val: e.target.value } : x) }))}
                        style={{ fontSize: 12, width: '100%' }} />
                    </label>
                  ))}
                </div>}
            {data.rows.length > 0 && (
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button onClick={() => setData(null)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>Cancel</button>
                <button onClick={saveData} className="btn-primary" style={{ fontSize: 11, padding: '4px 10px' }}>Save</button>
              </div>
            )}
          </div>
        </>
      )}
      {form && (
        <>
          <div onClick={() => setForm(null)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 41, marginTop: 4, width: 280,
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)', display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Make variable
            </div>
            <label style={lbl}>Collection
              <select value={form.collectionId} onChange={e => setForm(f => ({ ...f, collectionId: e.target.value }))} style={{ fontSize: 12, width: '100%' }}>
                {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="__new__">＋ New collection…</option>
              </select>
            </label>
            {form.collectionId === '__new__' && (
              <label style={lbl}>New collection name
                <input value={form.newCol} onChange={e => setForm(f => ({ ...f, newCol: e.target.value }))} style={{ fontSize: 12, width: '100%' }} />
              </label>
            )}
            <label style={lbl}>Variable name
              <input autoFocus value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="SELECT_PLACE" style={{ fontSize: 12, width: '100%', fontFamily: 'var(--font-mono)' }} />
            </label>
            <label style={lbl}>Value (becomes the field default)
              <input value={form.val} onChange={e => setForm(f => ({ ...f, val: e.target.value }))}
                placeholder="the value this should use" style={{ fontSize: 12, width: '100%' }} />
            </label>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
              <button onClick={() => setForm(null)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>Cancel</button>
              <button onClick={create} disabled={!sanitizeVar(form.name)} className="btn-primary" style={{ fontSize: 11, padding: '4px 10px' }}>Create &amp; insert</button>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
              {`{{${previewName}.${sanitizeVar(form.name) || 'NAME'}}}`}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// Derive a sensible field name from a selector (#Username → Username, [name=email] → email).
function fieldNameFromSelector(sel) {
  if (!sel) return ''
  let m = sel.match(/#([\w-]+)/);                 if (m) return m[1]
  m = sel.match(/name=["']?([\w.-]+)/);            if (m) return m[1]
  m = sel.match(/data-testid=["']?([\w.-]+)/);     if (m) return m[1]
  m = sel.match(/\.([\w-]+)/);                     if (m) return m[1]
  return sel.replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24)
}

const VALUE_ACTIONS = { fill: true, type: true, selectOption: true }
const INTENTS = [{ k: 'positive', l: '📗 Positive' }, { k: 'negative', l: '📕 Negative' }, { k: 'edge', l: '📒 Edge' }]

// Steps come back from storage with params as a JSON string (see CanvasStep) — parse safely.
function stepParams(s) {
  try { return typeof s.params === 'string' ? JSON.parse(s.params) : (s.params || {}) } catch { return {} }
}

// Lower-cased text a step is matched against by the Ctrl+F find bar: its name, action, and the
// params a tester actually reads (selectors, the value typed, url, comment text).
function stepHaystack(s) {
  const p = stepParams(s)
  return [s.label, s.action, p.selector, p.selector2, p.value, p.url, p.text]
    .filter(Boolean).join(' ').toLowerCase()
}

// Inline test-data creator: prefills field/value rows from this scenario's fill steps
// (so you "demonstrate" the form once), and lets you add rows by hand. Saves to the same
// data_* tables the Test Data pane uses, then optionally rewrites the steps to {{tokens}}.
function CaptureDataModal({ steps, collections, defaultName, onClose, onSaved }) {
  function initialRows() {
    const used = new Set(); const rows = []
    for (const s of steps) {
      if (!VALUE_ACTIONS[s.action]) continue
      const p = stepParams(s)
      const val = p.value
      if (val == null || val === '' || String(val).includes('{{')) continue   // skip blank / already tokenized
      let name = fieldNameFromSelector(p.selector) || `field${rows.length + 1}`
      const base = name; let n = 2
      while (used.has(name.toLowerCase())) name = `${base}${n++}`
      used.add(name.toLowerCase())
      rows.push({ include: true, name, value: String(val), selector: p.selector || '', stepId: s.id })
    }
    return rows
  }

  const [target, setTarget] = useState('__new__')   // '__new__' or an existing collection id
  const [name, setName]     = useState(defaultName || '')
  const [intent, setIntent] = useState('positive')
  const [tokenize, setTokenize] = useState(true)
  const [rows, setRows]     = useState(initialRows)
  const [saving, setSaving] = useState(false)
  const [err, setErr]       = useState(null)

  const setRow    = (i, patch) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...patch } : r))
  const addRow    = () => setRows(rs => [...rs, { include: true, name: `field${rs.length + 1}`, value: '', selector: '', stepId: null }])
  const removeRow = (i) => setRows(rs => rs.filter((_, j) => j !== i))

  async function save() {
    const incl = rows.filter(r => r.include && r.name.trim())
    if (!incl.length) { setErr('Tick at least one field to save'); return }
    if (target === '__new__' && !name.trim()) { setErr('Name the new collection'); return }
    setSaving(true); setErr(null)
    try {
      let collectionId, collectionName, startOrder = 0, existing = new Set()
      if (target === '__new__') {
        const res = await window.api.saveCollection({ name: name.trim() })
        collectionId = res.id; collectionName = name.trim()
      } else {
        const c = collections.find(x => x.id === target)
        collectionId = c.id; collectionName = c.name; startOrder = c.fields.length
        existing = new Set(c.fields.map(f => f.name.toLowerCase()))
      }
      let order = startOrder
      for (const r of incl) {
        if (existing.has(r.name.trim().toLowerCase())) continue   // keep the existing field as-is
        await window.api.saveField({ collection_id: collectionId, name: r.name.trim(), type: 'text', selector: r.selector || '', sort_order: order++ })
      }
      const values = {}; for (const r of incl) values[r.name.trim()] = r.value
      const setCount = target === '__new__' ? 0 : (collections.find(x => x.id === target)?.sets.filter(s => s.group_type === intent).length || 0)
      await window.api.saveDataSet({ collection_id: collectionId, name: `${intent} set ${setCount + 1}`, group_type: intent, values, sort_order: setCount })

      const tokenizations = tokenize
        ? incl.filter(r => r.stepId).map(r => ({ stepId: r.stepId, token: `{{${collectionName}.${r.name.trim()}}}` }))
        : []
      await onSaved(tokenizations)
    } catch (e) {
      setErr(e?.message || 'Could not save'); setSaving(false)
    }
  }

  const capturedCount = rows.filter(r => r.stepId).length
  const lbl = { fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100,
      display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14,
        width: 640, maxHeight: '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '18px 20px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Capture / create test data</h2>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 20, cursor: 'pointer' }}>×</button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 14px' }}>
            {capturedCount > 0
              ? `Pulled ${capturedCount} value${capturedCount !== 1 ? 's' : ''} from this scenario's fill steps. Edit names, then save.`
              : 'No literal fill values found in this scenario — add fields by hand below.'}
          </p>
        </div>

        <div style={{ overflow: 'auto', padding: '0 20px', display: 'grid', gap: 12 }}>
          {/* Target collection */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={lbl}>Save to</span>
            <select value={target} onChange={e => setTarget(e.target.value)} style={{ fontSize: 12 }}>
              <option value="__new__">➕ New collection</option>
              {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {target === '__new__' && (
              <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Collection name (e.g. Login)"
                style={{ fontSize: 12, flex: 1, minWidth: 160 }} />
            )}
          </div>

          {/* Field rows */}
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '24px 1fr 1.3fr 28px', gap: 8, ...lbl }}>
              <span /><span>Field name</span><span>Value</span><span />
            </div>
            {rows.length === 0 && <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>No fields yet — add one below.</p>}
            {rows.map((r, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '24px 1fr 1.3fr 28px', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={r.include} onChange={e => setRow(i, { include: e.target.checked })} style={{ width: 'auto' }} />
                <input value={r.name} onChange={e => setRow(i, { name: e.target.value })}
                  style={{ fontSize: 12, fontFamily: 'var(--font-mono)' }}
                  title={r.selector ? `from ${r.selector}` : ''} />
                <input value={r.value} onChange={e => setRow(i, { value: e.target.value })} style={{ fontSize: 12 }} />
                <button onClick={() => removeRow(i)} title="Remove"
                  style={{ background: 'none', border: 'none', color: 'var(--error)', fontSize: 15, cursor: 'pointer' }}>×</button>
              </div>
            ))}
            <button onClick={addRow} style={{ justifySelf: 'start', background: 'var(--surface2)', border: '1px solid var(--border)',
              borderRadius: 6, color: 'var(--accent)', fontSize: 12, fontWeight: 600, padding: '5px 12px', cursor: 'pointer' }}>+ Add field</button>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: 16, borderTop: '1px solid var(--border)', marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={lbl}>Group</span>
          <select value={intent} onChange={e => setIntent(e.target.value)} style={{ fontSize: 12 }}>
            {INTENTS.map(g => <option key={g.k} value={g.k}>{g.l}</option>)}
          </select>
          {capturedCount > 0 && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={tokenize} onChange={e => setTokenize(e.target.checked)} style={{ width: 'auto' }} />
              Replace step values with {'{{tokens}}'}
            </label>
          )}
          {err && <span style={{ fontSize: 12, color: 'var(--error)' }}>{err}</span>}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button onClick={onClose} className="btn btn-sm">Cancel</button>
            <button onClick={save} disabled={saving} className="btn-primary"
              style={{ padding: '6px 16px', fontSize: 13 }}>{saving ? 'Saving…' : 'Save test data'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ParamRow({ label, children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: 8, alignItems: 'start' }}>
      <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em',
        color: 'var(--text-muted)', paddingTop: 7 }}>
        {label}
      </span>
      {children}
    </div>
  )
}

// ─── Profile Picker ───────────────────────────────────────────────────────────

function ProfilePicker({ navigate, onPick }) {
  const [profiles, setProfiles] = useState([])
  useEffect(() => { window.api.getProfiles().then(setProfiles) }, [])

  return (
    <div>
      <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>Scenario Builder</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Pick a profile to build scenarios for:</p>
      {profiles.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>No profiles yet.</p>
          <button className="btn-primary" onClick={() => navigate('profile')}>+ Create Profile</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10, maxWidth: 480 }}>
          {profiles.map(p => (
            <div key={p.id} className="card" style={{ cursor: 'pointer', padding: '14px 18px' }}
              onClick={() => onPick(p)}>
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                {p.browser} · {p.base_url}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Steps put on the app clipboard with Ctrl+C / Ctrl+X. Module-level so it survives scenario and
// tab switches — ids only; the copy happens on paste, against the live rows, and a cut deletes
// the originals only once the paste has succeeded.
let stepClipboard = { ids: [], cut: false }

// True only for fields that swallow typing. A checkbox is NOT one — ticking a step card leaves
// focus on its checkbox, which is exactly when Ctrl+C/X/V must still reach us.
const TEXT_INPUT = /^(text|search|url|email|password|number|tel|date|time|datetime-local|month|week|)$/i
const isTyping = (t) => !!t && (t.tagName === 'TEXTAREA' || t.isContentEditable ||
  (t.tagName === 'INPUT' && TEXT_INPUT.test(t.type || 'text')))

// ─── Searchable dropdown shared by the two “Copy to…” buttons ────────────────

function PickerMenu({ title, items, empty, align = 'right', onPick, onClose }) {
  const [q, setQ]   = useState('')
  const [hi, setHi] = useState(0)
  const needle = q.trim().toLowerCase()
  const list = needle ? items.filter(i => `${i.name} ${i.sub || ''}`.toLowerCase().includes(needle)) : items

  function onKeyDown(e) {
    if (e.key === 'ArrowDown')    { e.preventDefault(); setHi(h => Math.min(h + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter')   { e.preventDefault(); if (list[hi]) onPick(list[hi]) }
    else if (e.key === 'Escape')  { e.preventDefault(); onClose() }
  }

  return (
    <div style={{
      position: 'absolute', top: 32, [align]: 0, zIndex: 200, width: 290,
      background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 6,
      boxShadow: '0 8px 24px rgba(0,0,0,0.35)'
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
        color: 'var(--text-muted)', padding: '4px 8px' }}>{title}</div>
      {items.length > 5 && (
        <input autoFocus value={q} onChange={e => { setQ(e.target.value); setHi(0) }} onKeyDown={onKeyDown}
          placeholder="🔍 Type to filter…" style={{ fontSize: 12, width: '100%', margin: '0 0 6px' }} />
      )}
      <div style={{ maxHeight: 260, overflowY: 'auto' }}>
        {items.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 8 }}>{empty}</div>
        ) : list.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 8 }}>Nothing matches “{q}”.</div>
        ) : list.map((it, i) => (
          <button key={it.id} onClick={() => onPick(it)} onMouseEnter={() => setHi(i)}
            ref={i === hi ? el => el && el.scrollIntoView({ block: 'nearest' }) : null}
            style={{
              display: 'block', width: '100%', textAlign: 'left', padding: '7px 8px', borderRadius: 6,
              background: i === hi ? 'var(--surface2)' : 'transparent', border: 'none',
              color: 'var(--text)', cursor: 'pointer', fontSize: 12
            }}>
            {it.name}
            {it.sub && <span style={{ display: 'block', fontSize: 10, color: 'var(--text-muted)',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.sub}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Right-click menu on a step card ─────────────────────────────────────────
// Everything here is also reachable with the mouse alone (toolbar buttons) or the keyboard —
// this is the shortcut, never the only door.

function StepContextMenu({ at, ids, clip, locked, scenarios, currentScenarioId, onAct, onClose }) {
  const [sub, setSub] = useState(null)        // null | 'copy' | 'move'  (target picker)
  const ref = useRef(null)
  const n = ids.length
  const many = `${n} step${n !== 1 ? 's' : ''}`

  useEffect(() => {
    const away = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    const esc  = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [onClose])

  const Item = ({ label, hint, run, disabled, danger }) => (
    <button disabled={disabled} onClick={() => { if (!disabled) run() }}
      onMouseEnter={e => !disabled && (e.currentTarget.style.background = 'var(--surface2)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
      style={{ display: 'flex', width: '100%', gap: 16, alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 10px', borderRadius: 6, background: 'transparent', border: 'none', fontSize: 12,
        color: disabled ? 'var(--text-muted)' : (danger ? '#EF4444' : 'var(--text)'),
        opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer', textAlign: 'left' }}>
      <span>{label}</span>
      {hint && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{hint}</span>}
    </button>
  )
  const Sep = () => <div style={{ height: 1, background: 'var(--border)', margin: '4px 6px' }} />

  const targets = scenarios.filter(sc => sc.id !== currentScenarioId && !sc.locked)
  const pos = {
    position: 'fixed', zIndex: 400,
    left: Math.min(at.x, window.innerWidth - 310),
    top: Math.min(at.y, window.innerHeight - (sub ? 360 : 300))
  }

  if (sub) return (
    <div ref={ref} style={pos}>
      <PickerMenu align="left" items={targets.map(sc => ({ id: sc.id, name: sc.name }))}
        title={`${sub === 'move' ? 'Move' : 'Copy'} ${many} to`}
        empty="No other unlocked scenario here."
        onPick={sc => onAct(sub === 'move' ? 'moveTo' : 'copyTo', sc)} onClose={onClose} />
    </div>
  )

  return (
    <div ref={ref} style={{ ...pos, width: 240, background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 8, padding: 5, boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
        color: 'var(--text-muted)', padding: '4px 10px 6px' }}>{many}</div>
      <Item label="Copy" hint="Ctrl+C" run={() => onAct('copy')} />
      <Item label="Cut" hint="Ctrl+X" run={() => onAct('cut')} disabled={locked} />
      <Item label={clip.ids.length ? `Paste ${clip.ids.length} below` : 'Paste'} hint="Ctrl+V"
        run={() => onAct('paste')} disabled={locked || !clip.ids.length} />
      <Sep />
      <Item label="Copy to scenario…" run={() => setSub('copy')} />
      <Item label="Move to scenario…" run={() => setSub('move')} disabled={locked} />
      <Sep />
      <Item label="Duplicate here" run={() => onAct('duplicate')} disabled={locked} />
      <Item label={`Delete ${many}`} run={() => onAct('delete')} disabled={locked} danger />
    </div>
  )
}

// ─── Copy-scenario-to-another-profile button ─────────────────────────────────

function CopyToProfileButton({ currentProfileId, scenarioId }) {
  const [open, setOpen]         = useState(false)
  const [profiles, setProfiles] = useState([])
  const [msg, setMsg]           = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    if (open) window.api.getProfiles().then(list => setProfiles(list.filter(p => p.id !== currentProfileId)))
  }, [open, currentProfileId])

  useEffect(() => {
    if (!open) return
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  async function copy(target) {
    const res = await window.api.copyScenarios([scenarioId], target.id)
    setOpen(false)
    setMsg(res?.ok ? `✓ Copied to ${target.name}` : `✗ ${res?.error || 'Copy failed'}`)
    setTimeout(() => setMsg(null), 3000)
  }

  const btnStyle = {
    padding: '5px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600,
    background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-muted)', cursor: 'pointer'
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} style={btnStyle} title="Copy this scenario into another profile">⧉ Copy to…</button>
      {msg && <span style={{ fontSize: 11, marginLeft: 8, color: msg.startsWith('✓') ? '#10B981' : '#EF4444' }}>{msg}</span>}
      {open && (
        <PickerMenu title="Copy into profile" empty="No other profiles yet."
          items={profiles.map(p => ({ id: p.id, name: p.name, sub: p.base_url, raw: p }))}
          onPick={copy} onClose={() => setOpen(false)} />
      )}
    </div>
  )
}

// ─── Copy-selected-steps-to-another-scenario button ──────────────────────────

function CopyStepsToScenarioButton({ scenarios, currentScenarioId, stepIds, onCopied }) {
  const [open, setOpen] = useState(false)
  const [msg, setMsg]   = useState(null)
  const ref = useRef(null)
  const targets = scenarios.filter(s => s.id !== currentScenarioId)

  useEffect(() => {
    if (!open) return
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  async function copy(target) {
    const res = await window.api.copySteps(stepIds, target.id)
    setOpen(false)
    if (res?.ok) { setMsg(`✓ Copied ${res.count} to ${target.name}`); onCopied && onCopied() }
    else setMsg(`✗ ${res?.error || 'Copy failed'}`)
    setTimeout(() => setMsg(null), 3000)
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} title="Copy the selected steps into another scenario"
        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6,
          padding: '5px 8px', fontSize: 11, fontWeight: 600, color: 'var(--text)', cursor: 'pointer' }}>
        ⧉ Copy to scenario…
      </button>
      {msg && <span style={{ fontSize: 11, marginLeft: 8, color: msg.startsWith('✓') ? '#10B981' : '#EF4444' }}>{msg}</span>}
      {open && (
        <PickerMenu align="left" empty="No other scenarios in this profile."
          title={`Append ${stepIds.length} step${stepIds.length !== 1 ? 's' : ''} to`}
          items={targets.map(s => ({ id: s.id, name: s.name }))}
          onPick={copy} onClose={() => setOpen(false)} />
      )}
    </div>
  )
}

// ─── A single scenario row (drag handle + inline rename + ⋯ menu) ─────────────

function ScenarioRow({
  s, active, editing, editName, setEditName,
  onSelect, onStartRename, onCommitRename, onCancelRename, onDuplicate, onDelete, onToggleSkip, onToggleLock,
  dragEnabled, isOver, isDragging, onDragStart, onDragEnd, onDragOver, onDrop
}) {
  const skipped = !!s.skipped
  const locked = !!s.locked
  const [menu, setMenu] = useState(false)
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 })
  const menuRef = useRef(null)
  const btnRef = useRef(null)
  useEffect(() => {
    if (!menu) return
    const h = e => {
      if (menuRef.current && !menuRef.current.contains(e.target) && btnRef.current && !btnRef.current.contains(e.target)) setMenu(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [menu])

  // The scenario list scrolls (overflow:auto), which would clip an in-flow dropdown — so the menu
  // is position:fixed, anchored to the ⋯ button via its on-screen rect.
  function toggleMenu(e) {
    e.stopPropagation()
    if (!menu && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setMenuPos({ top: r.bottom + 4, left: r.right - 150 })
    }
    setMenu(o => !o)
  }

  const item = { display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', borderRadius: 6,
    background: 'transparent', border: 'none', color: 'var(--text)', cursor: 'pointer', fontSize: 12 }
  const hov = e => e.currentTarget.style.background = 'var(--surface2)'
  const out = e => e.currentTarget.style.background = 'transparent'

  return (
    <div onClick={() => onSelect(s)} onDragOver={onDragOver} onDrop={onDrop}
      style={{
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '6px 6px 6px 4px', borderRadius: 6, cursor: 'pointer', marginBottom: 2,
        opacity: isDragging ? 0.4 : (skipped ? 0.5 : 1),
        background: active ? 'var(--accent-dim)' : 'transparent',
        border: active ? '1px solid rgba(108,99,255,0.2)' : '1px solid transparent',
        boxShadow: isOver ? '0 -2px 0 0 var(--accent)' : undefined,
        color: active ? 'var(--accent)' : 'var(--text)',
        fontWeight: active ? 700 : 400, fontSize: 13
      }}>
      {dragEnabled && editing !== s.id && (
        <span draggable onDragStart={onDragStart} onDragEnd={onDragEnd} onClick={e => e.stopPropagation()}
          title="Drag to reorder (Run All runs top → bottom)"
          style={{ cursor: 'grab', color: 'var(--text-muted)', fontSize: 13, flexShrink: 0, lineHeight: 1 }}>⠿</span>
      )}
      {editing === s.id ? (
        <input autoFocus value={editName} onClick={e => e.stopPropagation()}
          onChange={e => setEditName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onCommitRename(s); else if (e.key === 'Escape') onCancelRename() }}
          onBlur={() => onCommitRename(s)}
          style={{ fontSize: 13, flex: 1, minWidth: 0, padding: '2px 6px' }} />
      ) : (
        <span onDoubleClick={e => { e.stopPropagation(); if (!locked) onStartRename(s) }}
          title={locked ? 'Locked — steps are read-only' : (skipped ? 'Skipped — excluded from Run All' : 'Double-click to rename')}
          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
            textDecoration: skipped ? 'line-through' : 'none' }}>
          {locked && <span style={{ marginRight: 4 }}>🔒</span>}{skipped && <span style={{ marginRight: 4 }}>⊘</span>}{s.name}
        </span>
      )}
      <div style={{ flexShrink: 0 }}>
        <button ref={btnRef} onClick={toggleMenu} title="More…"
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer',
            fontSize: 16, lineHeight: 1, padding: '0 4px' }}>⋯</button>
        {menu && (
          <div ref={menuRef} style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 1000, width: 150,
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 5,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}>
            {!locked && (
              <button style={item} onMouseEnter={hov} onMouseLeave={out}
                onClick={e => { e.stopPropagation(); setMenu(false); onStartRename(s) }}>✎ Rename</button>
            )}
            <button style={item} onMouseEnter={hov} onMouseLeave={out}
              onClick={e => { e.stopPropagation(); setMenu(false); onDuplicate(s.id) }}>⧉ Duplicate</button>
            <button style={item} onMouseEnter={hov} onMouseLeave={out}
              onClick={e => { e.stopPropagation(); setMenu(false); onToggleLock(s.id) }}>
              {locked ? '🔓 Unlock editing' : '🔒 Lock editing'}</button>
            {!locked && (
              <button style={item} onMouseEnter={hov} onMouseLeave={out}
                onClick={e => { e.stopPropagation(); setMenu(false); onToggleSkip(s.id) }}>
                {skipped ? '✓ Unskip' : '⊘ Skip in Run All'}</button>
            )}
            <button style={{ ...item, color: '#EF4444' }} onMouseEnter={hov} onMouseLeave={out}
              onClick={e => { e.stopPropagation(); setMenu(false); onDelete(s.id) }}>🗑 Delete</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main ScenarioBuilder ─────────────────────────────────────────────────────

export default function ScenarioBuilder({ navigate, ctx }) {
  const tab = useTab()
  const profileId   = ctx?.profileId || null
  const profileName = ctx?.profileName || ''
  const [profile, setProfile]         = useState(null)
  const [project, setProject]         = useState(null)   // the profile's home project (for the Back button)
  const [scenarios, setScenarios]     = useState([])
  const [active, setActive]           = useState(null)   // active scenario
  const [steps, setSteps]             = useState([])
  const [newName, setNewName]         = useState('')
  const [editingId, setEditingId]     = useState(null)   // scenario being renamed inline
  const [editName, setEditName]       = useState('')
  const [scenarioSearch, setScenarioSearch] = useState('')   // filter the scenario list
  const [dragSid, setDragSid]         = useState(null)   // scenario being dragged
  const [overSid, setOverSid]         = useState(null)   // scenario drop target (highlight)
  const [search, setSearch]           = useState('')
  const [shareMsg, setShareMsg]       = useState(null)
  const [dupMsg, setDupMsg]           = useState(null)
  const [recording, setRecording]     = useState(false)
  const [recNotice, setRecNotice]     = useState(null)  // non-blocking replay heads-up (never a native modal)
  const [prereqSteps, setPrereqSteps] = useState([])    // active scenario's Run-needs (login) chain, for pick/test/record replay
  const [expandedIds, setExpandedIds] = useState(() => new Set())
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set())   // groupStart ids hidden
  const [ctxMenu, setCtxMenu] = useState(null)   // { x, y, ids, anchor } right-click menu on a step
  const [clipMsg, setClipMsg] = useState(null)   // transient copy/paste feedback
  const flashTimer = useRef(null)
  const [dragId, setDragId] = useState(null)     // step/group being dragged
  const [overId, setOverId] = useState(null)     // drop-before target (for the indicator line)
  const [activeId, setActiveId] = useState(null) // last-clicked step (highlight)
  const undoStack = useRef([])                   // past step id-orders, for Ctrl+Z (reorders only)
  const lastClicked = useRef(null)               // last checkbox-clicked step id, for shift-range select
  const [collections, setCollections] = useState([])
  const [runAllDataSetId, setRunAllDataSetId] = useState(null)      // data set for Run All; null = auto (first positive)
  const [scenarioDataSetId, setScenarioDataSetId] = useState(null) // data set for Run scenario — independent of Run All
  const [fillMenu, setFillMenu]       = useState(false)   // "Fill form" collection picker open
  const [dataModal, setDataModal]     = useState(false)   // capture/create test data inline
  const [find, setFind]               = useState('')      // Ctrl+F find-in-steps query
  const [replace, setReplace]         = useState('')      // Ctrl+F replace-with text (VSCode-style)
  const [showReplace, setShowReplace] = useState(false)   // replace row revealed
  const [findOpen, setFindOpen]       = useState(false)
  const findRef                       = useRef(null)
  const saveChain                     = useRef(Promise.resolve())   // serialize background step saves

  // "Run against" options for the picker by each Run button — ONLY the sets of collections this
  // scenario actually references (via a token or a group), not every collection in the DB. Always
  // name the collection so it's clear which data (e.g. Login-SauceDemo) the run will use.
  const usedCols = collectionsUsedInSteps(steps, collections)
  const runSetOptions = usedCols.flatMap(c => (c.sets || []).map(s => ({
    id: s.id, label: `${c.name} · ${s.group_type} · ${s.name}`
  })))
  // A selection from a previously-active scenario may not exist here — fall back to Auto silently.
  const runAllSetId = runSetOptions.some(o => o.id === runAllDataSetId) ? runAllDataSetId : null
  const scenarioSetId = runSetOptions.some(o => o.id === scenarioDataSetId) ? scenarioDataSetId : null

  // Ctrl/Cmd+F opens the find bar and focuses it (overriding the browser's own find, which
  // can't see virtualized/collapsed step cards anyway). Esc closes it from inside the input.
  useEffect(() => {
    if (!tab.active) return
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault()
        setFindOpen(true)
        requestAnimationFrame(() => findRef.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab.active])

  // Resolve a scenario's prerequisite ("Run needs") chain into a flat step list — e.g. a separate
  // Login scenario — so pick/test/record can replay it first and land on a gated page instead of
  // the login screen. Cycle-guarded; mirrors the isolated-run prereq collection in the main process.
  async function resolvePrereqChain(prerequisiteId, seen = new Set()) {
    if (!prerequisiteId || seen.has(prerequisiteId)) return []
    seen.add(prerequisiteId)
    const sc = scenarios.find(s => s.id === prerequisiteId)
    if (!sc) return []
    const chain = await resolvePrereqChain(sc.prerequisite_id, seen)
    return [...chain, ...(await window.api.getSteps(prerequisiteId))]
  }

  // Keep the active scenario's prereq (login) chain resolved so the per-step Pick/Test buttons can
  // replay it best-effort before their own prior steps (the Record button resolves its own fresh copy).
  useEffect(() => {
    let cancelled = false
    if (!active?.prerequisite_id) { setPrereqSteps([]); return }
    resolvePrereqChain(active.prerequisite_id).then(s => { if (!cancelled) setPrereqSteps(s) })
    return () => { cancelled = true }
  }, [active?.prerequisite_id, scenarios])

  function toggleExpand(id) {
    setExpandedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  // Expand/Collapse all also opens/closes every group block (not just step-card params).
  const expandAll   = () => { setExpandedIds(new Set(steps.map(s => s.id))); setCollapsedGroups(new Set()) }
  const collapseAll = () => { setExpandedIds(new Set()); setCollapsedGroups(new Set(steps.filter(s => isBlockStart(s.action)).map(s => s.id))) }

  // Ticking a group's checkbox selects (or clears) the whole block — its inner steps and
  // any nested groups too. A plain step toggles just itself.
  function toggleSelect(id, shift = false) {
    const idx = steps.findIndex(s => s.id === id)
    // Shift-click: select every step from the last-clicked checkbox to this one (inclusive),
    // so you don't tick them one by one. Falls back to a normal toggle if there's no anchor.
    if (shift && lastClicked.current != null) {
      const li = steps.findIndex(s => s.id === lastClicked.current)
      if (li >= 0 && idx >= 0) {
        const [a, b] = li < idx ? [li, idx] : [idx, li]
        setSelectedIds(prev => {
          const n = new Set(prev)
          for (let k = a; k <= b; k++) n.add(steps[k].id)
          return n
        })
        lastClicked.current = id
        return
      }
    }
    setSelectedIds(prev => {
      const n = new Set(prev)
      if (idx >= 0 && isBlockStart(steps[idx].action)) {
        const [us, ue] = unitRange(steps, idx)
        const selecting = !n.has(id)   // follow the block marker's own state
        for (let k = us; k <= ue; k++) selecting ? n.add(steps[k].id) : n.delete(steps[k].id)
      } else {
        n.has(id) ? n.delete(id) : n.add(id)
      }
      return n
    })
    lastClicked.current = id
  }
  const selectAll       = () => setSelectedIds(new Set(steps.map(s => s.id)))
  const clearSelection  = () => setSelectedIds(new Set())

  async function deleteSelected() {
    if (selectedIds.size === 0 || active?.locked) return
    const n = selectedIds.size
    if (!(await confirmDialog(`Delete ${n} selected step${n !== 1 ? 's' : ''}? This can't be undone.`, { confirmText: 'Delete' }))) return
    for (const id of selectedIds) await window.api.deleteStep(id)
    setSteps(prev => prev.filter(s => !selectedIds.has(s.id)))
    setSelectedIds(new Set())
  }

  // Wrap the selected steps (by their span min..max) in a groupStart/groupEnd pair.
  async function groupSelected() {
    if (!active || active.locked || selectedIds.size === 0) return
    const idxs = steps.map((s, i) => selectedIds.has(s.id) ? i : -1).filter(i => i >= 0)
    const min = Math.min(...idxs), max = Math.max(...idxs)
    // The span must contain whole groups only (balanced markers) — else wrapping it would
    // cross an existing group boundary. Nesting a group fully inside another is fine.
    let d = 0, balanced = true
    for (let k = min; k <= max; k++) {
      if (isBlockStart(steps[k].action)) d++
      else if (isBlockEnd(steps[k].action)) { d--; if (d < 0) { balanced = false; break } }
    }
    if (!balanced || d !== 0) {
      await confirmDialog('That selection splits an existing group. Pick whole groups, or steps within a single group.', { confirmText: 'OK' })
      return
    }
    const gs = await window.api.saveStep({ scenario_id: active.id, action: 'groupStart',
      params: { _keyword: 'When', label: 'Group', repeat: false, group: 'positive' }, label: 'Group', sort_order: 0 })
    const ge = await window.api.saveStep({ scenario_id: active.id, action: 'groupEnd', params: {}, label: '', sort_order: 0 })
    const ids = steps.map(s => s.id)
    const order = [...ids.slice(0, min), gs.id, ...ids.slice(min, max + 1), ge.id, ...ids.slice(max + 1)]
    await window.api.reorderSteps(active.id, order)
    setSteps(await window.api.getSteps(active.id))
    setSelectedIds(new Set())
    if (gs.id) setExpandedIds(prev => new Set(prev).add(gs.id))
  }

  const toggleGroupCollapse = (id) =>
    setCollapsedGroups(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })

  // Remove a group's markers (keep the inner steps in place).
  async function ungroupGroup(groupStartId) {
    if (active?.locked) return
    const i = steps.findIndex(s => s.id === groupStartId)
    if (i < 0) return
    let j = i + 1
    while (j < steps.length && !isGroupEnd(steps[j].action)) j++
    await window.api.deleteStep(groupStartId)
    if (j < steps.length) await window.api.deleteStep(steps[j].id)
    setSteps(await window.api.getSteps(active.id))
  }

  // Remove an "End group" marker. If it has a depth-matched start it's a real group, so we
  // ungroup the pair (markers go, inner steps stay). A stray/orphan end just gets deleted.
  async function removeGroupEnd(endId) {
    if (active?.locked) return
    const arr = steps
    const idx = arr.findIndex(s => s.id === endId)
    if (idx < 0) return
    let depth = 1, j = idx - 1
    while (j >= 0) {
      if (isGroupEnd(arr[j].action)) depth++
      else if (isGroupStart(arr[j].action)) { depth--; if (depth === 0) break }
      j--
    }
    await window.api.deleteStep(endId)
    if (j >= 0 && depth === 0) await window.api.deleteStep(arr[j].id)   // matched pair → drop the start too
    setSteps(await window.api.getSteps(active.id))
  }

  // Add an Else divider to an if-block (once) — inserts elseStart just before the matching ifEnd.
  async function addElse(ifStartId) {
    if (active?.locked) return
    const arr = steps
    const i = arr.findIndex(s => s.id === ifStartId)
    if (i < 0) return
    let depth = 1, j = i + 1, endIdx = -1, hasElse = false
    while (j < arr.length && depth > 0) {
      const a = arr[j].action
      if (a === 'ifStart') depth++
      else if (a === 'ifEnd') { depth--; if (depth === 0) { endIdx = j; break } }
      else if (a === 'elseStart' && depth === 1) hasElse = true
      j++
    }
    if (endIdx < 0 || hasElse) return
    const res = await window.api.saveStep({ scenario_id: active.id, action: 'elseStart', params: {}, label: '', sort_order: 0 })
    const ids = arr.map(s => s.id).filter(id => id !== res.id)
    const at = ids.indexOf(arr[endIdx].id)
    await window.api.reorderSteps(active.id, [...ids.slice(0, at), res.id, ...ids.slice(at)])
    setSteps(await window.api.getSteps(active.id))
  }

  // Remove an if-block's markers (ifStart + its elseStart + matching ifEnd), keeping inner steps.
  async function removeIfBlock(ifStartId) {
    if (active?.locked) return
    const arr = steps
    const i = arr.findIndex(s => s.id === ifStartId)
    if (i < 0) return
    let depth = 1, j = i + 1
    const toDelete = [ifStartId]
    while (j < arr.length && depth > 0) {
      const a = arr[j].action
      if (a === 'ifStart') depth++
      else if (a === 'ifEnd') { depth--; if (depth === 0) { toDelete.push(arr[j].id); break } }
      else if (a === 'elseStart' && depth === 1) toDelete.push(arr[j].id)
      j++
    }
    for (const id of toDelete) await window.api.deleteStep(id)
    setSteps(await window.api.getSteps(active.id))
  }

  useEffect(() => {
    if (profileId) {
      loadScenarios()
      window.api.getProfiles().then(async list => {
        const p = list.find(x => x.id === profileId)
        // Always resolve (fallback to a web stub) so the render fork below never sticks on "Loading".
        setProfile(p || { id: profileId, name: profileName, type: 'web' })
        if (p?.project_id) {
          const projs = await window.api.getProjects()
          setProject(projs.find(pr => pr.id === p.project_id) || null)
        }
      })
    }
  }, [profileId])

  // Test Data collections power the "Fill form" one-click step generator.
  useEffect(() => { window.api.getCollections().then(setCollections).catch(() => {}) }, [])

  // While this tab was behind, another one may have edited test data, copied steps in here, or
  // deleted the profile outright. Steps wait for pending saves so a fresh edit isn't read back stale.
  useTabFocus(async () => {
    window.api.getCollections().then(setCollections).catch(() => {})
    if (!profileId) return
    const profiles = await window.api.getProfiles()
    if (!profiles.some(p => p.id === profileId)) { tab.close(); return }
    loadScenarios()
    if (active) {
      await saveChain.current
      setSteps(await window.api.getSteps(active.id))
    }
  })

  useEffect(() => { if (profile?.name) tab.update({ title: profile.name }) }, [profile?.name])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { tab.update({ status: recording ? 'recording' : undefined }) }, [recording])  // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/Cmd+Z undoes the last step position change — unless you're typing in a field (let the
  // browser do text undo there). Re-bound on steps/active change so it sees the current order.
  useEffect(() => {
    if (!tab.active) return
    const onKey = (e) => {
      if (!((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z'))) return
      if (isTyping(e.target)) return
      e.preventDefault()
      undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [steps, active, tab.active])  // eslint-disable-line react-hooks/exhaustive-deps

  // ── Copy / paste steps between scenarios ─────────────────────────────────────
  // Ctrl/Cmd+C puts the checked steps on an app clipboard; Ctrl/Cmd+V appends them to whichever
  // scenario is open (another profile's too — step ids are global). Dragging a step onto a
  // sidebar scenario does the same with the mouse.
  function flash(text) {
    setClipMsg(text)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setClipMsg(null), 2800)
  }

  // Right-clicking a step inside the tick-box selection acts on the whole selection; outside it,
  // on that one step (its whole unit) without disturbing what's ticked.
  function openStepMenu(id, x, y) {
    const base = selectedIds.has(id) && selectedIds.size > 1 ? [...selectedIds] : [id]
    setCtxMenu({ x, y, anchor: id, ids: expandUnits(base) })
  }

  async function runStepMenu(kind, target) {
    const { ids, anchor } = ctxMenu
    setCtxMenu(null)
    if (kind === 'copy' || kind === 'cut') return putOnClipboard(ids, kind === 'cut')
    if (kind === 'paste')     return pasteStepsInto(active, stepClipboard.ids, { cut: stepClipboard.cut, afterId: anchor })
    if (kind === 'duplicate') return pasteStepsInto(active, ids, { afterId: anchor })
    if (kind === 'copyTo')    return pasteStepsInto(target, ids)
    if (kind === 'moveTo')    return pasteStepsInto(target, ids, { cut: true })
    if (kind === 'delete') {
      if (!(await confirmDialog(`Delete ${ids.length} step${ids.length !== 1 ? 's' : ''}?`, { confirmText: 'Delete', danger: true }))) return
      for (const id of ids) await window.api.deleteStep(id)
      setSteps(await window.api.getSteps(active.id))
      setSelectedIds(new Set())
    }
  }

  function putOnClipboard(ids, cut) {
    stepClipboard = { ids, cut }
    flash(`${cut ? '✂' : '⧉'} ${ids.length} step${ids.length !== 1 ? 's' : ''} ${cut ? 'cut' : 'copied'} — Ctrl+V in any scenario`)
  }

  const expandUnits = (ids) => expandUnitsIn(steps, ids)

  // Copy (or move, with `cut`) steps into `scenario`. copySteps always appends, so when an anchor
  // is given we reorder the fresh copies in behind it — pasting "below this step" instead of at the
  // very end. Originals are deleted only after the copy came back ok, so nothing is lost on failure.
  async function pasteStepsInto(scenario, ids, { cut = false, afterId = null } = {}) {
    if (!ids.length || (scenario.id === active?.id && cut && !afterId)) return
    if (scenario.locked) return flash(`✗ ${scenario.name} is locked`)
    const sameScenario = scenario.id === active?.id
    const res = await window.api.copySteps(ids, scenario.id)
    if (!res?.ok) return flash(`✗ ${res?.error || 'Copy failed'}`)

    if (cut) for (const id of ids) await window.api.deleteStep(id)

    if (sameScenario || cut) {
      let fresh = await window.api.getSteps(active.id)
      // Anchor on the END of the unit, so pasting next to a Group/If lands after its body.
      const ai = steps.findIndex(s => s.id === afterId)
      const anchor = ai >= 0 ? steps[unitRange(steps, ai)[1]].id : null
      const order = sameScenario && anchor ? placeAfter(fresh.map(s => s.id), res.count, anchor) : null
      if (order) {
        await window.api.reorderSteps(active.id, order)
        fresh = await window.api.getSteps(active.id)
      }
      setSteps(fresh)
      setSelectedIds(new Set())
    }
    const n = res.count
    flash(`✓ ${cut ? 'Moved' : 'Copied'} ${n} step${n !== 1 ? 's' : ''} → ${scenario.name}`)
    if (cut) stepClipboard = { ids: [], cut: false }
  }

  useEffect(() => {
    if (!tab.active) return
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k !== 'c' && k !== 'x' && k !== 'v') return
      if (isTyping(e.target)) return
      if (k === 'v') {
        if (!stepClipboard.ids.length || !active || active.locked) return
        e.preventDefault()
        pasteStepsInto(active, stepClipboard.ids, { cut: stepClipboard.cut, afterId: activeId })
        return
      }
      // Ticked step cards win over any stray text selection — shift-clicking checkboxes leaves
      // one behind, and that was swallowing the shortcut. Text copy still works with nothing ticked.
      if (!selectedIds.size) return
      if (k === 'x' && active?.locked) return
      e.preventDefault()
      putOnClipboard(expandUnits([...selectedIds]), k === 'x')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [steps, active, selectedIds, activeId, tab.active])  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(flashTimer.current), [])

  async function loadScenarios() {
    const data = await window.api.getScenarios(profileId)
    setScenarios(data)
    if (data.length && !active) selectScenario(data[0])
  }

  async function selectScenario(scenario) {
    setActive(scenario)
    setExpandedIds(new Set())   // collapse for a clean overview on switch
    setSelectedIds(new Set())   // drop any bulk selection from the previous scenario
    setCollapsedGroups(new Set())
    undoStack.current = []      // undo history is per-scenario
    lastClicked.current = null
    const s = await window.api.getSteps(scenario.id)
    setSteps(s)
  }

  async function setPrerequisite(preId) {
    if (!active || active.locked) return
    const updated = { ...active, prerequisite_id: preId || null }
    await window.api.saveScenario(updated)
    setActive(updated)
    setScenarios(await window.api.getScenarios(profileId))
  }

  // Inline message instead of a native alert(): on Windows a native modal leaves the webContents
  // without keyboard focus, so the NEXT screen's inputs go dead (e.g. renaming the copy in Edit
  // Profile). lib/confirm + inline toasts exist precisely to avoid native modals.
  async function duplicateProfile() {
    const res = await window.api.duplicateProfile(profileId)
    setDupMsg(res?.id
      ? `✓ Duplicated as "${profileName} (copy)" — open it from the Dashboard, then change its Base URL`
      : `✗ ${res?.error || 'Could not duplicate profile'}`)
    setTimeout(() => setDupMsg(null), 5000)
  }

  // Export this whole profile (scenarios + steps + the test-data collections it references) to a
  // shareable .json bundle another QA can import from their Dashboard.
  async function shareProfile() {
    const res = await window.api.exportProfile(profileId)
    setShareMsg(res?.ok ? '✓ Saved' : `✗ ${res?.error || 'Export failed'}`)
    setTimeout(() => setShareMsg(null), 2500)
  }

  async function createScenario() {
    if (!newName.trim()) return
    const result = await window.api.saveScenario({
      profile_id: profileId, name: newName.trim(), sort_order: scenarios.length
    })
    setNewName('')
    const data = await window.api.getScenarios(profileId)
    setScenarios(data)
    const created = data.find(s => s.id === result.id)
    if (created) selectScenario(created)
  }

  async function deleteScenario(id) {
    if (!(await confirmDialog('Delete this scenario and all its steps?', { confirmText: 'Delete' }))) return
    await window.api.deleteScenario(id)
    if (active?.id === id) { setActive(null); setSteps([]) }
    const data = await window.api.getScenarios(profileId)
    setScenarios(data)
    if (data.length) selectScenario(data[0])
  }

  // Reorder scenarios — Run All executes them top→bottom (e.g. Login → Logout → Login).
  // Drag a scenario's grip onto another row to drop it just before that row.
  async function reorderScenarioByDrag(dragId, beforeId) {
    if (!dragId || dragId === beforeId) return
    const ids = scenarios.map(s => s.id)
    const from = ids.indexOf(dragId)
    if (from < 0) return
    ids.splice(from, 1)
    const to = beforeId == null ? ids.length : ids.indexOf(beforeId)
    ids.splice(to < 0 ? ids.length : to, 0, dragId)
    const next = ids.map(id => scenarios.find(s => s.id === id))
    setScenarios(next)
    await window.api.reorderScenarios(profileId, ids)
  }

  // Inline rename: open the editor, then commit (keeps the same id / steps / order).
  function startRename(s) { setEditingId(s.id); setEditName(s.name) }
  function cancelRename() { setEditingId(null); setEditName('') }
  async function commitRename(s) {
    const name = editName.trim()
    if (!name || name === s.name) { cancelRename(); return }
    const updated = { ...s, name }
    await window.api.saveScenario(updated)
    setScenarios(prev => prev.map(x => x.id === s.id ? updated : x))
    if (active?.id === s.id) setActive(updated)
    cancelRename()
  }

  // Skip / unskip a scenario — skipped scenarios are excluded from Run All (an explicit
  // single-scenario ▶ run still runs them).
  async function toggleSkipScenario(id) {
    const s = scenarios.find(x => x.id === id)
    if (!s) return
    const updated = { ...s, skipped: s.skipped ? 0 : 1 }
    await window.api.saveScenario(updated)
    setScenarios(prev => prev.map(x => x.id === id ? updated : x))
    if (active?.id === id) setActive(updated)
  }

  // Lock / unlock a scenario — a locked scenario's steps are read-only (no add, edit, reorder,
  // delete or record), so a finished/approved scenario can't be changed by accident. It still runs.
  async function toggleLockScenario(id) {
    const s = scenarios.find(x => x.id === id)
    if (!s) return
    const updated = { ...s, locked: s.locked ? 0 : 1 }
    await window.api.saveScenario(updated)
    setScenarios(prev => prev.map(x => x.id === id ? updated : x))
    if (active?.id === id) setActive(updated)
  }

  // Duplicate a scenario (+ its steps) within this profile, then select the copy.
  async function duplicateScenario(id) {
    const res = await window.api.duplicateScenario(id)
    const data = await window.api.getScenarios(profileId)
    setScenarios(data)
    if (res?.id) { const c = data.find(s => s.id === res.id); if (c) selectScenario(c) }
  }

  async function addStep(actionKey) {
    if (!active || active.locked) return
    const def = ACTION_DEFS[actionKey]
    const keyword = CATEGORY_KEYWORD[def?.category] || 'When'
    const initParams = actionKey === 'ifStart'
      ? { _keyword: keyword, cond: { type: 'visible', selector: '', mode: 'contains', negate: false } }
      : { _keyword: keyword }
    const res = await window.api.saveStep({
      scenario_id: active.id,
      action: actionKey,
      params: initParams,
      label: '',
      sort_order: steps.length
    })
    // A group / if-block is always a balanced pair: adding the start drops in its matching End
    // right after it, so an orphan end can never be created from the palette.
    const newIds = [res?.id]
    if (isGroupStart(actionKey) || actionKey === 'ifStart') {
      const endAction = actionKey === 'ifStart' ? 'ifEnd' : 'groupEnd'
      const end = await window.api.saveStep({
        scenario_id: active.id, action: endAction, params: {}, label: '', sort_order: steps.length + 1
      })
      newIds.push(end?.id)
    }
    let updated = await window.api.getSteps(active.id)
    // Drop the new step(s) right below the step you're currently on (the last-clicked
    // card) instead of always at the very bottom. If a group card is active, land after
    // its whole body. Falls back to the bottom when no card is active.
    const fresh = newIds.filter(Boolean)
    if (activeId && fresh.length && updated.some(s => s.id === activeId)) {
      const ai = updated.findIndex(s => s.id === activeId)
      const [, end] = unitRange(updated, ai)         // active step's whole unit (group carries its body)
      const anchor = updated[end].id
      const rest = updated.map(s => s.id).filter(id => !fresh.includes(id))
      const at = rest.indexOf(anchor) + 1
      const order = [...rest.slice(0, at), ...fresh, ...rest.slice(at)]
      await window.api.reorderSteps(active.id, order)
      updated = await window.api.getSteps(active.id)
    }
    setSteps(updated)
    if (res?.id) {
      setActiveId(res.id)   // make it the new anchor so the next add stacks below this one
      setExpandedIds(prev => new Set(prev).add(res.id))   // open the new step for editing
    }
  }

  // Drop a whole mapped form in as one fill card per field — selector + {{token}} pre-wired
  // from the collection. Fields without a selector still get a card to complete with 🎯 Pick.
  async function insertFormFill(collection) {
    setFillMenu(false)
    if (!active || active.locked || !collection?.fields?.length) return
    let order = steps.length
    for (const f of collection.fields) {
      await window.api.saveStep({
        scenario_id: active.id,
        action: 'fill',
        params: { _keyword: 'When', selector: f.selector || '', value: `{{${collection.name}.${f.name}}}` },
        label: '',
        sort_order: order++
      })
    }
    setSteps(await window.api.getSteps(active.id))
  }

  const refreshCollections = () => window.api.getCollections().then(setCollections).catch(() => {})

  // Called by the inline data modal after it saves a collection. `tokenizations` is a list
  // of { stepId, token } so we rewrite the source steps' value → {{Collection.field}}.
  async function onDataSaved(tokenizations = []) {
    for (const { stepId, token } of tokenizations) {
      const s = steps.find(x => x.id === stepId)
      if (!s) continue
      await window.api.saveStep({ ...s, params: { ...stepParams(s), value: token } })
    }
    if (tokenizations.length && active) setSteps(await window.api.getSteps(active.id))
    await refreshCollections()
    setDataModal(false)
  }

  function updateStep(step) {
    if (active?.locked) return
    // Update the in-memory state synchronously so a controlled input reflects the new
    // value on the same render as the keystroke. Awaiting the DB save before setState
    // makes the value lag the keystroke, which forces React to reset the caret to the end
    // of the field on every character. Persist in the background instead, serialized
    // through a chain so rapid edits still land in order.
    setSteps(prev => prev.map(s => s.id === step.id ? step : s))
    saveChain.current = saveChain.current
      .then(() => window.api.saveStep(step))
      .catch(() => {})
  }

  // Ctrl+F → Replace all: case-insensitive literal replace of `find` with `replace` across this
  // scenario's steps (string params + label), like VSCode's find/replace scoped to the open file.
  // Confirmed first because, unlike reorders, this edit isn't on the undo stack.
  async function replaceAll() {
    if (active?.locked || !find) return
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    let occ = 0
    const changes = []
    for (const s of steps) {
      const sp = stepParams(s)
      let changed = false
      const np = {}
      for (const [k, v] of Object.entries(sp)) {
        const m = typeof v === 'string' ? v.match(re) : null
        if (m) { np[k] = v.replace(re, () => replace); occ += m.length; changed = true }
        else np[k] = v
      }
      let nl = s.label
      const lm = typeof s.label === 'string' ? s.label.match(re) : null
      if (lm) { nl = s.label.replace(re, () => replace); occ += lm.length; changed = true }
      if (changed) changes.push({ ...s, params: np, label: nl })
    }
    if (!changes.length) return
    if (!(await confirmDialog(`Replace ${occ} occurrence${occ !== 1 ? 's' : ''} of "${find}" with "${replace}" across ${changes.length} step${changes.length !== 1 ? 's' : ''}?`,
      { confirmText: 'Replace All' }))) return
    for (const st of changes) await window.api.saveStep(st)
    setSteps(await window.api.getSteps(active.id))
  }

  async function deleteStep(id) {
    if (active?.locked) return
    await window.api.deleteStep(id)
    setSteps(prev => prev.filter(s => s.id !== id))
    setSelectedIds(prev => { if (!prev.has(id)) return prev; const n = new Set(prev); n.delete(id); return n })
  }

  // Snapshot the current step order for undo (position changes only). Capped so it can't grow forever.
  const pushUndo = () => { undoStack.current.push(steps.map(s => s.id)); if (undoStack.current.length > 50) undoStack.current.shift() }

  // Undo the last position change — re-apply a saved order. Skipped if the step SET changed since
  // (a delete/add/group), since a reorder can't reconstruct that.
  async function undo() {
    if (active?.locked) return
    const order = undoStack.current.pop()
    if (!order) return
    const cur = steps.map(s => s.id)
    if (order.length !== cur.length || !order.every(id => cur.includes(id)) || order.join() === cur.join()) return
    await window.api.reorderSteps(active.id, order)
    setSteps(await window.api.getSteps(active.id))
  }

  // Group markers are anonymous and matched by depth, so a valid arrangement is just balanced
  // parentheses: depth never goes negative and ends at 0. Used to reject an end-marker drag that
  // would invert or cross markers.
  function groupsBalanced(arr) {
    let depth = 0
    for (const s of arr) {
      if (isBlockStart(s.action)) depth++
      else if (isBlockEnd(s.action) && --depth < 0) return false
    }
    return depth === 0
  }

  // The contiguous span [start,end] of the "unit" at idx: a whole group (start→matched end)
  // if idx is a group marker, otherwise just the single step. Used for block-aware moves.

  // Move a step OR a whole group, swapping with the adjacent sibling at the same nesting
  // level. Won't move a unit out of (or into) its parent group — that keeps pairing intact.
  async function moveStep(id, direction) {
    if (active?.locked) return
    const arr = steps
    const idx = arr.findIndex(s => s.id === id)
    if (idx < 0) return
    const [us, ue] = unitRange(arr, idx)
    const ids = arr.map(s => s.id)
    let newIds
    if (direction === 'up') {
      if (us === 0) return
      const [ps, pe] = unitRange(arr, us - 1)
      if (pe !== us - 1) return   // previous element is our parent's open marker → at boundary
      newIds = [...ids.slice(0, ps), ...ids.slice(us, ue + 1), ...ids.slice(ps, us), ...ids.slice(ue + 1)]
    } else {
      if (ue >= arr.length - 1) return
      if (isBlockEnd(arr[ue + 1].action)) return   // next is our parent's close marker → boundary
      const [ns, ne] = unitRange(arr, ue + 1)
      newIds = [...ids.slice(0, us), ...ids.slice(ns, ne + 1), ...ids.slice(us, ue + 1), ...ids.slice(ne + 1)]
    }
    pushUndo()
    await window.api.reorderSteps(active.id, newIds)
    setSteps(await window.api.getSteps(active.id))
  }

  // Drag-and-drop: move the dragged unit (a step, or a whole group if its start is dragged)
  // to just BEFORE `beforeId` (or to the end when null). Dropping between a group's markers
  // makes the step a member of that group — membership is purely positional.
  async function reorderByDrag(dragStepId, beforeId) {
    if (!dragStepId || active?.locked) return
    const arr = steps
    const di = arr.findIndex(s => s.id === dragStepId)
    if (di < 0) return

    // Multi-move: dragging a step that's part of a (multi) checkbox selection moves the WHOLE
    // selection together, dropped as a contiguous block before `beforeId` (or to the end).
    // Each selected item is expanded to its whole unit (a selected group carries its body), so
    // the moved block is always balanced; relative order is preserved.
    if (selectedIds.has(dragStepId) && selectedIds.size > 1) {
      const moveIdx = new Set()
      arr.forEach((s, i) => { if (selectedIds.has(s.id)) { const [u, e] = unitRange(arr, i); for (let k = u; k <= e; k++) moveIdx.add(k) } })
      const bi = beforeId == null ? -1 : arr.findIndex(s => s.id === beforeId)
      if (bi >= 0 && moveIdx.has(bi)) return   // dropping inside the moving block — no-op
      const ids = arr.map(s => s.id)
      const moving = [...moveIdx].sort((a, b) => a - b).map(i => ids[i])
      const movingSet = new Set(moving)
      const remaining = ids.filter(id => !movingSet.has(id))
      let at = beforeId == null ? remaining.length : remaining.indexOf(beforeId)
      if (at < 0) at = remaining.length
      const newIds = [...remaining.slice(0, at), ...moving, ...remaining.slice(at)]
      if (newIds.join() === ids.join()) return
      pushUndo()
      await window.api.reorderSteps(active.id, newIds)
      setSteps(await window.api.getSteps(active.id))
      return
    }

    // Dragging an END marker (group or if) resizes the block: move ONLY the marker (don't carry the
    // whole block), so the tester can pull adjacent steps in/out. Reject if the result unbalances
    // markers (e.g. dropping the end above its start), which would invert the block.
    if (isBlockEnd(arr[di].action)) {
      if (dragStepId === beforeId) return
      const ids = arr.map(s => s.id)
      const without = ids.filter(id => id !== dragStepId)
      let at = beforeId == null ? without.length : without.indexOf(beforeId)
      if (at < 0) at = without.length
      const newIds = [...without.slice(0, at), dragStepId, ...without.slice(at)]
      if (newIds.join() === ids.join()) return
      if (!groupsBalanced(newIds.map(id => arr.find(s => s.id === id)))) return
      pushUndo()
      await window.api.reorderSteps(active.id, newIds)
      setSteps(await window.api.getSteps(active.id))
      return
    }

    if (dragStepId === beforeId) return
    const [us, ue] = unitRange(arr, di)
    if (beforeId != null) {
      const bi = arr.findIndex(s => s.id === beforeId)
      if (bi >= us && bi <= ue) return   // can't drop a unit inside itself
    }
    const ids = arr.map(s => s.id)
    const unit = ids.slice(us, ue + 1)
    const remaining = [...ids.slice(0, us), ...ids.slice(ue + 1)]
    let at = beforeId == null ? remaining.length : remaining.indexOf(beforeId)
    if (at < 0) at = remaining.length
    const newIds = [...remaining.slice(0, at), ...unit, ...remaining.slice(at)]
    if (newIds.join() === ids.join()) return   // no-op
    pushUndo()
    await window.api.reorderSteps(active.id, newIds)
    setSteps(await window.api.getSteps(active.id))
  }

  const onDropBefore = (beforeId) => { const d = dragId; setDragId(null); setOverId(null); if (d) reorderByDrag(d, beforeId) }

  async function record() {
    if (!active || active.locked || !profile) return
    if (!profile.base_url?.trim()) { alert('Set a Base URL in this profile before recording.'); return }
    if (recorderBusy) {
      await confirmDialog('Another tab is already recording. Press Stop in that recording browser first.',
        { title: 'Already recording', confirmText: 'OK', danger: false })
      return
    }
    setRecording(true)
    setRecNotice(null)

    // Track everything created this session so the tester can discard the whole
    // recording on Stop (e.g. a misclick run, or the flow errored partway).
    let navId = null            // the auto-added "Open the app" step, if we add one
    const recordedIds = []      // steps captured live from the recorder

    // Replay the PREREQUISITE chain first (e.g. a separate Login scenario), mirroring an
    // isolated run — so recording a scenario whose steps assume a logged-in state lands you
    // there instead of stranded on the login page. Resolved fresh here (not from state) so a
    // just-set prerequisite is picked up. Prereq steps are replayed only, never saved.
    const prereq = await resolvePrereqChain(active.prerequisite_id)

    // A runnable scenario must start by opening the app. If empty AND there's no prerequisite to
    // position the page, add an "Open the app" navigate so the recorded steps have a page to run
    // against. (With a prerequisite, that chain already opens/logs in — don't double-navigate.)
    let current = steps
    if (current.length === 0 && !active.prerequisite_id) {
      const navRes = await window.api.saveStep({
        scenario_id: active.id, action: 'navigate',
        params: { _keyword: 'Given', url: '' }, label: 'Open the app', sort_order: 0
      })
      if (navRes?.id) navId = navRes.id
      current = await window.api.getSteps(active.id)
      setSteps(current)
    }

    // Serialize live saves so rapid actions keep their order on the canvas.
    let order = current.length
    let chain = Promise.resolve()
    const onStep = (payload) => {
      chain = chain.then(async () => {
        const res = await window.api.saveStep({
          scenario_id: active.id,
          action: payload.action,
          params: buildRecordedParams(payload),
          label: payload.label || '',
          sort_order: order++
        })
        if (res?.id) recordedIds.push(res.id)
        setSteps(await window.api.getSteps(active.id))
      })
    }
    recorderBusy = true
    window.api.onRecorderStep(onStep)
    // Non-fatal heads-up if some prior steps couldn't replay (stale selector etc.) — the
    // browser stays open so the tester keeps finding components by hand. Show it as a
    // dismissible toast, NEVER a native modal: a blocking alert here steals focus and
    // interrupts the hunt before they've even pressed Start.
    window.api.onRecorderNotice?.(msg => setRecNotice(msg))

    try {
      const res = await window.api.startRecording({
        url: profile.base_url,
        baseUrl: profile.base_url,
        browser: profile.browser || 'chromium',
        mobile: !!profile.mobile,
        steps: [...prereq, ...current],   // prerequisite (login) chain replays first
        runSteps: true
      })
      await chain
      // The session is over the moment this returns — say so BEFORE the keep/discard question,
      // or the tester is asked about a finished take while the button still reads "Recording…".
      setRecording(false)
      if (res && !res.ok && res.error) alert('Recorder: ' + res.error)

      // Keep or discard the captured steps — a safety net for a bad/errored take.
      if (recordedIds.length > 0) {
        const n = recordedIds.length
        const keep = await confirmDialog(
          `Recording captured ${n} step${n !== 1 ? 's' : ''}. Keep them on the canvas?`,
          { title: 'Recording finished', confirmText: 'Keep', cancelText: 'Discard', danger: false }
        )
        if (!keep) {
          for (const id of recordedIds) await window.api.deleteStep(id)
          if (navId) await window.api.deleteStep(navId)   // also undo the auto-added "Open the app"
        }
      }
      setSteps(await window.api.getSteps(active.id))
    } catch (e) {
      alert('Recorder error: ' + (e?.message || 'unknown'))
    } finally {
      recorderBusy = false
      window.api.offRecorderStep()
      window.api.offRecorderNotice?.()
      setRecording(false)
      setRecNotice(null)   // clear the replay heads-up once the session ends
    }
  }

  const locked = !!active?.locked

  // Palette shows only the active profile's platform (native android actions vs web actions).
  const palette = actionsForPlatform(profile?.type === 'android' ? 'android' : 'web')
  const filteredCategories = ACTION_CATEGORIES.map(cat => ({
    cat,
    actions: palette[cat].filter(a =>
      !search || a.label.toLowerCase().includes(search.toLowerCase())
    )
  })).filter(({ actions }) => actions.length > 0)

  // ── Profile not selected yet ──────────────────────────────────────────────
  if (!profileId) {
    return (
      <ProfilePicker navigate={navigate}
        onPick={p => navigate('scenarios', { profileId: p.id, profileName: p.name })} />
    )
  }

  // Profile still resolving — hold off so we don't flash the wrong workspace (web vs API).
  if (!profile) {
    return <div className="fade-in" style={{ padding: 40, color: 'var(--text-muted)' }}>Loading…</div>
  }

  // ── API profile: a Postman/SoapUI-style request workspace, not step cards ──
  if (profile.type === 'api') {
    return <ApiWorkspace profile={profile} profileName={profileName} project={project} navigate={navigate} />
  }

  // ── Main builder ──────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 80px - var(--tabbar-h))', overflow: 'hidden' }}>
      {ctxMenu && (
        <StepContextMenu at={ctxMenu} ids={ctxMenu.ids} clip={stepClipboard} locked={locked}
          scenarios={scenarios} currentScenarioId={active?.id}
          onAct={runStepMenu} onClose={() => setCtxMenu(null)} />
      )}

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexShrink: 0 }}>
        {project && (
          <button className="btn-ghost btn-sm" onClick={() => navigate('dashboard', { projectId: project.id, projectName: project.name })}
            title={`Back to project ${project.name}`} style={{ flexShrink: 0 }}>
            ← {project.name}
          </button>
        )}
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Scenario Builder</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
            Profile: <strong>{profileName}</strong>
          </p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          {dupMsg && (
            <span style={{ fontSize: 12, maxWidth: 300, lineHeight: 1.3,
              color: dupMsg.startsWith('✓') ? '#10B981' : '#EF4444' }}>{dupMsg}</span>
          )}
          <button onClick={duplicateProfile} title="Clone this profile and all its scenarios (e.g. staging → prebau)" style={{
            padding: '7px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600,
            background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-muted)', cursor: 'pointer'
          }}>
            ⧉ Duplicate Profile
          </button>
          <button onClick={shareProfile} title="Export this profile (+ its test data) to a file you can share with other QA" style={{
            padding: '7px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600,
            background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-muted)', cursor: 'pointer'
          }}>
            {shareMsg || '⬆ Share Profile'}
          </button>
          <CopyToProject profileId={profileId} currentProjectId={project?.id}
            label="→ Copy to project"
            onDone={m => { setDupMsg(m); setTimeout(() => setDupMsg(null), 5000) }} />
          {active && !locked && (
            <button onClick={record} disabled={recording} title="Open the app and record your actions as steps" style={{
              padding: '7px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600,
              background: recording ? 'rgba(239,68,68,0.12)' : 'transparent',
              border: `1px solid ${recording ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
              color: recording ? '#EF4444' : 'var(--text-muted)',
              cursor: recording ? 'default' : 'pointer'
            }}>
              {recording ? '● Recording…' : '● Record'}
            </button>
          )}
          {recNotice && (
            <div style={{
              position: 'fixed', left: '50%', bottom: 22, transform: 'translateX(-50%)', zIndex: 200,
              maxWidth: 540, display: 'flex', alignItems: 'flex-start', gap: 10,
              padding: '11px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.5,
              background: 'var(--warn-bg)', border: '1.5px solid var(--warn-line)',
              color: 'var(--ink)', boxShadow: '0 6px 20px rgba(0,0,0,.18)'
            }}>
              <span style={{ flex: 1 }}>{recNotice} <span style={{ color: 'var(--ink-soft)' }}>— keep going; pick up from here by hand.</span></span>
              <button onClick={() => setRecNotice(null)} title="Dismiss"
                style={{ background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 16, cursor: 'pointer', lineHeight: 1, flexShrink: 0 }}>×</button>
            </div>
          )}
          <RunDataPicker options={runSetOptions} value={runAllSetId} onChange={setRunAllDataSetId} />
          <button className="btn-primary" onClick={() => navigate('run', { profileId, dataSetId: runAllSetId })}
            title="Run all scenarios in order, in one continuous browser session (state carries over)">
            ▶ Run All
          </button>
        </div>
      </div>

      {/* Two-pane */}
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 12, flex: 1, overflow: 'hidden', minHeight: 0 }}>

        {/* ── LEFT: Scenario list + Step Library ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflow: 'hidden' }}>

          {/* Scenario list */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, flexShrink: 0 }}>
            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)',
              fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)' }}>
              Scenarios
            </div>
            <div style={{ padding: 8 }}>
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  placeholder="New scenario…" onKeyDown={e => e.key === 'Enter' && createScenario()}
                  style={{ fontSize: 12, flex: 1 }} />
                <button className="btn-primary" style={{ padding: '6px 10px' }} onClick={createScenario}>+</button>
              </div>
              {scenarios.length > 4 && (
                <input value={scenarioSearch} onChange={e => setScenarioSearch(e.target.value)}
                  placeholder="🔍 Filter scenarios…" style={{ fontSize: 12, width: '100%', marginBottom: 6 }} />
              )}
              <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                {scenarios.length === 0 && (
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>No scenarios yet</p>
                )}
                {(() => {
                  const q = scenarioSearch.trim().toLowerCase()
                  const visible = q ? scenarios.filter(s => s.name.toLowerCase().includes(q)) : scenarios
                  if (scenarios.length > 0 && visible.length === 0) {
                    return <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>No matches</p>
                  }
                  const dragEnabled = !q   // reordering only makes sense against the full, unfiltered order
                  return visible.map(s => (
                    <ScenarioRow key={s.id} s={s}
                      active={active?.id === s.id}
                      editing={editingId} editName={editName} setEditName={setEditName}
                      onSelect={selectScenario}
                      onStartRename={startRename} onCommitRename={commitRename} onCancelRename={cancelRename}
                      onDuplicate={duplicateScenario} onDelete={deleteScenario} onToggleSkip={toggleSkipScenario}
                      onToggleLock={toggleLockScenario}
                      dragEnabled={dragEnabled}
                      isOver={overSid === s.id && dragSid !== s.id}
                      isDragging={dragSid === s.id}
                      onDragStart={() => setDragSid(s.id)}
                      onDragEnd={() => { setDragSid(null); setOverSid(null) }}
                      onDragOver={e => { if (dragSid || (dragId && s.id !== active?.id)) { e.preventDefault(); setOverSid(s.id) } }}
                      title={dragId ? 'Drop to move these steps here — hold Ctrl to copy instead' : undefined}
                      onDrop={e => {
                        e.preventDefault()
                        if (dragId) {
                          // Plain drag moves (what dragging means everywhere else); Ctrl/Alt copies.
                          if (s.id !== active?.id && !active?.locked) {
                            const ids = expandUnits(selectedIds.has(dragId) && selectedIds.size > 1 ? [...selectedIds] : [dragId])
                            pasteStepsInto(s, ids, { cut: !(e.ctrlKey || e.altKey) })
                          }
                        } else reorderScenarioByDrag(dragSid, s.id)
                        setDragSid(null); setOverSid(null)
                      }}
                    />
                  ))
                })()}
              </div>
            </div>
          </div>

          {/* Step Library */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
            flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
                color: 'var(--text-muted)', marginBottom: 6 }}>Step Library</div>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search actions…" style={{ fontSize: 12, width: '100%' }} />
              {/* Create/capture test data without leaving the builder. */}
              {active && !locked && (
                <button onClick={() => setDataModal(true)} title="Turn this scenario's values into reusable test data, or add fields by hand"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                    marginTop: 6, padding: '6px 10px', borderRadius: 6, background: 'var(--surface2)',
                    border: '1px dashed var(--border)', color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  <span>💾 Capture / create test data</span>
                  <span style={{ color: 'var(--accent)', fontSize: 14 }}>+</span>
                </button>
              )}
              {/* One-click: drop a mapped Test Data collection in as pre-wired fill steps. */}
              {active && !locked && collections.length > 0 && (
                <div style={{ position: 'relative', marginTop: 6 }}>
                  <button onClick={() => setFillMenu(o => !o)} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                    padding: '6px 10px', borderRadius: 6, background: 'var(--accent-soft, var(--surface2))',
                    border: '1px solid var(--accent)', color: 'var(--accent)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    <span>▦ Fill form from data…</span>
                    <span style={{ fontSize: 10 }}>▾</span>
                  </button>
                  {fillMenu && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20, marginTop: 4,
                      background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6,
                      boxShadow: '0 6px 20px rgba(0,0,0,.18)', overflow: 'hidden' }}>
                      {collections.map(c => {
                        const mapped = c.fields.filter(f => f.selector).length
                        return (
                          <button key={c.id} onClick={() => insertFormFill(c)} style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                            textAlign: 'left', padding: '7px 10px', background: 'none', border: 'none',
                            borderBottom: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, cursor: 'pointer' }}>
                            <span>{c.name}</span>
                            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                              {c.fields.length} field{c.fields.length !== 1 ? 's' : ''}{mapped < c.fields.length ? ` · ${mapped} mapped` : ''}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
              {!active ? (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 8px' }}>
                  Select a scenario first
                </p>
              ) : locked ? (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 8px', lineHeight: 1.5 }}>
                  🔒 This scenario is locked.<br />Unlock it to add or edit steps.
                </p>
              ) : (
                filteredCategories.map(({ cat, actions }) => (
                  <div key={cat} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
                      color: 'var(--text-muted)', padding: '2px 4px', marginBottom: 3 }}>{cat}</div>
                    {actions.map(action => (
                      <button key={action.key} onClick={() => addStep(action.key)} title={action.help} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        width: '100%', textAlign: 'left', padding: '6px 10px', borderRadius: 6, marginBottom: 2,
                        background: 'var(--surface2)', border: '1px solid var(--border)',
                        color: 'var(--text)', fontSize: 12, cursor: 'pointer'
                      }}>
                        <span style={{ fontWeight: 500 }}>{action.label}</span>
                        <span style={{ color: 'var(--accent)', fontSize: 14, fontWeight: 700, flexShrink: 0 }}>+</span>
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── RIGHT: Canvas ── */}
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
          display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {!active ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-muted)', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 36 }}>◈</div>
              <p>Select or create a scenario to get started.</p>
            </div>
          ) : (
            <>
              <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{active.name}</span>
                  {locked && (
                    <span title="This scenario is locked — its steps are read-only"
                      style={{ fontSize: 10, fontWeight: 700, color: '#F59E0B', background: 'rgba(245,158,11,0.12)',
                        border: '1px solid rgba(245,158,11,0.4)', borderRadius: 999, padding: '2px 9px' }}>
                      🔒 LOCKED
                    </span>
                  )}
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {steps.length} step{steps.length !== 1 ? 's' : ''}
                  </span>
                  {clipMsg && (
                    <span style={{ fontSize: 11, fontWeight: 600, color: clipMsg.startsWith('✗') ? '#EF4444' : '#10B981' }}>{clipMsg}</span>
                  )}
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RunDataPicker options={runSetOptions} value={scenarioSetId} onChange={setScenarioDataSetId} compact />
                    <button className="btn-primary" onClick={() => navigate('run', { profileId, scenarioId: active.id, scenarioName: active.name, dataSetId: scenarioSetId })}
                      title="Run just this scenario (with its 'Run needs' prerequisite) in a fresh browser"
                      style={{ padding: '5px 12px', fontSize: 12 }}>
                      ▶ Run scenario
                    </button>
                    {/* Lock/Unlock lives in each scenario row's ⋯ menu — no duplicate button here. */}
                    {selectedIds.size > 0 && !locked && (
                      <>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{selectedIds.size} selected · right-click for copy / move · Ctrl+C, Ctrl+X, Ctrl+V</span>
                        <button onClick={groupSelected} title="Wrap these steps in a group (then name it / make it repeat)"
                          style={{ background: 'var(--accent-dim)', border: '1px solid var(--accent)', borderRadius: 6,
                          padding: '5px 8px', fontSize: 11, fontWeight: 600, color: 'var(--accent)', cursor: 'pointer' }}>
                          ⊞ Group
                        </button>
                        <CopyStepsToScenarioButton scenarios={scenarios} currentScenarioId={active.id}
                          stepIds={[...selectedIds]} onCopied={clearSelection} />
                        <button onClick={deleteSelected} style={{ background: 'rgba(239,68,68,0.1)',
                          border: '1px solid rgba(239,68,68,0.35)', borderRadius: 6, padding: '5px 8px',
                          fontSize: 11, fontWeight: 600, color: '#EF4444', cursor: 'pointer' }}>
                          🗑 Delete {selectedIds.size}
                        </button>
                        <button onClick={clearSelection} style={{ background: 'none', border: '1px solid var(--border)',
                          borderRadius: 6, padding: '5px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>Clear</button>
                      </>
                    )}
                    <CopyToProfileButton currentProfileId={profileId} scenarioId={active.id} />
                    {steps.length > 1 && (
                      <>
                        {!locked && (
                          <button onClick={selectedIds.size === steps.length ? clearSelection : selectAll}
                            style={{ background: 'none', border: '1px solid var(--border)',
                            borderRadius: 6, padding: '5px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>
                            {selectedIds.size === steps.length ? 'Deselect all' : 'Select all'}
                          </button>
                        )}
                        {!locked && (
                          <button onClick={undo} title="Undo last move (Ctrl+Z)" style={{ background: 'none', border: '1px solid var(--border)',
                            borderRadius: 6, padding: '5px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>↶ Undo</button>
                        )}
                        {(() => {
                          const allExpanded = steps.length > 0 && expandedIds.size >= steps.length
                          return (
                            <button onClick={allExpanded ? collapseAll : expandAll}
                              title={allExpanded ? 'Collapse every step' : 'Expand every step'}
                              style={{ background: 'none', border: '1px solid var(--border)',
                                borderRadius: 6, padding: '5px 8px', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>
                              {allExpanded ? '⊟ Collapse all' : '⊞ Expand all'}
                            </button>
                          )
                        })()}
                      </>
                    )}
                  </div>
                </div>

                {/* Prerequisite: run another scenario (e.g. Login) first */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                    ▶ Run needs
                  </span>
                  <select value={active.prerequisite_id || ''} onChange={e => setPrerequisite(e.target.value)}
                    disabled={locked}
                    style={{ fontSize: 12, padding: '4px 8px', maxWidth: 240, opacity: locked ? 0.6 : 1 }}>
                    <option value="">— Nothing —</option>
                    {scenarios.filter(s => s.id !== active.id).map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {active.prerequisite_id
                      ? '↳ runs first when you ▶ Run this scenario alone (Run All ignores it — order handles setup)'
                      : 'setup to run before this scenario when run on its own'}
                  </span>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
                {findOpen && (
                  <div style={{ position: 'sticky', top: 0, zIndex: 5, display: 'flex', flexDirection: 'column', gap: 6,
                    background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8,
                    padding: '6px 10px', marginBottom: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.18)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button onClick={() => setShowReplace(v => !v)} title={showReplace ? 'Hide replace' : 'Replace…'}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12, width: 14 }}>
                        {showReplace ? '▾' : '▸'}
                      </button>
                      <span style={{ fontSize: 13 }}>🔍</span>
                      <input ref={findRef} value={find} onChange={e => setFind(e.target.value)}
                        placeholder="Find in steps — name, action, selector, value…"
                        onKeyDown={e => { if (e.key === 'Escape') { setFindOpen(false); setFind('') } }}
                        style={{ flex: 1, fontSize: 12 }} />
                      {find.trim() && (() => {
                        const q = find.trim().toLowerCase()
                        const n = steps.filter(s => stepHaystack(s).includes(q)).length
                        return <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          {n} match{n !== 1 ? 'es' : ''}</span>
                      })()}
                      <button onClick={() => { setFindOpen(false); setFind('') }} title="Close (Esc)"
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14 }}>✕</button>
                    </div>
                    {showReplace && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 22 }}>
                        <span style={{ fontSize: 13 }}>↻</span>
                        <input value={replace} onChange={e => setReplace(e.target.value)}
                          placeholder={locked ? 'Scenario is locked' : 'Replace with… (case-insensitive, this scenario)'}
                          disabled={locked}
                          onKeyDown={e => { if (e.key === 'Enter') replaceAll(); if (e.key === 'Escape') { setFindOpen(false); setFind('') } }}
                          style={{ flex: 1, fontSize: 12 }} />
                        <button className="btn btn-sm" onClick={replaceAll} disabled={locked || !find}
                          title="Replace all matches in this scenario's steps">Replace All</button>
                      </div>
                    )}
                  </div>
                )}
                {/* When locked, the cards become non-interactive (read-only) while the
                    scroll container above stays scrollable. */}
                <div style={{ pointerEvents: locked ? 'none' : 'auto', opacity: locked ? 0.9 : 1 }}>
                {steps.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: 36, marginBottom: 10 }}>←</div>
                    <p>{locked ? 'This scenario is locked and has no steps.' : 'Click any action from the Step Library to add it here.'}</p>
                  </div>
                ) : (
                  (() => {
                    // Map each step to the collection of its nearest enclosing *repeat* group, so
                    // the token picker can surface that collection's fields first (a {{Collection.field}}
                    // only resolves to a set's row while repeating over that collection).
                    const enclosingCol = {}
                    {
                      const stack = []
                      const top = () => stack.slice().reverse().find(Boolean) || null
                      for (const s of steps) {
                        if (isBlockStart(s.action)) {
                          enclosingCol[s.id] = top()
                          const sp = stepParams(s)
                          // Only a repeating GROUP contributes a collection; an if-block pushes null
                          // so nesting stays balanced without surfacing a collection.
                          stack.push(isGroupStart(s.action) && sp.repeat ? (sp.collectionId || null) : null)
                        } else if (isBlockEnd(s.action)) {
                          stack.pop(); enclosingCol[s.id] = top()
                        } else {
                          enclosingCol[s.id] = top()
                        }
                      }
                    }
                    // Find-bar matches: highlight hits, dim the rest. Empty query = no dimming.
                    const q = findOpen ? find.trim().toLowerCase() : ''
                    const matched = (s) => q && stepHaystack(s).includes(q)

                    let depth = 0
                    let hideDepth = null      // depth to return to before un-hiding (nest-aware)
                    const out = []
                    steps.forEach((step, i) => {
                      const start = isBlockStart(step.action), end = isBlockEnd(step.action)
                      let indent = depth
                      if (start) depth++
                      else if (end) { depth = Math.max(0, depth - 1); indent = depth }
                      // Else divider is depth-neutral but renders dedented, aligned with its If header.
                      else if (step.action === 'elseStart') indent = Math.max(0, depth - 1)

                      // Inside a collapsed group: hide everything (incl. nested) until its end
                      // marker brings depth back to where the collapse began.
                      if (hideDepth !== null) {
                        if (end && depth === hideDepth) hideDepth = null
                        return
                      }
                      if (start && collapsedGroups.has(step.id)) hideDepth = depth - 1   // render the start card, hide its body

                      const hit = matched(step)
                      out.push(
                        <div key={step.id} style={{ borderRadius: 8, transition: 'opacity .12s',
                          boxShadow: hit ? '0 0 0 2px var(--warning)' : undefined,
                          opacity: q && !hit ? 0.35 : 1 }}>
                        <CanvasStep step={step} index={i} total={steps.length} indent={indent}
                          onChange={updateStep} onDelete={deleteStep} onMove={moveStep} onRemoveGroupEnd={removeGroupEnd}
                          onAddElse={addElse} onRemoveIfBlock={removeIfBlock} hasElse={step.action === 'ifStart' && blockHasElse(steps, i)}
                          profile={profile} priorSteps={steps.slice(0, i)} setupSteps={prereqSteps} collections={collections} reloadCollections={refreshCollections}
                          groupCollectionId={enclosingCol[step.id]}
                          groupCollapsed={collapsedGroups.has(step.id)} onToggleGroup={() => toggleGroupCollapse(step.id)}
                          onUngroup={() => ungroupGroup(step.id)}
                          expanded={expandedIds.has(step.id)} onToggleExpand={() => toggleExpand(step.id)}
                          selected={selectedIds.has(step.id)} onToggleSelect={(shift) => toggleSelect(step.id, shift)}
                          dragId={dragId} overId={overId} active={activeId === step.id}
                          dragGroupActive={!!dragId && selectedIds.has(dragId) && selectedIds.size > 1}
                          onDragStartStep={(id) => { setDragId(id); setActiveId(id) }}
                          onDragOverStep={(id) => setOverId(id)}
                          onDropStep={(id) => onDropBefore(id)}
                          onDragEndStep={() => { setDragId(null); setOverId(null) }}
                          onActivate={(id) => setActiveId(id)}
                          onContextMenuStep={openStepMenu} />
                        </div>
                      )
                    })
                    // Trailing drop zone — drop here to move a step/group to the very end.
                    out.push(
                      <div key="__dropEnd__"
                        onDragOver={dragId ? (e => { e.preventDefault(); setOverId('__end__') }) : undefined}
                        onDrop={dragId ? (() => onDropBefore(null)) : undefined}
                        style={{ height: 24, borderRadius: 6, margin: '2px 0 8px',
                          border: overId === '__end__' ? '2px dashed var(--accent)' : '2px dashed transparent',
                          background: overId === '__end__' ? 'var(--accent-dim)' : 'transparent' }} />
                    )
                    return out
                  })()
                )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {dataModal && active && (
        <CaptureDataModal
          steps={steps}
          collections={collections}
          defaultName={active.name}
          onClose={() => setDataModal(false)}
          onSaved={onDataSaved}
        />
      )}
    </div>
  )
}
