import { useEffect, useRef, useState } from 'react'
import { useTab, useTabFocus } from '../lib/tabs'

export default function ActiveRun({ navigate, ctx }) {
  const { profileId, scenarioId, scenarioName } = ctx
  const tab = useTab()
  const runKey = useRef(null)                      // tells this tab's run apart from any other on the shared stream
  const liveRunId = useRef(null)                   // set while the run is going; what Stop needs
  const [logs, setLogs] = useState([])
  const [status, setStatus] = useState('running')
  const [summary, setSummary] = useState(null)
  const [runId, setRunId] = useState(null)
  const [runNonce, setRunNonce] = useState(0)      // bump to re-trigger the run effect
  const [dataSetId, setDataSetId] = useState(ctx.dataSetId || null) // per-run data set; null = auto (first positive)
  const [setOptions, setSetOptions] = useState([]) // { id, label } across all collections' sets
  const logRef = useRef(null)
  const launchedNonce = useRef(null)               // which runNonce we've actually spawned

  // One coherent data set per run: a set is a whole row (user-name + password belong together),
  // so the choice is per-run, not per-step. Default (null) = each collection's first positive set.
  function loadSetOptions() {
    window.api.getCollections().then(cols => {
      const opts = []
      for (const c of cols || []) {
        for (const s of c.sets || []) {
          opts.push({ id: s.id, label: `${c.name} · ${s.group_type} · ${s.name}` })
        }
      }
      setSetOptions(opts)
    }).catch(() => {})
  }
  useEffect(loadSetOptions, [])
  useTabFocus(loadSetOptions)

  useEffect(() => { tab.update({ status }) }, [status])  // eslint-disable-line react-hooks/exhaustive-deps

  // Closing the tab is the only way to unmount a live run, and it means stop.
  useEffect(() => () => { if (liveRunId.current) window.api.stopRun(liveRunId.current) }, [])

  // Runs start immediately with the chosen data set (dataSetId; null = each collection's first
  // positive set). {{tokens}} resolve at generate-time; a repeating group still resolves its own
  // set per iteration, independent of this per-run pick.
  useEffect(() => {
    if (!profileId) return

    // Always (re)bind the log listeners — the effect's cleanup removes them, and React
    // StrictMode (dev) mounts→unmounts→remounts, so we need them re-attached on the remount.
    const mine = (data) => data.runKey === runKey.current
    const unsubscribe = [
      window.api.onRunStarted((data) => {
        if (!mine(data)) return
        liveRunId.current = data.runId
        if (!scenarioName) tab.update({ title: data.profileName })
      }),
      window.api.onRunLog((data) => {
        if (mine(data)) setLogs(prev => [...prev, data])
      }),
      window.api.onRunComplete((data) => {
        if (!mine(data)) return
        liveRunId.current = null
        setStatus(data.status)
        setSummary(data)
        setRunId(data.runId)
      })
    ]

    // Spawn the actual run ONCE per runNonce. Without this guard, StrictMode's double-invoke
    // would launch two concurrent Playwright processes (duplicated/interleaved logs, the assert
    // "running twice"). A real re-run bumps runNonce, which passes this guard again.
    if (launchedNonce.current !== runNonce) {
      launchedNonce.current = runNonce
      runKey.current = crypto.randomUUID()
      setLogs([])
      setSummary(null)
      setStatus('running')
      const runPromise = scenarioId
        ? window.api.runScenario(profileId, scenarioId, dataSetId, runKey.current)
        : window.api.runProfile(profileId, dataSetId, runKey.current)
      runPromise.then(result => {
        if (result?.error) {
          setLogs(prev => [...prev, { type: 'error', text: result.error }])
          setStatus('failed')
        }
      })
    }

    return () => unsubscribe.forEach(off => off())
  }, [profileId, scenarioId, runNonce])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [logs])

  function stopRun() {
    if (liveRunId.current) window.api.stopRun(liveRunId.current)
    setStatus('stopped')
  }

  // Restart the same run without leaving the screen — the run effect re-fires on runNonce
  // and resets logs/summary/status at its top.
  function rerun() {
    setRunId(null)
    setRunNonce(n => n + 1)
  }
  const finished = status === 'passed' || status === 'failed' || status === 'stopped'

  // Pick a data set for the run. If the current run already finished, re-run immediately with it.
  function chooseSet(id) {
    setDataSetId(id)
    if (finished) { setRunId(null); setRunNonce(n => n + 1) }
  }

  const STATUS_CONFIG = {
    running: { color: 'var(--warning)',  bg: 'var(--warning-dim)',  label: 'Running' },
    passed:  { color: 'var(--success)',  bg: 'var(--success-dim)',  label: 'Passed' },
    failed:  { color: 'var(--error)',    bg: 'var(--error-dim)',    label: 'Failed' },
    stopped: { color: 'var(--text-muted)', bg: 'var(--surface2)', label: 'Stopped' }
  }
  const sc = STATUS_CONFIG[status] || STATUS_CONFIG.running

  return (
    <div className="fade-in" style={{ maxWidth: 860 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div className="page-header" style={{ marginBottom: 0, flex: 1 }}>
          <h1>Active Run</h1>
          <p>{scenarioName ? `Running scenario: ${scenarioName}` : 'Running all scenarios (one continuous session)…'}</p>
        </div>
        {setOptions.length > 0 && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}
            title="Run every {{Collection.field}} step against this data set. Auto = each collection's first positive set.">
            <span>Data set</span>
            <select value={dataSetId || ''} disabled={status === 'running'}
              onChange={e => chooseSet(e.target.value || null)}
              style={{ fontSize: 11, maxWidth: 220 }}>
              <option value="">Auto — first positive</option>
              {setOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
        )}
        <span style={{
          padding: '5px 14px', borderRadius: 999, fontSize: 11, fontWeight: 800,
          textTransform: 'uppercase', letterSpacing: '0.07em',
          background: sc.bg, color: sc.color,
          display: 'flex', alignItems: 'center', gap: 6
        }}>
          {status === 'running' && <span className="pulse">●</span>}
          {sc.label}
        </span>
        {status === 'running' && (
          <button className="btn-danger" onClick={stopRun}>■ Stop</button>
        )}
        {finished && (
          <>
            <button className="btn-ghost" onClick={() => navigate('scenarios', { profileId })}>← Back</button>
            <button className="btn-primary" onClick={rerun}>
              ↻ Re-run{scenarioName ? '' : ' All'}
            </button>
            {(status === 'passed' || status === 'failed') && runId && (
              <button className="btn-ghost" onClick={() => navigate('results', { runId })}>
                View Results →
              </button>
            )}
          </>
        )}
      </div>

      {/* Summary bar */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 20 }}>
          {[
            { label: 'Passed', value: summary.passed, color: 'var(--success)' },
            { label: 'Failed', value: summary.failed, color: 'var(--error)' },
            { label: 'Duration', value: `${((summary.durationMs || 0) / 1000).toFixed(1)}s`, color: 'var(--text)' }
          ].map(s => (
            <div key={s.label} className="card" style={{ padding: '14px 18px', textAlign: 'center' }}>
              <div style={{ fontSize: 26, fontWeight: 800, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Log window */}
      <div ref={logRef} style={{
        background: '#080812',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: '16px 18px',
        height: 440,
        overflow: 'auto',
        fontFamily: 'var(--font-mono)',
        fontSize: 12.5,
        lineHeight: 1.7
      }}>
        {logs.length === 0 && (
          <span style={{ color: 'var(--text-muted)' }}>Initializing Playwright…</span>
        )}
        {logs.map((log, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 10, paddingTop: 2, minWidth: 28, textAlign: 'right', flexShrink: 0 }}>
              {String(i + 1).padStart(3, '0')}
            </span>
            <span style={{ color: logColor(log) }}>
              {log.type === 'step' ? (
                <>
                  <span style={{ color: log.status === 'passed' ? 'var(--success)' : 'var(--error)', fontWeight: 700 }}>
                    {log.status === 'passed' ? '✓' : '✗'}
                  </span>
                  {' '}{log.label}
                  {log.error && <span style={{ color: 'var(--error)', opacity: 0.8 }}> — {log.error}</span>}
                </>
              ) : (
                log.text || JSON.stringify(log)
              )}
            </span>
          </div>
        ))}
        {status === 'running' && (
          <div style={{ marginTop: 4 }}>
            <span className="pulse" style={{ color: 'var(--warning)', fontSize: 16 }}>▮</span>
          </div>
        )}
      </div>

      <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
        {logs.length} log entries
      </div>
    </div>
  )
}

function logColor(log) {
  if (log.type === 'error')   return 'var(--error)'
  if (log.type === 'success') return 'var(--success)'
  if (log.type === 'info')    return 'var(--text-muted)'
  if (log.type === 'step')    return 'var(--text)'
  return 'var(--text-soft)'
}
