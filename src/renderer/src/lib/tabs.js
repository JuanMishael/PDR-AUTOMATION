import { createContext, useContext, useEffect, useRef } from 'react'

// The rules for the page tabs. State is { tabs: [{ id, nav, screen, ctx, title?, status? }], activeId, seq }.
// `nav` goes up each time a tab's page is replaced, which remounts it. Everything that changes the
// state is pure, so scripts/test-tabs.mjs can check the rules without a window.

const TITLES = {
  projects: 'Projects', dashboard: 'Project', profile: 'Profiles', scenarios: 'Scenarios', testdata: 'Test Data',
  run: 'Run', parallel: 'Parallel run', results: 'Results', history: 'History', settings: 'Settings', help: 'Help', health: 'Health'
}
const NAMED = { dashboard: c => c.projectName, scenarios: c => c.profileName, run: c => c.scenarioName }

export const tabTitle = t => t.title || NAMED[t.screen]?.(t.ctx) || TITLES[t.screen] || 'Page'
export const initialTabs = () => ({ tabs: [{ id: 1, nav: 0, screen: 'projects', ctx: {} }], activeId: 1, seq: 1 })

const RUNS = new Set(['run', 'parallel'])
// These open beside the page that launched them. A project does too, so the Projects list stays as a
// launcher and several projects can be open at once.
const OWN_TAB = new Set(['dashboard', 'scenarios', 'run', 'parallel', 'results', 'help'])
const isPicker = t => t.screen === 'scenarios' && !t.ctx.profileId

// Tabs with the same key are the same thing, so there is never a second one. Two Builders on one
// profile would overwrite each other's steps.
function tabKey(screen, ctx) {
  if (screen === 'scenarios') return ctx.profileId ? `scenarios:${ctx.profileId}` : null
  if (screen === 'dashboard') return `dashboard:${ctx.projectId}`
  if (screen === 'results') return `results:${ctx.runId}`
  if (screen === 'run') return `run:${ctx.profileId}:${ctx.scenarioId || 'all'}`
  if (screen === 'parallel') return `parallel:${[...(ctx.profileIds || [])].sort().join()}`
  return null
}

// mode: 'new' always opens another tab, 'sidebar' goes to the page's tab if it has one.
export function openTab(state, to, ctx = {}, { from, mode } = {}) {
  const { tabs } = state
  const source = tabs.find(t => t.id === from)
  const current = tabs.find(t => t.id === state.activeId)

  const add = () => {
    const id = state.seq + 1
    const at = tabs.indexOf(source ?? current) + 1
    return { ...state, seq: id, activeId: id, tabs: [...tabs.slice(0, at), { id, nav: 0, screen: to, ctx }, ...tabs.slice(at)] }
  }
  const replace = t => ({
    ...state, activeId: t.id,
    tabs: tabs.map(x => (x === t ? { id: t.id, nav: t.nav + 1, screen: to, ctx } : x))
  })

  if (mode === 'new') return add()

  // A link with nothing to carry names a whole page, so it behaves like the sidebar. So does any
  // link out of Help, which must stay open next to the page it is explaining.
  if (mode === 'sidebar' || source?.screen === 'help' || !Object.keys(ctx).length) {
    const open = tabs.find(t => t.screen === to)
    return open ? { ...state, activeId: open.id } : add()
  }

  const key = tabKey(to, ctx)
  const existing = key && tabs.find(t => tabKey(t.screen, t.ctx) === key)
  // A page that has served its purpose gives way, instead of piling up as tabs nobody wants.
  const spent = source && source.status !== 'running' && (source.screen === 'results' || source.screen === 'run' || source.screen === 'profile' || isPicker(source))

  if (existing) {
    // Pressing Run again re-runs in that tab. A run still going is only shown, never launched twice.
    const restart = RUNS.has(to) && existing.status !== 'running'
    const kept = restart ? tabs.map(t => (t === existing ? { id: t.id, nav: t.nav + 1, screen: to, ctx } : t)) : tabs
    return {
      ...state, activeId: existing.id,
      tabs: spent && source !== existing ? kept.filter(t => t.id !== source.id) : kept
    }
  }
  if (RUNS.has(to)) return add()
  if (spent) return replace(source)
  if (OWN_TAB.has(to) || source?.status === 'running') return add()   // a live run is never navigated away from
  return replace(source ?? current)
}

export function closeTab(state, id) {
  const i = state.tabs.findIndex(t => t.id === id)
  if (i < 0) return state
  if (state.tabs.length === 1) {
    const [only] = state.tabs
    return only.screen === 'projects' ? state : { ...state, tabs: [{ id: only.id, nav: only.nav + 1, screen: 'projects', ctx: {} }] }
  }
  const tabs = state.tabs.filter(t => t.id !== id)
  return { ...state, tabs, activeId: state.activeId === id ? tabs[Math.min(i, tabs.length - 1)].id : state.activeId }
}

export function patchTab(state, id, patch) {
  const tab = state.tabs.find(t => t.id === id)
  if (!tab || Object.keys(patch).every(k => tab[k] === patch[k])) return state
  return { ...state, tabs: state.tabs.map(t => (t === tab ? { ...t, ...patch } : t)) }
}

export function stepTab(state, dir) {
  const n = state.tabs.length
  const i = state.tabs.findIndex(t => t.id === state.activeId)
  return { ...state, activeId: state.tabs[(i + dir + n) % n].id }
}

// What a screen knows about the tab it lives in: is it in front, set its title/status, close it.
export const TabContext = createContext({ active: true, update() {}, close() {} })
export const useTab = () => useContext(TabContext)

// Pages stay mounted behind their tabs and only fetch once, so anything another tab can change is
// fetched again here when the tab comes back to the front. Never runs on the first mount.
export function useTabFocus(fn) {
  const { active } = useTab()
  const latest = useRef(fn)
  latest.current = fn
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) latest.current()
    wasActive.current = active
  }, [active])
}
