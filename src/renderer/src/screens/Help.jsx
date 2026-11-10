import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/SketchDefs'
import { GROUPS, TOPICS, HelpNav } from '../components/helpTopics'
import { useTab } from '../lib/tabs'

// In-app manual: one topic at a time, grouped by what the tester is trying to do. Content lives in
// components/helpTopics.jsx. Every topic stays mounted (hidden) so search can read its rendered text,
// including the catalogs generated from actionDefs and tokens.

const STOP = new Set('how can the what why does did and for with when into from this that you your are not use using get want need'.split(' '))
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// "how do I upload a file" should find the upload page, so match on the words that carry meaning.
// Two-letter words go too: "do" would otherwise match inside "Windows". Searching only for one still works.
function termsOf(query) {
  const raw = query.trim().toLowerCase()
  const words = raw.split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))
  return words.length ? words : (raw ? [raw] : [])
}

function plainText(el) {
  const parts = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue)
  return parts.join(' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').trim()
}

// Every word must appear somewhere. A hit in the title outranks a tagged keyword, which outranks the body.
function searchTopics(terms, index) {
  const scored = []
  for (const topic of TOPICS) {
    if (topic.id === 'home') continue
    const body = index[topic.id] || ''
    const low = body.toLowerCase()
    const head = `${topic.label} ${topic.title}`.toLowerCase()
    const keys = (topic.keywords || '').toLowerCase()
    let score = 0
    for (const w of terms) {
      const hit = (head.includes(w) ? 10 : 0) + (keys.includes(w) ? 6 : 0) + (low.includes(w) ? 1 : 0)
      if (!hit) { score = 0; break }
      score += hit
    }
    if (!score) continue
    const at = terms.map(w => low.indexOf(w)).filter(i => i >= 0).sort((a, b) => a - b)[0]
    const snippet = at === undefined
      ? topic.lead
      : `${at > 50 ? '…' : ''}${body.slice(Math.max(0, at - 50), at + 110)}…`
    scored.push({ topic, score, snippet })
  }
  return scored.sort((a, b) => b.score - a.score)
}

function Snippet({ text, terms }) {
  const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'ig')
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

