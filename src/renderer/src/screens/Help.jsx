import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/SketchDefs'
import { GROUPS, TOPICS, HelpNav } from '../components/helpTopics'

// In-app manual: one topic at a time, grouped by what the tester is trying to do. Content lives in
// components/helpTopics.jsx. Every topic stays mounted (hidden) so search can read its rendered text,
// including the catalogs generated from actionDefs and tokens.

// ponytail: module-level, so someone following a walkthrough lands back on their page after leaving
// to do the step. Resets on app restart, which is fine.
let lastTopic = 'home'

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
  const refs = useRef({})
  const inputRef = useRef(null)
  const [active, setActive] = useState(ctx.topic || lastTopic)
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
    lastTopic = active
    document.querySelector('main')?.scrollTo(0, 0)
    document.querySelector('.help-nav-item[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const terms = useMemo(() => termsOf(query), [query])
  const results = useMemo(() => (terms.length ? searchTopics(terms, index) : []), [terms, index])
  const searching = terms.length > 0

  // Highlight without touching React's DOM, and open any collapsed answer that holds a match.
  useEffect(() => {
    if (typeof CSS === 'undefined' || !CSS.highlights) return
    CSS.highlights.delete('help-search')
    const root = refs.current[active]
    if (!marks.length || !root || searching) return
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
    ranges[0].startContainer.parentElement.scrollIntoView({ block: 'center' })
    return () => CSS.highlights.delete('help-search')
  }, [active, marks, searching])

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
      <div className="fade-in help-layout">
        <nav className="help-nav" aria-label="Help topics">
          <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') setQuery('')
              if (e.key === 'Enter' && results[0]) open(results[0].topic.id, terms)
            }}
            aria-label="Search help" placeholder="🔍 Search help…" style={{ marginBottom: 2 }} />
          {GROUPS.map(group => (
            <div key={group}>
              <div className="eyebrow help-nav-group">{group}</div>
              {TOPICS.filter(t => t.group === group).map(t => (
                <button key={t.id} type="button" className="help-nav-item" onClick={() => open(t.id)}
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
