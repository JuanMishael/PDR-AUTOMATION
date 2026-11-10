import { useEffect, useRef, useState } from 'react'
import { confirmDialog } from '../lib/confirm'
import { useTabFocus } from '../lib/tabs'

const EMPTY = { name: '', type: 'web', base_url: '', browser: 'chromium', headless: false, mobile: false, timeout: 30000, app_activity: '' }

// Export a profile (+ its scenarios/steps + referenced test data) to a shareable file.
function ShareProfileButton({ profileId }) {
  const [msg, setMsg] = useState(null)
  async function share() {
    const res = await window.api.exportProfile(profileId)
    setMsg(res?.ok ? '✓ Saved' : `✗ ${res?.error || 'Failed'}`)
    setTimeout(() => setMsg(null), 2500)
  }
  return (
    <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={share}
      title="Share — export this profile (+ its test data) to a file other QA can import">
      {msg || '⬆ Share'}
    </button>
  )
}

export default function ProfileConfig({ navigate, ctx = {} }) {
  const projectId = ctx.projectId
  const projectName = ctx.projectName
  const backToProject = () => navigate('dashboard', { projectId, projectName })
  const [profiles, setProfiles] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  // Opened from a profile card's Edit button — jump straight into that profile's form instead of
  // making the tester find it in the Saved Profiles list. Once only: load() also runs after every
  // save/delete, which would otherwise drag them back into edit mode.
  const preselect = useRef(ctx.profileId || null)

  useEffect(() => { load() }, [])
  useTabFocus(load)   // only the Saved Profiles list; a half-filled form is left alone

  async function load() {
    try {
      const ps = await window.api.getProfiles(projectId)
      setProfiles(ps)
      if (preselect.current) {
        const p = ps.find(x => x.id === preselect.current)
        preselect.current = null
        if (p) edit(p)
      }
    } catch (e) {
      alert('Could not load profiles: ' + (e?.message || 'unknown error'))
    }
  }

  function edit(p) {
    setEditing(p.id)
    setForm({ name: p.name, type: p.type, base_url: p.base_url, browser: p.browser, headless: !!p.headless, mobile: !!p.mobile, timeout: p.timeout, app_activity: p.app_activity || '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function reset() {
    setEditing(null)
    setForm(EMPTY)
  }

  async function save() {
    if (!form.name || !form.base_url) return
    setSaving(true)
    try {
      // New profiles are stamped with the open project; edits preserve their project (COALESCE in db).
      await window.api.saveProfile(editing ? { ...form, id: editing } : { ...form, project_id: projectId })
      reset()
      await load()
    } catch (e) {
      alert('Could not save profile: ' + (e?.message || 'unknown error'))
    } finally {
      setSaving(false)   // always clears, even on failure
    }
  }

  async function del(id) {
    if (!(await confirmDialog('Delete this profile and all its scenarios?', { confirmText: 'Delete' }))) return
    try {
      await window.api.deleteProfile(id)
      if (editing === id) reset()
      await load()
    } catch (e) {
      alert('Could not delete profile: ' + (e?.message || 'unknown error'))
    }
  }

  function field(key, value) {
    setForm(f => ({ ...f, [key]: value }))
  }

  const isValid = form.name.trim() && form.base_url.trim()

  return (
    <div className="fade-in">
      <div className="page-header">
        {projectId && (
          <button className="btn-ghost btn-sm" onClick={backToProject} style={{ marginBottom: 8 }}>
            ← {projectName || 'Project'}
          </button>
        )}
        <h1>{editing ? 'Edit Profile' : 'New Profile'}</h1>
        <p>Configure a test target — browser, URL, and timeout settings{projectName ? ` · in ${projectName}` : ''}.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, maxWidth: 900 }}>
        {/* Form */}
        <div className="card">
          <div style={{ display: 'grid', gap: 14 }}>
            <div>
              <label>Profile Type</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {[['web', '🌐 Web App', 'Browser automation — scenarios & steps'],
                  ['android', '📱 Android · beta', 'Native Android app automation via Appium (beta) — needs a connected phone + running Appium server'],
                  ['api', '🔌 API · beta', 'Postman/SoapUI-style request collection (beta — still in progress)']].map(([val, lbl, hint]) => (
                  <button key={val} type="button" title={hint}
                    className={form.type === val ? 'btn-primary' : 'btn-ghost'}
                    style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                    onClick={() => field('type', val)}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label>Profile Name *</label>
              <input value={form.name} onChange={e => field('name', e.target.value)}
                placeholder={form.type === 'api' ? 'e.g. Billing API — Staging' : 'e.g. PPGIS Staging'} />
            </div>
            <div>
              <label>{form.type === 'android' ? 'App Package *' : 'Base URL *'}</label>
              <input value={form.base_url} onChange={e => field('base_url', e.target.value)}
                placeholder={form.type === 'android' ? 'com.android.settings'
                  : form.type === 'api' ? 'https://api.example.com' : 'https://staging.example.com'} />
            </div>
            {form.type === 'android' && (
              <div>
                <label>Launch Activity (optional)</label>
                <input value={form.app_activity} onChange={e => field('app_activity', e.target.value)}
                  placeholder=".Settings — blank = let Appium pick the main activity" />
              </div>
            )}
            {form.type === 'web' && (
              <div>
                <label>Browser</label>
                <select value={form.browser} onChange={e => field('browser', e.target.value)}>
                  <option value="chromium">Chromium</option>
                  <option value="firefox">Firefox</option>
                  <option value="webkit">WebKit</option>
                </select>
              </div>
            )}
            <div>
              <label>{form.type === 'api' ? 'Request Timeout (ms)' : 'Step Timeout (ms)'}</label>
              <input type="number" value={form.timeout} min={1000} step={1000}
                onChange={e => field('timeout', Number(e.target.value))} />
            </div>
            {form.type === 'web' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row',
                textTransform: 'none', letterSpacing: 'normal', fontWeight: 500, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.headless} style={{ width: 'auto' }}
                  onChange={e => field('headless', e.target.checked)} />
                Run headless (no visible browser window)
              </label>
            )}
            {form.type === 'web' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row',
                textTransform: 'none', letterSpacing: 'normal', fontWeight: 500, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.mobile} style={{ width: 'auto' }}
                  onChange={e => field('mobile', e.target.checked)} />
                Mobile view (phone viewport + touch — for apps that only work on mobile)
              </label>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button className="btn-primary" onClick={save} disabled={saving || !isValid}>
                {saving ? 'Saving…' : editing ? '✓ Update Profile' : '+ Create Profile'}
              </button>
              {editing && <button className="btn-ghost" onClick={reset}>Cancel</button>}
            </div>
          </div>
        </div>

        {/* Profile list */}
        <div>
          <h2 style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>
            Saved Profiles ({profiles.length})
          </h2>
          {profiles.length === 0 ? (
            <div className="card empty-state" style={{ padding: 32 }}>
              <div className="empty-icon" style={{ fontSize: 28 }}>⊡</div>
              <p style={{ margin: 0 }}>No profiles yet.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {profiles.map(p => (
                <div key={p.id} className="card" style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <div style={{
                      width: 30, height: 30, borderRadius: 6, background: 'var(--accent-dim)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 11, fontWeight: 800, color: 'var(--accent)', flexShrink: 0
                    }}>{p.name.slice(0, 2).toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {p.name}
                        {p.type === 'api' && <span className="badge badge-warn" style={{ fontSize: 9 }}>API · beta</span>}
                        {p.type === 'android' && <span className="badge badge-warn" style={{ fontSize: 9 }}>Android · beta</span>}
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.type === 'api' ? 'API' : p.type === 'android' ? '📱 Android' : p.browser} · {p.base_url}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => edit(p)}>Edit</button>
                    <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() => navigate('scenarios', { profileId: p.id, profileName: p.name })}>
                      {p.type === 'api' ? 'Requests' : 'Scenarios'}
                    </button>
                    <ShareProfileButton profileId={p.id} />
                    <button className="btn-danger" style={{ padding: '4px 10px', fontSize: 11, marginLeft: 'auto' }} onClick={() => del(p.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
