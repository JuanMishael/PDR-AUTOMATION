// Self-check: which page opens where, and when a tab is reused, replaced, or left alone.
//   node scripts/test-tabs.mjs
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const ROOT = resolve(import.meta.dirname, '..')
const out = resolve(ROOT, 'node_modules/.pdr-test/tabs.mjs')
await build({ entryPoints: [resolve(ROOT, 'src/renderer/src/lib/tabs.js')], outfile: out, format: 'esm', bundle: true, external: ['react'], logLevel: 'warning' })
const { initialTabs, openTab, closeTab, patchTab, stepTab, tabTitle } = await import(pathToFileURL(out).href)

const screens = s => s.tabs.map(t => t.screen).join(' ')
const front = s => s.tabs.find(t => t.id === s.activeId)
const P = { profileId: 'p1', profileName: 'Staging' }
const D = { projectId: 'x', projectName: 'Portal' }
const RUN = { profileId: 'p1', scenarioId: 's1', scenarioName: 'Login' }
const sidebar = { mode: 'sidebar' }

// A project opens beside the list, and the Builder beside its project.
let s = initialTabs()
assert.equal(screens(s), 'projects')
s = openTab(s, 'dashboard', D, { from: 1 })
assert.equal(screens(s), 'projects dashboard', 'a project opens in its own tab')
const project = s.activeId
s = openTab(s, 'scenarios', P, { from: project })
assert.equal(screens(s), 'projects dashboard scenarios')
const builder = front(s).id

// Several projects at once, but never the same one twice.
const twoProjects = openTab({ ...s, activeId: 1 }, 'dashboard', { projectId: 'z', projectName: 'Billing' }, { from: 1 })
assert.equal(screens(twoProjects), 'projects dashboard dashboard scenarios', 'a second project gets a tab next to the list')
const reopened = openTab({ ...twoProjects, activeId: 1 }, 'dashboard', D, { from: 1 })
assert.equal(screens(reopened), screens(twoProjects), 'an open project is not opened twice')
assert.equal(reopened.activeId, project)

// One Builder per profile.
const again = openTab({ ...s, activeId: project }, 'scenarios', P, { from: project })
assert.equal(screens(again), 'projects dashboard scenarios', 'a second Builder on one profile must not open')
assert.equal(again.activeId, builder)
assert.equal(screens(openTab(s, 'scenarios', { profileId: 'p2' }, { from: project })), 'projects dashboard scenarios scenarios', 'another profile gets its own')

// Run opens beside the Builder and leaves it alone.
s = openTab(s, 'run', RUN, { from: builder })
assert.equal(screens(s), 'projects dashboard scenarios run')
const run = front(s).id

// Pressing Run again: a live run is only shown, a finished one restarts in place.
s = patchTab(s, run, { status: 'running' })
const shown = openTab({ ...s, activeId: builder }, 'run', RUN, { from: builder })
assert.equal(screens(shown), 'projects dashboard scenarios run')
assert.equal(shown.activeId, run)
assert.equal(shown.tabs.find(t => t.id === run).nav, 0, 'a live run must not relaunch')
const stoppedOne = patchTab(s, run, { status: 'failed' })
const restarted = openTab({ ...stoppedOne, activeId: builder }, 'run', { ...RUN, dataSetId: 'd2' }, { from: builder })
assert.equal(restarted.tabs.find(t => t.id === run).nav, 1, 'a finished run restarts')
assert.equal(restarted.tabs.find(t => t.id === run).status, undefined, 'the old result does not carry over')
assert.equal(restarted.tabs.find(t => t.id === run).ctx.dataSetId, 'd2', 'a restart uses the new data set')
assert.equal(screens(openTab(s, 'run', { profileId: 'p1' }, { from: builder })), 'projects dashboard scenarios run run', 'Run All is a different run from Run scenario')

// A live run is never navigated away from.
const leaving = openTab(s, 'profile', { projectId: 'y' }, { from: run })
assert.equal(screens(leaving), 'projects dashboard scenarios run profile', 'leaving a live run must keep it')
assert.equal(leaving.tabs.find(t => t.id === run).status, 'running')

// A finished run becomes its results; Back to a page already open closes the results.
s = patchTab(s, run, { status: 'passed' })
s = openTab(s, 'results', { runId: 'h1' }, { from: run })
assert.equal(screens(s), 'projects dashboard scenarios results')
assert.equal(front(s).id, run, 'results take over the run tab')
assert.equal(front(s).status, undefined, 'the run status goes with the run')
s = openTab(s, 'scenarios', P, { from: run })
assert.equal(screens(s), 'projects dashboard scenarios', 'Back to an open Builder closes the spent results tab')
assert.equal(s.activeId, builder)

// Results from History open beside it, and only once.
let h = openTab(initialTabs(), 'history', {}, sidebar)
const fromHistory = openTab(h, 'results', { runId: 'h9' }, { from: h.activeId })
assert.equal(screens(fromHistory), 'projects history results')
const backToIt = openTab({ ...fromHistory, activeId: h.activeId }, 'results', { runId: 'h9' }, { from: h.activeId })
assert.equal(screens(backToIt), 'projects history results')

// Builder's Back focuses the project tab, or reopens it if it was closed, and keeps the Builder.
let b = openTab(initialTabs(), 'dashboard', D, { from: 1 })
b = openTab(b, 'scenarios', P, { from: b.activeId })
const backed = openTab(b, 'dashboard', D, { from: b.activeId })
assert.equal(screens(backed), 'projects dashboard scenarios')
assert.equal(backed.activeId, b.tabs[1].id)
const projectClosed = closeTab(b, b.tabs[1].id)
assert.equal(screens(openTab(projectClosed, 'dashboard', D, { from: projectClosed.activeId })), 'projects scenarios dashboard')

