import { Icon } from './SketchDefs'

const NAV = [
  { id: 'projects',   label: 'Projects',   icon: 'dashboard' },
  { id: 'scenarios',  label: 'Scenarios',  icon: 'builder'   },
  { id: 'testdata',   label: 'Test Data',  icon: 'data'      },
  { id: 'history',    label: 'History',    icon: 'history'   },
  { id: 'health',     label: 'Health',     icon: 'health'    },
  { id: 'settings',   label: 'Settings',   icon: 'settings'  },
  { id: 'help',       label: 'Help',       icon: 'help'      },
]

export default function Sidebar({ current, navigate, appName = 'PDR-AUTOMATION' }) {
  return (
    <aside style={{
      width: 224,
      minWidth: 224,
      background: 'var(--surface)',
      borderRight: '2px solid var(--line)',
      display: 'flex',
      flexDirection: 'column',
      userSelect: 'none'
    }}>
      {/* Wordmark */}
      <div style={{
        padding: '20px 18px 16px',
        borderBottom: '1.5px dashed var(--line-soft)'
      }}>
        <div style={{ fontFamily: 'var(--font-marker)', fontSize: 30, fontWeight: 700, lineHeight: 0.95, color: 'var(--ink)' }}>
          {appName.split('-')[0] || appName}<span style={{ color: 'var(--accent)' }}>{appName.includes('-') ? '-' + appName.split('-').slice(1).join('-') : ''}</span>
        </div>
        <div style={{ fontFamily: 'var(--font-hand)', fontSize: 12, color: 'var(--ink-soft)', letterSpacing: '1px', textTransform: 'uppercase', marginTop: 2 }}>
          Automation Tool
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 10px' }}>
        {NAV.map(item => {
          // The project drill-down screens (dashboard/profile) live under "Projects" in the nav.
          const active = current === item.id || (item.id === 'projects' && (current === 'dashboard' || current === 'profile'))
          return (
            <button
              key={item.id}
              onClick={e => navigate(item.id, e.ctrlKey || e.metaKey)}
              onAuxClick={e => { if (e.button === 1) navigate(item.id, true) }}
              title="Ctrl+click to open in a new tab"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                width: '100%',
                padding: '9px 11px',
                marginBottom: 4,
                textAlign: 'left',
                background: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-ink)' : 'var(--ink-soft)',
                borderRadius: 9,
                fontFamily: 'var(--font-hand)',
                fontSize: 16,
                border: active ? '2px solid color-mix(in srgb, var(--accent) 40%, transparent)' : '2px solid transparent',
                boxShadow: 'none',
                transition: 'background .12s, color .12s'
              }}
              onMouseEnter={e => { if (!active) { e.currentTarget.style.background = 'var(--surface-2)'; e.currentTarget.style.color = 'var(--ink)' } }}
              onMouseLeave={e => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--ink-soft)' } }}
            >
              <Icon name={item.icon} size={19} fill={item.icon === 'dashboard'} />
              {item.label}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div style={{
        padding: '12px 18px',
        borderTop: '1.5px dashed var(--line-soft)'
      }}>
        <div style={{ fontFamily: 'var(--font-hand)', fontSize: 13, color: 'var(--ink-soft)' }}>
          Pacific Data Resources
        </div>
      </div>
    </aside>
  )
}
