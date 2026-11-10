import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import SketchDefs, { Icon } from './components/SketchDefs'
import { ConfirmHost, confirmDialog } from './lib/confirm'
import { TabContext, closeTab, initialTabs, openTab, patchTab, stepTab, tabTitle } from './lib/tabs'
import Sidebar from './components/Sidebar'
import Projects from './screens/Projects'
import Dashboard from './screens/Dashboard'
import ProfileConfig from './screens/ProfileConfig'
import ScenarioBuilder from './screens/ScenarioBuilder'
import TestData from './screens/TestData'
import ActiveRun from './screens/ActiveRun'
import ParallelRun from './screens/ParallelRun'
import Results from './screens/Results'
import History from './screens/History'
import Settings from './screens/Settings'
import Help from './screens/Help'
import HealthCheck from './screens/HealthCheck'

const SCREENS = {
  projects: Projects,
  dashboard: Dashboard,
  profile: ProfileConfig,
  scenarios: ScenarioBuilder,
  testdata: TestData,
  run: ActiveRun,
  parallel: ParallelRun,
  results: Results,
  history: History,
  settings: Settings,
  help: Help,
  health: HealthCheck
}

const ICONS = {
  projects: 'dashboard', dashboard: 'dashboard', profile: 'profile', scenarios: 'builder', testdata: 'data',
  run: 'run', parallel: 'run', results: 'results', history: 'history', settings: 'settings', help: 'help', health: 'health'
}
const STATUS_LABEL = { running: 'Running', recording: 'Recording', passed: 'Passed', failed: 'Failed', stopped: 'Stopped' }

const launch = new URLSearchParams(location.search)

export default function App() {
  return launch.get('popout') === 'help' ? <HelpWindow topic={launch.get('topic')} /> : <Workspace />
}

// A popped-out window is just the Help page. Its "go there" buttons drive the app window.
const helpWindowTab = { active: true, close() {}, update: ({ title }) => { if (title) document.title = title } }

function HelpWindow({ topic }) {
  return (
    <div className="tab-page">
      <SketchDefs />
      <TabContext.Provider value={helpWindowTab}>
        <Help navigate={window.api.openInMainWindow} ctx={{ topic, popout: true }} />
      </TabContext.Provider>
    </div>
  )
}

function Workspace() {
  const [state, setState] = useState(initialTabs)
  const [appName, setAppName] = useState('PDR-AUTOMATION')
  const current = state.tabs.find(t => t.id === state.activeId)

  // Settings can rename the app, so pick the name up again whenever the user moves between tabs.
  useEffect(() => {
    window.api.getSettings().then(s => { if (s.app_name) setAppName(s.app_name) })
  }, [state.activeId])

  const open = useCallback((to, ctx, opts) => setState(s => openTab(s, to, ctx, opts)), [])
  const patch = useCallback((id, p) => setState(s => patchTab(s, id, p)), [])
  const drop = useCallback(id => setState(s => closeTab(s, id)), [])

  useEffect(() => window.api.onOpenPage(({ to, ctx }) => open(to, ctx, { mode: 'sidebar' })), [open])

  async function requestClose(tab) {
    if (tab.status === 'recording') {
      await confirmDialog('This tab is still recording. Press Stop in the recording browser first, then close the tab.',
        { title: 'Still recording', confirmText: 'OK', danger: false })
      return
    }
    if (tab.status === 'running' && !(await confirmDialog('This test is still running. Closing the tab stops it.',
      { title: 'Stop this run?', confirmText: 'Stop and close', cancelText: 'Keep running' }))) return
    drop(tab.id)
  }

  useEffect(() => {
    function onKey(e) {
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key === 'Tab') {
        e.preventDefault()
        setState(s => stepTab(s, e.shiftKey ? -1 : 1))
      }
      // Without this, Electron's default menu takes Ctrl+W as "close the window" and quits the app.
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault()
        requestClose(current)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current])  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="workspace" style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <SketchDefs />
      <Sidebar current={current.screen} appName={appName}
        navigate={(to, newTab) => open(to, {}, { mode: newTab ? 'new' : 'sidebar' })} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <TabBar tabs={state.tabs} activeId={state.activeId} onClose={requestClose}
          onSelect={id => setState(s => ({ ...s, activeId: id }))} />
        <main style={{ flex: 1, minHeight: 0, position: 'relative' }}>
          {/* ponytail: every open tab stays mounted, which is what keeps its place. No tab limit; add one if memory ever bites. */}
          {state.tabs.map(tab => (
            <TabPane key={tab.id} tab={tab} active={tab.id === state.activeId} open={open} patch={patch} drop={drop} />
          ))}
        </main>
      </div>
      <ConfirmHost />
    </div>
  )
}

const TabPane = memo(function TabPane({ tab, active, open, patch, drop }) {
  const navigate = useCallback((to, ctx, opts) => open(to, ctx, { ...opts, from: tab.id }), [open, tab.id])
  const update = useCallback(p => patch(tab.id, p), [patch, tab.id])
  const close = useCallback(() => drop(tab.id), [drop, tab.id])
  const value = useMemo(() => ({ active, update, close }), [active, update, close])
  const Screen = SCREENS[tab.screen] || Dashboard
  return (
    <div className="tab-page" role="tabpanel" data-active={active}>
      <TabContext.Provider value={value}>
        <Screen key={tab.nav} navigate={navigate} ctx={tab.ctx} />
      </TabContext.Provider>
    </div>
  )
})

function TabBar({ tabs, activeId, onSelect, onClose }) {
  const barRef = useRef(null)
  useEffect(() => {
    barRef.current.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, tabs.length])

  const canClose = tabs.length > 1 || tabs[0].screen !== 'projects'

  return (
    <div ref={barRef} className="tabbar" role="tablist" aria-label="Open pages">
      {tabs.map(tab => {
        const title = tabTitle(tab)
        const status = STATUS_LABEL[tab.status]
        return (
          <div key={tab.id} className="tab" data-active={tab.id === activeId} title={status ? `${title} (${status})` : title}
            onAuxClick={e => { if (e.button === 1 && canClose) onClose(tab) }}>
            <button type="button" role="tab" aria-selected={tab.id === activeId} className="tab-main" onClick={() => onSelect(tab.id)}>
              <Icon name={ICONS[tab.screen] || 'dashboard'} size={15} />
              <span className="tab-title">{title}</span>
              {status && <span className={`tab-dot${tab.status === 'running' || tab.status === 'recording' ? ' pulse' : ''}`} data-status={tab.status} role="img" aria-label={status} />}
            </button>
            {canClose && (
              <button type="button" className="tab-close" aria-label={`Close ${title}`} onClick={() => onClose(tab)}>
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