// The profile form is part of its project: Back returns in place, or to the project if it is open again.
let e = openTab(initialTabs(), 'dashboard', D, { from: 1 })
e = openTab(e, 'profile', { ...D, profileId: 'p1' }, { from: e.activeId })
assert.equal(screens(e), 'projects profile', 'editing a profile stays in the project tab')
assert.equal(screens(openTab(e, 'dashboard', D, { from: e.activeId })), 'projects dashboard', 'Back from the form returns in place')
const reopenedMeanwhile = openTab({ ...e, activeId: 1 }, 'dashboard', D, { from: 1 })
const formId = e.activeId
assert.equal(screens(openTab(reopenedMeanwhile, 'dashboard', D, { from: formId })), 'projects dashboard', 'Back to an open project closes the form tab')

// Sidebar: focus if open, else a new tab. Ctrl+click always opens another.
let w = initialTabs()
w = openTab(w, 'help', {}, sidebar)
const helpId = w.activeId
assert.equal(screens(w), 'projects help')
w = openTab(w, 'testdata', {}, sidebar)
w = openTab(w, 'help', {}, sidebar)
assert.equal(w.activeId, helpId, 'the sidebar goes back to an open page')
assert.equal(screens(w), 'projects help testdata')
w = openTab(w, 'help', {}, { mode: 'new' })
assert.equal(screens(w), 'projects help help testdata', 'a new tab lands beside the current one')

// Links out of Help leave Help open; a context-free link keeps the Builder it came from.
const go = openTab(w, 'testdata', {}, { from: helpId })
assert.equal(screens(go), screens(w), 'Help links reuse the open page')
assert.equal(front(go).screen, 'testdata')
const apiLink = openTab(b, 'testdata', {}, { from: b.activeId })
assert.equal(screens(apiLink), 'projects dashboard scenarios testdata', '"Open Test Data" must not replace the Builder')
const walkthrough = openTab(initialTabs(), 'help', { topic: 'first-test' }, { from: 1 })
assert.equal(screens(walkthrough), 'projects help', 'a deep link into Help opens beside the page')

// "Projects" goes to the list and leaves the open project alone, reopening the list if it was closed.
const inside = openTab(initialTabs(), 'dashboard', D, { from: 1 })
const toList = openTab(inside, 'projects', {}, sidebar)
assert.equal(screens(toList), 'projects dashboard')
assert.equal(toList.activeId, 1)
const listClosed = closeTab(inside, 1)
assert.equal(screens(openTab(listClosed, 'projects', {}, sidebar)), 'dashboard projects')

// The Builder's profile picker: its pick replaces it, or closes it if that profile is already open.
let pk = openTab(initialTabs(), 'scenarios', {}, sidebar)
const picker = pk.activeId
const picked = openTab(pk, 'scenarios', P, { from: picker })
assert.equal(screens(picked), 'projects scenarios')
assert.equal(picked.activeId, picker, 'the picker becomes the Builder')
const twoPickers = openTab(picked, 'scenarios', {}, { mode: 'new' })
const dup = openTab(twoPickers, 'scenarios', P, { from: twoPickers.activeId })
assert.equal(screens(dup), 'projects scenarios', 'a picker that lands on an open profile closes itself')
assert.equal(dup.activeId, picker)

// Closing.
let c = openTab(openTab(initialTabs(), 'help', {}, sidebar), 'history', {}, sidebar)
assert.equal(screens(closeTab(c, c.tabs[0].id)), 'help history')
const closedFront = closeTab(c, c.activeId)
assert.equal(front(closedFront).screen, 'help', 'closing the last tab in the row falls back to its neighbour')
const middle = closeTab({ ...c, activeId: c.tabs[1].id }, c.tabs[1].id)
assert.equal(front(middle).screen, 'history', 'closing a middle tab moves to the one that took its place')
assert.equal(closeTab(c, c.activeId === 99 ? 1 : 99), c, 'an unknown tab is a no-op')
const only = initialTabs()
assert.equal(closeTab(only, 1), only, 'the last Projects tab stays')
const lastHelp = closeTab(openTab(only, 'help', {}, { from: 1, mode: 'new' }), 1)
const reset = closeTab(lastHelp, lastHelp.activeId)
assert.equal(screens(reset), 'projects', 'closing the only other page returns to Projects')

// Updates and titles.
assert.equal(patchTab(only, 1, {}), only)
assert.equal(patchTab(only, 42, { status: 'x' }), only)
const patched = patchTab(only, 1, { title: 'A' })
assert.equal(patchTab(patched, 1, { title: 'A' }), patched, 'an unchanged update must not re-render')
assert.equal(tabTitle({ screen: 'scenarios', ctx: P }), 'Staging')
assert.equal(tabTitle({ screen: 'scenarios', ctx: P, title: 'Renamed' }), 'Renamed')
assert.equal(tabTitle({ screen: 'scenarios', ctx: {} }), 'Scenarios')
assert.equal(tabTitle({ screen: 'parallel', ctx: D }), 'Parallel run')

// Ctrl+Tab wraps.
assert.equal(stepTab(c, 1).activeId, c.tabs[0].id)
assert.equal(stepTab({ ...c, activeId: c.tabs[0].id }, -1).activeId, c.tabs[2].id)

console.log('PASS  tab rules')