export default function Help({ navigate, ctx = {} }) {
  const tab = useTab()
  const rootRef = useRef(null)
  const refs = useRef({})
  const inputRef = useRef(null)
  const scrolledFor = useRef(null)   // the search whose first match we already scrolled to
  const [active, setActive] = useState(ctx.topic || 'home')
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState({})
  const [marks, setMarks] = useState([])   // words to highlight on the open page, after a search

  useEffect(() => {
    const idx = {}
    for (const t of TOPICS) {
      const prose = refs.current[t.id]?.querySelector('.help-prose')
      if (prose) idx[t.id] = `${t.lead} ${plainText(prose)}`
    }
    setIndex(idx)
  }, [])

  useEffect(() => {
    const topic = TOPICS.find(t => t.id === active)
    tab.update({ title: !topic || active === 'home' ? 'Help' : `Help: ${topic.label}` })
    rootRef.current.closest('.tab-page')?.scrollTo(0, 0)
    rootRef.current.querySelector('.help-nav-item[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])  // eslint-disable-line react-hooks/exhaustive-deps

  const terms = useMemo(() => termsOf(query), [query])
  const results = useMemo(() => (terms.length ? searchTopics(terms, index) : []), [terms, index])
  const searching = terms.length > 0

  // Highlight without touching React's DOM, and open any collapsed answer that holds a match.
  // The highlight is one per window, so only the tab in front holds it.
  useEffect(() => {
    if (typeof CSS === 'undefined' || !CSS.highlights) return
    const root = refs.current[active]
    if (!tab.active || !marks.length || !root || searching) return
    const ranges = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const text = node.nodeValue.toLowerCase()
      for (const w of marks) {
        for (let i = text.indexOf(w); i !== -1; i = text.indexOf(w, i + w.length)) {
          const range = new Range()
          range.setStart(node, i)
          range.setEnd(node, i + w.length)
          ranges.push(range)
        }
      }
    }
    if (!ranges.length) return
    for (const r of ranges) r.startContainer.parentElement.closest('details')?.setAttribute('open', '')
    CSS.highlights.set('help-search', new Highlight(...ranges))
    if (scrolledFor.current !== marks) {   // not again on coming back to this tab: that would lose the reader's place
      scrolledFor.current = marks
      ranges[0].startContainer.parentElement.scrollIntoView({ block: 'center' })
    }
    return () => CSS.highlights.delete('help-search')
  }, [active, marks, searching, tab.active])

  function open(id, words = []) {
    setActive(id)
    setMarks(words)
    setQuery('')
  }

  const nav = useMemo(() => ({ open: id => open(id), navigate }), [navigate])
  const position = TOPICS.findIndex(t => t.id === active)
  const prev = TOPICS[position - 1]
  const next = TOPICS[position + 1]

  return (
    <HelpNav.Provider value={nav}>
      <div ref={rootRef} className="fade-in help-layout">
        <nav className="help-nav" aria-label="Help topics">
          <div className="help-nav-top">
            <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') setQuery('')
                if (e.key === 'Enter' && results[0]) open(results[0].topic.id, terms)
              }}
              aria-label="Search help" placeholder="🔍 Search help…" style={{ marginBottom: 2 }} />
            <div className="help-actions">
              {!ctx.popout && (
                <button type="button" className="btn btn-sm" title="Open this page in another tab"
                  onClick={() => navigate('help', { topic: active }, { mode: 'new' })}>New tab</button>
              )}
              <button type="button" className="btn btn-sm" title="Open this page in its own window, to keep beside the app"
                onClick={() => window.api.popOutHelp(active)}>Pop out</button>
            </div>
          </div>
          {GROUPS.map(group => (
            <div key={group}>
              <div className="eyebrow help-nav-group">{group}</div>
              {TOPICS.filter(t => t.group === group).map(t => (
                <button key={t.id} type="button" className="help-nav-item"
                  onClick={e => ((e.ctrlKey || e.metaKey) && !ctx.popout ? navigate('help', { topic: t.id }, { mode: 'new' }) : open(t.id))}
                  aria-current={!searching && t.id === active ? 'page' : undefined}>
                  {t.label}{t.beta && <span className="help-beta">BETA</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="help-main">
          {searching && (
            <>
              <h1 className="help-title">Search</h1>
              <p className="help-lead" role="status">
                {results.length} {results.length === 1 ? 'page matches' : 'pages match'} “{query.trim()}”
              </p>
              {results.map(({ topic, snippet }) => (
                <button key={topic.id} type="button" className="sketch help-result" onClick={() => open(topic.id, terms)}>
                  <b>{topic.title}</b><small>{topic.group}</small>
                  <span><Snippet text={snippet} terms={terms} /></span>
                </button>
              ))}
              {results.length === 0 && (
                <div className="card empty-state" style={{ padding: 40 }}>
                  <div className="empty-icon"><Icon name="help" size={34} /></div>
                  <p>Try fewer or simpler words, like “upload” or “login”.</p>
                  <button type="button" className="btn-ghost" onClick={() => { setQuery(''); inputRef.current?.focus() }}>Clear search</button>
                </div>
              )}
            </>
          )}

          {TOPICS.map(t => (
            <section key={t.id} ref={el => { refs.current[t.id] = el }} hidden={searching || t.id !== active}>
              <div className="eyebrow">{t.group}</div>
              <h1 className="help-title">
                {t.title}
                {t.beta && <span className="badge badge-warn" style={{ fontSize: 10, marginLeft: 10, verticalAlign: 'middle' }}>BETA</span>}
              </h1>
              <p className="help-lead">{t.lead}</p>
              <div className="help-prose"><t.Body /></div>
            </section>
          ))}

          {!searching && (prev || next) && (
            <div className="help-pager">
              <div>{prev && <button type="button" onClick={() => open(prev.id)}><small>← Previous</small>{prev.label}</button>}</div>
              <div className="next">{next && <button type="button" onClick={() => open(next.id)}><small>Next →</small>{next.label}</button>}</div>
            </div>
          )}

          {!searching && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-faint)', fontSize: 12, marginTop: 18 }}>
              <Icon name="health" size={16} /> Still stuck? Run a Health Check, then reach out to your QA lead.
            </div>
          )}
        </div>
      </div>
    </HelpNav.Provider>
  )
}
