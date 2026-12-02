import { Fragment, createContext, useContext, useState } from 'react'
import { ACTION_CATEGORIES, ACTIONS_BY_CATEGORY, actionsForPlatform } from './actionDefs'
import { TOKEN_GROUPS } from '../lib/tokens'

// What the in-app manual says. Help.jsx owns navigation and search; this file is only the pages.
//
// A topic is { id, group, label (sidebar), title, lead, Body, beta?, keywords? }. `keywords` are extra
// words search should find the page by, for what testers type but the page doesn't say.
// Link to another page with <T to="topic-id">, open a real screen with <Go to="screen">.
// Node: `node scripts/test-help.mjs` fails on a link to nowhere or a step with no `help` text.

export const HelpNav = createContext({ open() {}, navigate() {} })

function T({ to, children }) {
  const { open } = useContext(HelpNav)
  return <button type="button" className="help-link" onClick={() => open(to)}>{children}</button>
}

function Go({ to, children }) {
  const { navigate } = useContext(HelpNav)
  return <div><button type="button" className="btn btn-sm help-go" onClick={() => navigate(to)}>{children} →</button></div>
}

const Code = ({ children }) => <code>{children}</code>
const Ui = ({ children }) => <span className="help-ui">{children}</span>

const Path = ({ items }) => (
  <span className="help-path">
    {items.map((x, i) => <Fragment key={i}>{i > 0 && <i>›</i>}<Ui>{x}</Ui></Fragment>)}
  </span>
)

const Tip = ({ children }) => <div className="help-note help-note--tip"><b>Tip</b>{children}</div>
const Warn = ({ children }) => <div className="help-note help-note--warn"><b>Watch out</b>{children}</div>
const Steps = ({ children }) => <ol className="help-steps">{children}</ol>
const Step = ({ title, children }) => <li><strong>{title}</strong>{children && <div>{children}</div>}</li>
const Defs = ({ children }) => <dl className="help-defs">{children}</dl>
const Define = ({ term, children }) => <div><dt>{term}</dt><dd>{children}</dd></div>
const Faq = ({ q, children }) => <details className="help-faq"><summary>{q}</summary><div>{children}</div></details>

function Table({ head, rows }) {
  return (
    <table className="help-table">
      <thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  )
}

// A scenario drawn as step cards: [action, detail, indent?]
function Demo({ steps }) {
  return (
    <div className="help-demo">
      {steps.map(([action, detail, depth = 0], i) => (
        <div key={i} className="help-demo-step" style={{ marginLeft: depth * 22 }}>
          <span className="tag">{action}</span>{detail && <code>{detail}</code>}
        </div>
      ))}
    </div>
  )
}

function Pieces() {
  const items = [
    ['Project', 'A folder for one system', 'PPGIS'],
    ['Profile', 'One place to test it', 'PPGIS Staging'],
    ['Scenario', 'One user journey', 'Log in'],
    ['Step', 'One action or check', 'Click Submit']
  ]
  return (
    <div className="help-flow">
      {items.map(([name, what, eg], i) => (
        <Fragment key={name}>
          {i > 0 && <span className="help-flow-arrow" aria-hidden="true">→</span>}
          <div className="sketch help-flow-box">
            <h3>{name}</h3>
            <p>{what}</p>
            <code>{eg}</code>
          </div>
        </Fragment>
      ))}
    </div>
  )
}

// Step field labels carry hints meant for the form ("X — px from element left"). Just the name here.
const fieldName = label => label.replace(/^OR — /, 'or ').split(' — ')[0].split(' (')[0]

function StepCatalog() {
  const [filter, setFilter] = useState('')
  const q = filter.trim().toLowerCase()
  return (
    <>
      <input value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter steps"
        placeholder="Filter steps, e.g. checkbox, map, wait…" style={{ marginBottom: 14 }} />
      {ACTION_CATEGORIES.map(cat => {
        const actions = ACTIONS_BY_CATEGORY[cat] || []
        const shown = actions.filter(a => !q || `${a.label} ${a.help} ${cat}`.toLowerCase().includes(q))
        if (!actions.length) return null
        return (
          <div key={cat} className="card" hidden={!shown.length} style={{ marginBottom: 12, padding: '14px 18px' }}>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{cat}</div>
            {actions.map(a => (
              <div key={a.key} className="help-catalog-row" hidden={!shown.includes(a)}>
                <b>{a.label}</b>
                <div>
                  <p>{a.help}</p>
                  {a.params.length > 0 && <small>{a.params.map(p => fieldName(p.label)).join(' · ')}</small>}
                </div>
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
}

const TASKS = [
  ['recorder', 'Make a test without typing selectors', 'Use your site normally and let the app write the steps.'],
  ['groups', 'Test one form with many inputs', 'Repeat the same steps once per row of data.'],
  ['capture', 'Reuse a value the app generated', 'An order number, a reference, a computed total.'],
  ['if-else', 'Handle something that only sometimes appears', 'A cookie banner or a "what\'s new" popup.'],
  ['uploads', 'Upload a file', 'Without getting stuck in the Windows file dialog.'],
  ['maps', 'Test a map', 'Pin a coordinate, check a layer, prove it drew.'],
  ['results', 'Find out why a test failed', 'The error, the screenshot, the video, the network calls.'],
  ['troubleshooting', 'Fix a step that keeps failing', 'Common problems and what to do about them.'],
  ['sharing', 'Send my tests to another tester', 'One file with the steps and the test data.']
]

function Home() {
  const { open } = useContext(HelpNav)
  return (
    <>
      <div className="card help-hero">
        <div>
          <h2 className="card-title">New here?</h2>
          <p>Build and run a real test from start to finish. It takes about 10 minutes.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => open('first-test')}>Start the walkthrough →</button>
      </div>

      <div className="eyebrow" style={{ marginBottom: 10 }}>What are you trying to do?</div>
      <div className="help-tasks">
        {TASKS.map(([to, title, sub]) => (
          <button key={to} type="button" className="sketch help-task" onClick={() => open(to)}>
            <b>{title}</b><span>{sub}</span>
          </button>
        ))}
      </div>

      <div className="eyebrow" style={{ marginBottom: 10 }}>How the pieces fit</div>
      <Pieces />
      <p style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
        Each box holds the one after it. <T to="concepts">Read more about these words</T>.
      </p>
    </>
  )
}

export const GROUPS = ['Start here', 'Build a test', 'Use test data', 'Smarter tests', 'Run & review', 'Share', 'Fix problems', 'Reference', 'Beta']

export const TOPICS = [
  {
    id: 'home', group: 'Start here', label: 'Help home', title: 'How can we help?',
    lead: 'Build, run, and share browser tests without writing code.', Body: Home
  },
  {
    id: 'first-test', group: 'Start here', label: 'Your first test', title: 'Your first test',
    lead: 'Record a login test, add a check, and run it. About 10 minutes.',
    keywords: 'getting started tutorial begin walkthrough quick start',
    Body: () => <>
      <Warn>Use a test or staging site. A test really clicks and saves things, so don't point it at production.</Warn>
      <Steps>
        <Step title="Create a project">
          <Path items={['Projects', 'New Project']} />. A project is a folder for everything about one system. Type a name and press <Ui>Create</Ui>.
          <Go to="projects">Open Projects</Go>
        </Step>
        <Step title="Add a profile">
          On your project's card click <Ui>Open</Ui>, then <Ui>New Profile</Ui>. Keep <Ui>🌐 Web App</Ui>, then enter a <strong>Profile Name</strong> and the site's <strong>Base URL</strong>. Press <Ui>+ Create Profile</Ui>.
        </Step>
        <Step title="Open the Scenario Builder">
          Your profile is now under <strong>Saved Profiles</strong>. Click its <Ui>Scenarios</Ui> button.
        </Step>
        <Step title="Name your test">
          In the <strong>Scenarios</strong> box at the top left, type <Code>Log in</Code> and press Enter.
        </Step>
        <Step title="Start recording">
          Click <Ui>● Record</Ui> at the top right. A browser opens on your site with a small recording bar. Click <Ui>▶ Start Recording</Ui> on that bar.
        </Step>
        <Step title="Log in like you normally would">
          Type your username and password and click the login button. Each action appears as a step in the app as you go.
        </Step>
        <Step title="Tell it what success looks like">
          On the bar click <Ui>✓ Assert ▾</Ui>, choose <strong>Element is visible</strong>, then click something that only shows after login, like your name. Without this, the test can't tell a good login from a bad one.
        </Step>
        <Step title="Stop and keep your steps">
          Click <Ui>■ Stop &amp; save</Ui>. When the app asks, choose <Ui>Keep</Ui>.
        </Step>
        <Step title="Run it">
          Click <Ui>▶ Run scenario</Ui>. A browser repeats your steps by itself and each step gets a green ✓ or a red ✗.
        </Step>
        <Step title="Open the results">
          Click <Ui>View Results →</Ui> to see what passed and download a report.
        </Step>
      </Steps>
      <h3>Good next steps</h3>
      <ul>
        <li><T to="test-data">Move the username and password into test data</T> so they aren't typed into the steps.</li>
        <li><T to="checks">Add more checks</T> so the test proves more.</li>
        <li><T to="results">Learn to read a failed run</T>.</li>
      </ul>
    </>
  },
  {
    id: 'concepts', group: 'Start here', label: 'How it fits together', title: 'How it fits together',
    lead: 'A few words you will see everywhere, and where to find each part of the app.',
    keywords: 'glossary terms meaning definition selector',
    Body: () => <>
      <Pieces />
      <Defs>
        <Define term="Project">A folder for one system. It holds profiles and is the first screen you see.</Define>
        <Define term="Profile">One place to test: its URL, browser, and timeout. Staging and pre-prod are two profiles.</Define>
        <Define term="Scenario">One test, written as a list of steps, like "Log in" or "Create customer".</Define>
        <Define term="Step">One action or check. Steps run from top to bottom.</Define>
        <Define term="Check">A step that decides pass or fail, called an <em>Assert</em> in the app.</Define>
        <Define term="Selector">How the app finds an element on a page, like an address. <T to="picker">Pick</T> and <T to="recorder">Record</T> create these for you.</Define>
        <Define term="Test data">Values kept outside your steps, so one test can use many inputs. A <em>collection</em> is the form's shape. A <em>data set</em> is one row of values.</Define>
        <Define term="Token">A placeholder in double braces, like <Code>{'{{Login.username}}'}</Code>. The real value goes in when the test runs.</Define>
      </Defs>
      <h3>Where things are</h3>
      <Table head={['In the sidebar', 'What it is for']} rows={[
        ['Projects', 'Your projects and profiles. Start here.'],
        ['Scenarios', 'Build and edit tests.'],
        ['Test Data', 'Reusable input values.'],
        ['History', 'Every past run and its report.'],
        ['Health', 'Checks that the browsers are installed.'],
        ['Settings', 'App-wide defaults.']
      ]} />
    </>
  },
  {
    id: 'tabs', group: 'Start here', label: 'Work in tabs', title: 'Work in several pages at once',
    lead: 'Keep pages open in tabs, and pop Help out into its own window.',
    keywords: 'tab tabs window windows pop out popout second monitor screen multiple side by side close shortcut ctrl keyboard',
    Body: () => <>
      <p>Each page you open gets a tab along the top. Click a tab to go back to it. It stays as you left it, including your scroll position and the scenario you had open.</p>
      <h3>Opening and closing tabs</h3>
      <Table head={['To do this', 'Do this']} rows={[
        ['Go to a page', 'Click it in the sidebar. If it is already open, you go to its tab.'],
        ['Open another copy of a page', <><Ui>Ctrl</Ui>+click it in the sidebar, or click it with the middle mouse button.</>],
        ['Open another Help page', <>Press <Ui>New tab</Ui> at the top of Help, or <Ui>Ctrl</Ui>+click a topic.</>],
        ['Close a tab', <>Click its ✕, click it with the middle mouse button, or press <Ui>Ctrl+W</Ui>.</>],
        ['Switch tabs from the keyboard', <><Ui>Ctrl+Tab</Ui> goes forward. <Ui>Ctrl+Shift+Tab</Ui> goes back.</>]
      ]} />
      <h3>Keep Help beside your work</h3>
      <p>A tab shows one page at a time. To see Help and your work together, press <Ui>Pop out</Ui> at the top of Help. That page opens in its own window, which you can move next to the app or onto a second screen. You can pop out as many as you like.</p>
      <p>Buttons in a popped-out Help page open their page in the main window.</p>
      <h3>What opens where</h3>
      <ul>
        <li><strong>Each project opens in its own tab,</strong> next to the Projects list, so you can have several open. Opening a project that is already open takes you to its tab.</li>
        <li><strong>Each profile has one Scenarios tab.</strong> Opening a profile that is already open takes you to its tab, so two tabs can't overwrite the same steps.</li>
        <li><strong>Each run gets its own tab,</strong> so you can keep editing while it runs. The run uses the steps as they were when it started.</li>
        <li><strong>The dot on a tab</strong> shows a run's state: blue while running, green if it passed, red if it failed.</li>
        <li><strong>Pressing Run again</strong> re-runs in the same tab. If that run is still going, you are taken to it.</li>
      </ul>
      <Warn>Closing a tab that is still running stops that run. Open tabs are not remembered after you close the app.</Warn>
    </>
  },

  {
    id: 'profiles', group: 'Build a test', label: 'Projects & profiles', title: 'Projects & profiles',
    lead: 'Keep your tests organized by system and by environment.',
    keywords: 'environment staging prebau url headless mobile view browser timeout duplicate clone',
    Body: () => <>
      <h3>On a project card</h3>
      <Table head={['Button', 'What it does']} rows={[
        [<Ui>Open</Ui>, 'Shows the profiles in this project.'],
        [<Ui>Run all</Ui>, 'Runs every web profile in the project at the same time.'],
        [<Ui>⬆ Export</Ui>, 'Saves the whole project to one file. See Sharing.'],
        [<Ui>Delete</Ui>, 'Deletes the project and everything in it.']
      ]} />
      <h3>On a profile card</h3>
      <Table head={['Button', 'What it does']} rows={[
        [<Ui>✎</Ui>, 'Change the name, URL, browser, or timeout.'],
        [<Ui>Edit Scenarios</Ui>, 'Opens the Scenario Builder.'],
        [<Ui>Run</Ui>, 'Runs every scenario in this profile.'],
        [<Ui>⬆ Share</Ui>, 'Saves this profile and its test data to a file.'],
        [<Ui>→ Project</Ui>, 'Copies this profile into another project.'],
        ['The checkbox', 'Tick several profiles, then press Run in parallel.']
      ]} />
      <h3>Profile settings</h3>
      <Defs>
        <Define term="Profile Type">🌐 Web App for browser tests. <T to="api">API</T> and <T to="android">Android</T> are in beta.</Define>
        <Define term="Base URL">The site under test. Steps can then use short paths like <Code>/login</Code>.</Define>
        <Define term="Browser">Chromium comes with the app. Firefox and WebKit are optional, and <Ui>Health</Ui> shows if they are installed.</Define>
        <Define term="Step Timeout">How long a step waits for its element before it fails, in milliseconds. 30000 is 30 seconds.</Define>
        <Define term="Run headless">Runs with no visible browser. Good for stable tests.</Define>
        <Define term="Mobile view">Uses a phone-sized screen with touch, for sites that only work on mobile.</Define>
      </Defs>
      <Tip>Testing the same thing on another environment? Open the Scenario Builder, press <Ui>⧉ Duplicate Profile</Ui>, then change the copy's Base URL with <Ui>✎</Ui>.</Tip>
    </>
  },
  {
    id: 'builder', group: 'Build a test', label: 'The Scenario Builder', title: 'The Scenario Builder',
    lead: 'Where tests get built. Here is what each part of the screen does.',
    keywords: 'step card find replace ctrl+f undo ctrl+z lock skip reorder drag copy duplicate run needs prerequisite bulk select comment notes expected keyword given when then',
    Body: () => <>
      <div className="sketch help-map" aria-hidden="true">
        <div className="help-map-top"><b>1</b>Top bar</div>
        <section>
          <div><b>2</b>Scenarios</div>
          <div><b>3</b>Step Library</div>
        </section>
        <section>
          <div><b>4</b>Scenario header</div>
          <div><b>5</b>Your steps</div>
        </section>
      </div>
      <Defs>
        <Define term="1 · Top bar"><Ui>● Record</Ui>, <Ui>▶ Run All</Ui>, and ways to copy or share the whole profile.</Define>
        <Define term="2 · Scenarios">Your tests. Drag to reorder. <Ui>⋯</Ui> has Rename, Duplicate, Lock editing, Skip in Run All, and Delete.</Define>
        <Define term="3 · Step Library">Click an action to add it. Hover over one to see what it does.</Define>
        <Define term="4 · Scenario header"><Ui>▶ Run scenario</Ui>, and <strong>Run needs</strong>: another scenario, like Login, that runs first when this one runs alone.</Define>
        <Define term="5 · Your steps">Click <Ui>▸</Ui> on a step to open it and fill in its details.</Define>
      </Defs>
      <h3>Controls on a step</h3>
      <Table head={['Control', 'What it does']} rows={[
        [<Ui>⠿</Ui>, 'Drag to move. Drop inside a group to add the step to it.'],
        ['Checkbox', 'Selects the step. Shift-click selects a range.'],
        [<Ui>Given / When / Then</Ui>, 'A readable label. Click to change it. It doesn\'t change what the step does.'],
        [<Ui>⊘</Ui>, 'Skip this step without deleting it.'],
        [<Ui>📷</Ui>, 'Always take a screenshot after this step.'],
        [<Ui>⚡</Ui>, 'Save this step\'s network calls in the results.'],
        [<Ui>↑ ↓</Ui>, 'Move up or down.'],
        [<Ui>×</Ui>, 'Delete the step.']
      ]} />
      <h3>Inside a value box</h3>
      <Table head={['Button', 'What it does']} rows={[
        [<Ui>🎯 Pick</Ui>, 'Click the element on the real page. See Pick the right element.'],
        [<Ui>⊙ Test</Ui>, 'Checks if the selector finds anything.'],
        [<Ui>{'{ }'}</Ui>, 'Inserts a token from a searchable list.'],
        [<Ui>{'{+}'}</Ui>, 'Highlight some text first, then click to turn it into reusable test data.'],
        [<Ui>✎</Ui>, 'Edits a token\'s value in every data set, without leaving the page.']
      ]} />
      <h3>Working faster</h3>
      <ul>
        <li><strong>Select several steps</strong> to <Ui>⊞ Group</Ui>, copy, or delete them together. Drag any one to move them all.</li>
        <li><strong>Find and replace:</strong> press <Ui>Ctrl + F</Ui>, then <Ui>▸</Ui> to show Replace. It changes this scenario only.</li>
        <li><strong>Undo a move:</strong> press <Ui>Ctrl + Z</Ui> or <Ui>↶ Undo</Ui>.</li>
        <li><strong>Reuse a test:</strong> <Ui>⧉ Copy to…</Ui> sends the scenario to another profile.</li>
        <li><strong>Protect a finished test:</strong> <Path items={['⋯', '🔒 Lock editing']} /> makes it read-only. It still runs.</li>
        <li><strong>Leave a note:</strong> add a <Ui>Comment</Ui> step. It does nothing when the test runs.</li>
      </ul>
    </>
  },
  {
    id: 'recorder', group: 'Build a test', label: 'Record by doing', title: 'Record by doing',
    lead: 'Use your site normally. Your clicks and typing become steps.',
    keywords: 'recording capture actions smart wait pause resume stop',
    Body: () => <>
      <Steps>
        <Step title="Choose a scenario and click ● Record">
          A browser opens. If the scenario already has steps, they run first, along with its <strong>Run needs</strong> scenario, so you continue from where the test ends. New steps go at the end.
        </Step>
        <Step title="Press ▶ Start Recording">Nothing is recorded until you press this. Log in or move around first if you need to.</Step>
        <Step title="Use the site">Clicks, typing, dropdown choices, and key presses each appear as a step.</Step>
        <Step title="Add checks as you go">Use <Ui>✓ Assert ▾</Ui> whenever you reach something that proves it worked.</Step>
        <Step title="Press ■ Stop & save">Choose <Ui>Keep</Ui> to save the new steps, or <Ui>Discard</Ui> to throw that take away.</Step>
      </Steps>
      <h3>The recording bar</h3>
      <Table head={['Button', 'What it does']} rows={[
        [<Ui>⏸ Pause</Ui>, 'Stop recording for a moment so you can move around. Press Resume to continue.'],
        [<>Assert: <strong>Element is visible</strong></>, 'Your next click becomes a check that the thing is showing. The click itself does nothing on the page.'],
        [<>Assert: <strong>Part of the screen repainted</strong></>, 'For a map or panel. Choose one of nine boxes to watch. See Maps.'],
        [<Ui>■ Stop &amp; save</Ui>, 'Ends the recording.']
      ]} />
      <h3>Good to know</h3>
      <ul>
        <li>Steps tagged <Ui>✨ auto</Ui> are waits added by the recorder because something appeared while you paused. Delete them if you don't need them.</li>
        <li>Clicks on a map are saved as map positions, so they still land correctly at a different screen size.</li>
        <li>If earlier steps can't replay, a message tells you, and the browser stays open. Carry on by hand from there.</li>
        <li>The Windows file dialog can't be recorded. Use an <T to="uploads">Upload File</T> step instead.</li>
      </ul>
      <Tip>The recording browser remembers your login. To sign in as someone else, use <Path items={['Settings', 'Clear browser session / log out']} />.</Tip>
    </>
  },
  {
    id: 'picker', group: 'Build a test', label: 'Pick the right element', title: 'Pick the right element',
    lead: 'Tell a step which button or field you mean by clicking it.',
    keywords: 'selector element locator self healing fallback alt selector test broken changed',
    Body: () => <>
      <Steps>
        <Step title="Click 🎯 Pick on the step">A browser opens and runs the steps above this one, so the page is in the right state.</Step>
        <Step title="Press ▶ Start picking">Log in or move around first if you need to. Clicks don't count until you press this.</Step>
        <Step title="Click the element"></Step>
        <Step title="Choose a selector, if asked">
          If there are several ways to find it, press <Ui>Use</Ui> on the one marked <strong>★ recommended</strong>. Avoid any marked <strong>⚠ matches</strong>, because they find more than one thing.
        </Step>
      </Steps>
      <h3>Check a selector</h3>
      <p><Ui>⊙ Test</Ui> shows how many elements a selector finds. Tick <strong>Run the steps above first</strong> if the element only appears partway through, like inside a popup.</p>
      <h3>If the site changes</h3>
      <p>When you Pick, the app also saves a few backup ways to find the element, shown as <Ui>🩹 N self-healing fallbacks</Ui>. If the main selector stops working, a backup takes over and the test continues.</p>
      <p>The run log then shows <Code>🩹 … healed via fallback</Code>. The test still passed, but that step needs a fresh Pick before the backups run out too.</p>
      <p><strong>Alt Selector</strong> is a backup you set yourself. It's tried before the automatic ones.</p>
      <Tip>Pick found something long and fragile? See <T to="recipes">Tricky elements</T> for better options.</Tip>
    </>
  },
  {
    id: 'checks', group: 'Build a test', label: 'Checks', title: 'Checks: how a test passes',
    lead: 'A test only proves what it checks. Without checks, a pass only means nothing crashed.',
    keywords: 'assert assertion verify validation expected toast message',
    Body: () => <>
      <Table head={['You want to prove…', 'Use']} rows={[
        ['A message, button, or popup is showing', <Ui>Assert Visible</Ui>],
        ['An error or spinner has gone away', <Ui>Assert Hidden</Ui>],
        ['An element says the right thing', <Ui>Assert Text</Ui>],
        ['A field holds the right value', <Ui>Assert Input Value</Ui>],
        ['You ended up on the right page', <><Ui>Assert URL</Ui> or <Ui>Assert Page Title</Ui></>],
        ['A button can or can\'t be pressed', <Ui>Assert Enabled/Disabled</Ui>],
        ['A checkbox is ticked or not', <Ui>Assert Checked</Ui>],
        ['A background request worked', <Ui>Assert Request Succeeded</Ui>],
        ['A map layer is on, or something drew', <T to="maps">Map checks</T>]
      ]} />
      <h3>Prove it, or make sure of it?</h3>
      <p><Ui>Assert Checked</Ui> <em>proves</em> a box is ticked and fails if it isn't. <Ui>Set Checkbox</Ui> <em>makes sure</em> it ends up ticked and carries on. Use Set Checkbox for setup and an Assert for the thing you are testing.</p>
      <h3>Messages that vanish quickly</h3>
      <p>For a message that shows for only a moment, raise <strong>Max wait</strong> on Assert Text and tick <strong>Skip calm-playback wait</strong>. There's a full example in <T to="recipes">Tricky elements</T>.</p>
    </>
  },
  {
    id: 'waits', group: 'Build a test', label: 'Timing & waits', title: 'Timing & waits',
    lead: 'Most tests that fail "sometimes" are running ahead of the page.',
    keywords: 'flaky slow calm playback settle network idle loading timeout intermittent',
    Body: () => <>
      <p><strong>Calm playback</strong> handles most of this for you. Before each step, the app waits a moment for the page to stop loading. It's on by default, and the time limit is in <T to="settings">Settings</T>.</p>
      <h3>When you need more</h3>
      <Table head={['Situation', 'Use']} rows={[
        ['Waiting for something to appear or go away', <Ui>Wait for Element</Ui>],
        ['Waiting for a redirect', <Ui>Wait for URL</Ui>],
        ['Waiting for data to finish loading', <Ui>Wait for Network Idle</Ui>],
        ['A popup is still sliding into place', <strong>Wait before click</strong>],
        ['Nothing else can tell you it is ready', <Ui>Wait (ms)</Ui>]
      ]} />
      <Tip>Prefer <Ui>Wait for Element</Ui> over <Ui>Wait (ms)</Ui>. It moves on the moment the page is ready, and it doesn't break on a slow day.</Tip>
      <h3>Pages that never stop loading</h3>
      <p>Maps and live screens keep loading forever. On those pages:</p>
      <ul>
        <li>Keep <strong>Wait until</strong> on the Navigate step at <Code>domcontentloaded</Code>.</li>
        <li>Avoid <Ui>Wait for Network Idle</Ui>.</li>
        <li>Tick <strong>Skip calm-playback wait</strong> on a step if it shouldn't wait at all.</li>
      </ul>
    </>
  },
  {
    id: 'uploads', group: 'Build a test', label: 'File uploads', title: 'File uploads',
    lead: 'Automate an Upload or Browse button without opening the Windows file dialog.',
    keywords: 'browse attach file dialog input type file document csv',
    Body: () => <>
      <p>An Upload button opens a Windows dialog that automation can't control, so <strong>don't add a Click on that button</strong>. The <Ui>Upload File</Ui> step gives the page the file directly.</p>
      <Steps>
        <Step title="Add an Upload File step and enter the Absolute File Path">
          For example <Code>C:\testfiles\sample.csv</Code>. If the page has one upload, you're done. Leave the selector blank.
        </Step>
        <Step title="If the page has several uploads, name the button">
          Pick the visible Upload or Browse button in the <strong>OR — Upload/Browse button</strong> field. The step presses it and catches the dialog.
        </Step>
        <Step title="Check that it worked">
          Add an <Ui>Assert Input Value</Ui> on the box that shows the filename, then click the form's submit button.
        </Step>
      </Steps>
      <Tip>If you know the hidden file input, you can put it in <strong>File input selector</strong> instead, such as <Code>#BIMSBUuploadhidden</Code>. Don't use the read-only box that displays the filename.</Tip>
      <Warn>The file must exist at that path on the computer running the test. If you share the test, the other tester needs the file too.</Warn>
    </>
  },
  {
    id: 'maps', group: 'Build a test', label: 'Maps', title: 'Testing maps',
    lead: 'Steps that work with the live map, instead of guessing at pixels.',
    keywords: 'gis openlayers layer tile wms getmap coordinate latitude longitude zoom canvas reference image pin',
    Body: () => <>
      <h3>Move around the map</h3>
      <Table head={['You want to…', 'Use']} rows={[
        ['Click an exact location', <Ui>Pin Coordinate (lat/lng)</Ui>],
        ['Go to a zoom level', <Ui>Map Zoom (level)</Ui>],
        ['Zoom like a mouse wheel', <Ui>Zoom / Scroll Wheel</Ui>],
        ['Click a pixel position', <Ui>Click at Position</Ui>],
        ['Slide a panel out of the way', <Ui>Drag by Offset</Ui>]
      ]} />
      <p>Pin Coordinate, Map Zoom, and Assert Map Layer need an OpenLayers map the page exposes as <Code>map</Code>. If yours has another name, set <strong>Map global name</strong>.</p>
      <h3>Check the map</h3>
      <p>A map is a picture, so normal checks can't see what's on it. Use one of these three:</p>
      <Table head={['Question', 'Use', 'Good for']} rows={[
        ['Is the layer actually drawing?', <Ui>Assert Map Layer</Ui>, 'Layer toggles. Ticked but transparent, under a switched-off group, or outside its zoom range all fail with the reason.'],
        ['Did something actually draw?', <Ui>Assert Map Changed</Ui>, 'Proving the layer appeared, by comparing one box of the map.'],
        ['Did the server send it?', <Ui>Assert Request Succeeded</Ui>, 'Tile and data calls. It also catches errors sent back with status 200.']
      ]} />
      <h3>Using Assert Map Changed</h3>
      <p>By default it compares the box with the map's previous capture. To compare against a known good picture, put a <Code>step-N-map.png</Code> from a good run into <strong>Reference image</strong>. Clicking that box opens the folder where runs are saved.</p>
      <p>While recording, <Path items={['✓ Assert ▾', 'Part of the screen repainted']} /> lets you choose the box and saves a reference picture on the spot.</p>
      <Warn>Only use it when the layer is the one thing that changed. A zoom or pan in between repaints the whole map, so the check passes for the wrong reason. Use Assert Map Layer there instead.</Warn>
      <h3>Naming the layer</h3>
      <p>Easiest: <strong>record the toggle</strong>. Clicking a layer on or off while recording adds an Assert Map Layer step with an <strong>✨ auto</strong> badge, already named — delete it if the toggle wasn't what you were testing.</p>
      <p>Nothing appeared? Then the click changed nothing the map actually paints — usually because the layer only draws past a certain zoom. Tick it, <strong>zoom in until you can see it</strong>, then use <strong>✓ Assert ▾ → 🗺 A map layer is drawing</strong> on the recorder bar and pick it from the list. That list is what the map is painting right then, so whatever you pick is a check that passes at that moment.</p>
      <p>Adding it by hand instead? The label in the layer tree is written by the app's sidebar — it often isn't stored on the map at all, so typing it can fail with <em>not on the map</em>. Don't hunt for the real name: put a nonsense name like <Code>zzz</Code> in the step, run it once, and the failure lists every name the map answers to. Copy the right one back.</p>
      <Table head={['What you type', 'Passes when']} rows={[
        ['A layer name', 'That layer draws. If your text matches two layers, both have to draw.'],
        ['A group in the tree', 'Anything under it draws — one tick is one question.'],
        ['A service name from its URL', 'Anything from that service draws. On ArcGIS this is usually the only readable name, since the layers share one id and differ by a number.']
      ]} />
      <Tip>A switched-off layer that's switched back on often sends no request at all. For toggles, use Assert Map Layer rather than Assert Request Succeeded.</Tip>
      <Warn>OpenLayers draws a layer when the zoom is <em>above</em> its minimum — a layer with minZoom 14 does not draw at exactly z14. Zoom to 15.</Warn>
    </>
  },

  {
    id: 'test-data', group: 'Use test data', label: 'Test data', title: 'Test data',
    lead: 'Keep values out of your steps, so one test can run with many inputs.',
    keywords: 'collection data set field positive negative edge csv excel import export fill form capture',
    Body: () => <>
      <Steps>
        <Step title="Create a collection">
          <Path items={['Test Data', 'New']} />. Name it after the form, like <Code>Login</Code>.
          <Go to="testdata">Open Test Data</Go>
        </Step>
        <Step title="Add a field for each input"><Ui>Add Field</Ui>, like <Code>username</Code> and <Code>password</Code>.</Step>
        <Step title="Add rows of values">Press <Ui>Add set ▾</Ui> in the group that fits:</Step>
      </Steps>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '-4px 0 16px 40px' }}>
        <span className="badge badge-ok"><span className="dot" />Positive: should work</span>
        <span className="badge badge-bad"><span className="dot" />Negative: should be rejected</span>
        <span className="badge badge-warn"><span className="dot" />Edge: unusual or boundary</span>
      </div>
      <Steps>
        <Step title="Use it in a step">In a value box, press <Ui>{'{ }'}</Ui> and choose the field. It inserts <Code>{'{{Login.username}}'}</Code>.</Step>
      </Steps>
      <h3>Which row does a test use?</h3>
      <p>The <strong>first Positive set</strong>, unless you say otherwise. Use the <Ui>🧪</Ui> list beside a Run button to pick another row for that run, or <T to="groups">repeat the steps for every row</T>.</p>
      <h3>Shortcuts</h3>
      <Defs>
        <Define term="💾 Capture">In the Step Library. Turns the values you already typed in a scenario into a collection.</Define>
        <Define term="▦ Fill form">In the Step Library. Adds one Fill step per field, for fields that have a selector.</Define>
        <Define term="🎯 Pick a field">Set <strong>Form page URL</strong> on the collection, then Pick each field's selector.</Define>
        <Define term="⬇ Import rows">Paste rows from Excel. Add an <Code>intent</Code> column to tag each one positive, negative, or edge.</Define>
        <Define term="⬆ Export">Saves a collection as JSON, or just its rows as CSV.</Define>
      </Defs>
      <Tip>Renamed a field? The run log warns you about any token that no longer matches, before the browser opens.</Tip>
    </>
  },
  {
    id: 'tokens', group: 'Use test data', label: 'Tokens', title: 'Tokens',
    lead: 'Placeholders that become real values when the test runs. Press { } beside a value box to insert one.',
    keywords: 'faker unique random generated variable date now uuid email placeholder',
    Body: () => <>
      <Table head={['Token', 'Becomes']} rows={[
        [<Code>{'{{Collection.field}}'}</Code>, <>A value from <T to="test-data">test data</T></>],
        [<Code>{'{{var.name}}'}</Code>, <>A value <T to="capture">captured from the page</T> earlier in this run</>],
        [<Code>{'{{unique.*}}'}</Code>, 'A new value every run. Use it for anything that can\'t repeat, like a new account\'s email.'],
        [<Code>{'{{faker.*}}'}</Code>, 'Realistic random data, like names and addresses.'],
        [<Code>{'{{now}}'}</Code>, 'The current date and time.']
      ]} />
      <h3>Full list</h3>
      {TOKEN_GROUPS.map(g => (
        <Faq key={g.name} q={g.name}>
          {g.hint && <p style={{ color: 'var(--ink-soft)', fontSize: 13 }}>{g.hint}</p>}
          <Table head={['Token', 'Gives you']} rows={g.tokens.map(t => [<Code>{t.token}</Code>, t.desc])} />
        </Faq>
      ))}
      <p style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 14 }}>
        Any other path from the <a href="https://fakerjs.dev/api/" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-ink)' }}>Faker catalog</a> works too.
      </p>
    </>
  },
  {
    id: 'capture', group: 'Use test data', label: 'Reuse a value from the page', title: 'Reuse a value from the page',
    lead: 'Read something the app generated, then use it in later steps.',
    keywords: 'capture value variable order number reference id var generated dynamic',
    Body: () => <>
      <p>Sometimes you can't know a value in advance, like the order number on a confirmation screen. <Ui>Capture Value</Ui> does the copy and paste for you.</p>
      <Demo steps={[
        ['Click', 'Submit'],
        ['Capture Value', 'orderId ← text of .confirmation .ref-no'],
        ['Navigate', '/orders'],
        ['Fill Input', '#search = {{var.orderId}}'],
        ['Assert Text', '.order-header = {{var.orderId}}']
      ]} />
      <h3>What you can capture</h3>
      <Table head={['Take the', 'Reads']} rows={[
        [<Code>text</Code>, 'The text of an element'],
        [<Code>value</Code>, 'What is typed in a field'],
        [<Code>attribute</Code>, 'An attribute of an element'],
        [<Code>url</Code>, 'The current page address'],
        [<Code>js</Code>, 'A JavaScript expression, for advanced use']
      ]} />
      <ul>
        <li>The run log shows what was captured, like <Code>📌 {'{{var.orderId}}'} = ORD-1234</Code>.</li>
        <li>You can use the variable in any later step, check, or If condition.</li>
        <li>Captured values last for one run only. The next run reads a fresh one.</li>
        <li>A misspelled variable stays visible in the field, so you can spot it in the log.</li>
      </ul>
    </>
  },

  {
    id: 'groups', group: 'Smarter tests', label: 'Groups & loops', title: 'Groups & loops',
    lead: 'Keep long tests tidy, and repeat steps once for every row of data.',
    keywords: 'loop repeat data driven iterate each row foreach group collapse nest many inputs',
    Body: () => <>
      <h3>Make a group</h3>
      <p>Tick the steps you want, then press <Ui>⊞ Group</Ui> and give it a name. Groups can be collapsed, skipped, moved as one, and placed inside other groups.</p>
      <h3>Repeat for every row</h3>
      <p>There's no separate loop step. A group that repeats <em>is</em> the loop.</p>
      <Steps>
        <Step title="Write the steps once, using tokens">For example, fill <Code>{'{{Login.username}}'}</Code> and <Code>{'{{Login.password}}'}</Code>.</Step>
        <Step title="Group them"></Step>
        <Step title="Tick 🔁 repeat for each data set on the group"></Step>
        <Step title="Choose the collection and which rows">Positive, Negative, Edge, or All groups. You can also run just one set.</Step>
      </Steps>
      <Demo steps={[
        ['Group', 'Login per user · repeats Positive sets'],
        ['Fill Input', '#user = {{Login.username}}', 1],
        ['Fill Input', '#pass = {{Login.password}}', 1],
        ['Click', 'Log in', 1],
        ['Assert Visible', '.welcome', 1],
        ['Click', 'Log out', 1]
      ]} />
      <p>Five rows means the steps run five times. Results are labelled with each row's name.</p>
      <Tip>End the group where it started. Log out at the end, so the next row can log in.</Tip>
      <Warn>A failed step stops the whole scenario, including any rows left to run. For a quick try with one bad row, use the <Ui>🧪</Ui> list beside Run instead.</Warn>
    </>
  },
  {
    id: 'if-else', group: 'Smarter tests', label: 'If / Else', title: 'If / Else',
    lead: 'Run steps only when something is true, like when a popup is showing.',
    keywords: 'condition conditional branch sometimes popup cookie banner optional maybe',
    Body: () => <>
      <p>A plain Click fails when its element isn't there. Wrap it in an If, and the test simply skips it on the runs when it's missing.</p>
      <Demo steps={[
        ['If', 'is visible: .cookie-banner'],
        ['Click', '.cookie-banner button:has-text("Accept")', 1],
        ['End If', ''],
        ['Fill Input', '#user = {{Login.username}}']
      ]} />
      <Steps>
        <Step title="Add If (condition) from the Flow section of the Step Library">It adds a matching End If for you.</Step>
        <Step title="Choose the condition">Pick the element with <Ui>🎯 Pick</Ui> where one is needed.</Step>
        <Step title="Drag steps between If and End If"></Step>
        <Step title="Optional: press ＋ Else">Those steps run when the condition is false.</Step>
      </Steps>
      <h3>Conditions</h3>
      <Table head={['Type', 'True when']} rows={[
        ['is visible / is hidden', 'The element is showing, or isn\'t'],
        ['exists', 'The element is on the page, even if not showing'],
        ['is enabled / is checked', 'The button can be pressed, or the box is ticked'],
        ['text / input value', 'It contains or equals what you typed'],
        ['URL / page title', 'The page address or title matches']
      ]} />
      <ul>
        <li>Tick <strong>NOT</strong> to flip the condition.</li>
        <li>For something that shows up late, set <strong>wait up to (ms)</strong> so it doesn't decide too soon.</li>
        <li>A missing element counts as false. It's never an error.</li>
        <li>Need more than two paths? Put an If inside another If.</li>
        <li><Ui>× Remove</Ui> deletes the If but keeps the steps inside it.</li>
      </ul>
    </>
  },
  {
    id: 'custom-code', group: 'Smarter tests', label: 'Custom Code', title: 'Custom Code',
    lead: 'For the rare step nothing else can do. Most tests never need it.',
    keywords: 'javascript script playwright advanced execute js code vars',
    Body: () => <>
      <Warn>Check the <T to="steps">step list</T> first. Regular steps can be maintained by anyone on the team, while code can only be maintained by someone who reads code.</Warn>
      <Table head={['', 'Custom Code', 'Execute JS']} rows={[
        ['Runs in', 'The test runner', 'The web page'],
        ['Can reach', <><Code>page</Code>, <Code>context</Code>, <Code>expect</Code>, <Code>vars</Code>, downloads, extra tabs</>, 'Only what the page can see'],
        ['Good for', 'Calculating values, downloads, multiple tabs', 'Reading something from the page']
      ]} />
      <p>Save a result into <Code>vars</Code> and later steps can use it as a token:</p>
      <Demo steps={[
        ['Custom Code', "const total = await page.locator('.grand-total').innerText(); vars.total = total.trim()"],
        ['Assert Text', '.summary = {{var.total}}']
      ]} />
      <Warn>A typing mistake in Custom Code stops the <strong>whole run</strong>, not just that step. Run the scenario once after you edit it.</Warn>
    </>
  },

  {
    id: 'running', group: 'Run & review', label: 'Run a test', title: 'Run a test',
    lead: 'Run one scenario, a whole profile, or many profiles at once.',
    keywords: 'run all parallel headless stop rerun data set picker skip scenario order session',
    Body: () => <>
      <Table head={['Button', 'Runs', 'Best for']} rows={[
        [<Ui>▶ Run scenario</Ui>, <>One scenario in a fresh browser, after its <strong>Run needs</strong> scenario</>, 'Building and debugging'],
        [<><Ui>▶ Run All</Ui> or <Ui>Run</Ui> on a profile</>, 'Every scenario, top to bottom, in one browser. You stay logged in between scenarios.', 'A full test pass'],
        [<><Ui>Run project</Ui> or <Ui>Run all</Ui> on a project</>, 'Every web profile at the same time', 'Finishing sooner'],
        ['Tick profiles, then Run in parallel', 'Only the profiles you chose, at the same time', 'A few environments']
      ]} />
      <p>Profiles that run in parallel don't share anything. Each gets its own browser and login.</p>
      <h3>While it runs</h3>
      <p>Each run opens in its own tab and shows each step as it happens, so you can <T to="tabs">keep working in other tabs</T>. Press <Ui>■ Stop</Ui> to cancel. A run you stop is saved in History as <strong>stopped</strong>, not passed. When it ends, use <Ui>↻ Re-run</Ui> or <Ui>View Results →</Ui>.</p>
      <h3>Choosing the data</h3>
      <p>The <Ui>🧪</Ui> list beside each Run button picks the data set for that run. <strong>Auto</strong> uses the first Positive set.</p>
      <h3>When a step fails</h3>
      <ul>
        <li>The rest of <strong>that scenario</strong> stops.</li>
        <li>The <strong>next scenario still runs</strong>, and each one gets its own pass or fail.</li>
        <li>The run only passes if every scenario passes.</li>
      </ul>
      <Warn>In Run All, scenarios share one browser. If Login fails, the scenarios after it will probably fail too. Fix the first red one, then run again.</Warn>
      <Tip>To leave a scenario out, use <Path items={['⋯', '⊘ Skip in Run All']} />. You can still run it by itself.</Tip>
    </>
  },
  {
    id: 'results', group: 'Run & review', label: 'Read the results', title: 'Read the results',
    lead: 'Find out what happened, and get something to attach to a bug report.',
    keywords: 'report failed failure why trace viewer video recording network log screenshot history export html csv word docx retention',
    Body: () => <>
      <h3>When a test fails</h3>
      <Steps>
        <Step title="Find the first red step">Later failures are often caused by the first one. The reason is shown on the right.</Step>
        <Step title="Watch the recording">Press <Ui>🎥 Watch Recording</Ui> to see what was on screen.</Step>
        <Step title="Still not sure? Open the trace">Press <Ui>🔍 Open Trace Viewer</Ui> and go through the run step by step.</Step>
        <Step title="Decide whose problem it is">If the site is wrong, file a bug and attach the video. If the site is fine, see <T to="troubleshooting">Fix a failing step</T>.</Step>
      </Steps>
      <h3>What each button gives you</h3>
      <Table head={['Button', 'Shows', 'Appears when']} rows={[
        [<Ui>🎥 Watch Recording</Ui>, 'A video of the whole run', 'Record a video is on in Settings'],
        [<Ui>🔍 Open Trace Viewer</Ui>, 'A step-by-step timeline of the run', 'The run failed and tracing is on'],
        [<Ui>🌐 View Network Log</Ui>, 'The requests and responses behind a step', <>You ticked <Ui>⚡</Ui> on a step</>],
        [<><Ui>↓ HTML</Ui> <Ui>↓ DOCX</Ui></>, 'A report with screenshots', 'Always'],
        [<Ui>↓ CSV</Ui>, 'The results as a spreadsheet', 'Always']
      ]} />
      <Tip>The Results screen doesn't show screenshots. Download the HTML or Word report to see them.</Tip>
      <h3>History</h3>
      <p>Every run is kept in <Ui>History</Ui>, newest first. Filter by passed or failed, and click a run to reopen it. After the number of days set under History Retention, old runs are removed along with their videos, traces, and screenshots.</p>
      <Go to="history">Open History</Go>
    </>
  },

  {
    id: 'sharing', group: 'Share', label: 'Share with others', title: 'Share with others',
    lead: 'Everything is saved on your computer, so sharing means sending a file.',
    keywords: 'export import send file copy project profile transfer json teammate',
    Body: () => <>
      <Table head={['To share', 'Save with', 'They open with']} rows={[
        ['A whole project', <><Ui>⬆ Export</Ui> on the project</>, <><Ui>⬇ Import Project</Ui> on Projects</>],
        ['One profile', <><Ui>⬆ Share</Ui> on the profile</>, <><Ui>⬇ Import Profile</Ui> inside a project</>],
        ['Only test data', <><Ui>⬆ Export ▾</Ui> in Test Data</>, <><Ui>⬆ Import</Ui> in Test Data</>]
      ]} />
      <p>The file saves to <Code>Documents\AutomationTool\Profiles</Code> and the folder opens for you. Send it however you like.</p>
      <p>It includes the scenarios, steps, and any test data they use. If a name is already taken on the other computer, the import renames it and updates the steps to match. Run history isn't included.</p>
      <Warn>Test data is saved as plain text, so <strong>passwords in it can be read by anyone with the file</strong>. Share test accounts only, and send the file somewhere private.</Warn>
      <h3>Copying inside the app</h3>
      <Table head={['To copy', 'Use']} rows={[
        ['A profile to another project', <Ui>→ Project</Ui>],
        ['A profile, for another environment', <Ui>⧉ Duplicate Profile</Ui>],
        ['A scenario to another profile', <Ui>⧉ Copy to…</Ui>],
        ['Selected steps to another scenario', 'Tick the steps and right-click one: Copy to scenario… or Move to scenario…'],
        ['Steps, with the mouse only', 'Drag a step onto a scenario in the list — that moves them; hold Ctrl while dropping to copy'],
        ['Steps, with the keyboard', <span>Tick them, <Ui>Ctrl+C</Ui> (or <Ui>Ctrl+X</Ui> to move), open any scenario, <Ui>Ctrl+V</Ui></span>]
      ]} />
    </>
  },

  {
    id: 'troubleshooting', group: 'Fix problems', label: 'Fix a failing step', title: 'Fix a failing step',
    lead: 'Find what you are seeing, then open it for the fix.',
    keywords: 'error problem not working timeout broken flaky',
    Body: () => <>
      <h3>A step fails</h3>
      <Faq q="A step times out or can't find its element">
        <ol>
          <li>Use <Ui>⊙ Test</Ui> with <strong>Run the steps above first</strong>. If it finds 0, the selector is wrong, so <Ui>🎯 Pick</Ui> again.</li>
          <li>If it finds the element, the page was too slow. Add a <Ui>Wait for Element</Ui> before the step.</li>
          <li>If the whole site is slow, raise <strong>Step Timeout</strong> on the profile.</li>
        </ol>
      </Faq>
      <Faq q="The test passes sometimes and fails other times">
        <p>It's almost always timing. Add a <Ui>Wait for Element</Ui> where content loads. See <T to="waits">Timing &amp; waits</T>.</p>
      </Faq>
      <Faq q="A click does nothing, but the step passes">
        <p>The selector may be matching something that doesn't respond, such as a container around the real button. Pick the button itself. If it still does nothing, tick <strong>Dispatch DOM event</strong> or <strong>Force click</strong> on the step.</p>
      </Faq>
      <Faq q="It clicked the wrong thing">
        <p>The selector matches more than one element. Use <Ui>⊙ Test</Ui> to see the count, then choose one with <strong>✓ 1 match</strong>. See <T to="recipes">Tricky elements</T>.</p>
      </Faq>
      <Faq q="The step passed but the log shows 🩹 healed via fallback">
        <p>The main selector no longer works and a backup found the element. Use <Ui>🎯 Pick</Ui> on that step to refresh it.</p>
      </Faq>
      <h3>Values look wrong</h3>
      <Faq q="A field was filled with the literal text {{Login.usernam}}">
        <p>The token doesn't match a collection or field, usually because of a typo or a rename. Check the warning at the top of the run log, then re-insert it with <Ui>{'{ }'}</Ui>.</p>
      </Faq>
      <Faq q="{{var.something}} shows up in the field">
        <p>The name doesn't match, or the <Ui>Capture Value</Ui> step comes later in the test. It has to run first.</p>
      </Faq>
      <Faq q="The test typed the wrong row of data">
        <p>A token uses the first Positive set unless you pick another. Check the <Ui>🧪</Ui> list beside the Run button.</p>
      </Faq>
      <h3>The run itself</h3>
      <Faq q="Many scenarios are red at once">
        <p>In Run All, scenarios share one browser, so one failure can cause the rest. Fix the first red scenario and run again.</p>
      </Faq>
      <Faq q="The whole run stops right away after I added Custom Code">
        <p>There's a typing mistake in the code. Check that step carefully. See <T to="custom-code">Custom Code</T>.</p>
      </Faq>
      <Faq q="A Navigate step never finishes on a map page">
        <p>Open the step and set <strong>Wait until</strong> to <Code>domcontentloaded</Code>. Map pages never finish loading.</p>
      </Faq>
      <Faq q="There's no Watch Recording or Trace button">
        <p>Each one depends on a setting. See <T to="results">Read the results</T>. Old runs also lose these files after the History Retention period.</p>
      </Faq>
      <h3>Pick and Record</h3>
      <Faq q="It's asking me to log in again">
        <p>The saved login expired or was cleared. Sign in once during your next Pick or Record and it will be remembered again.</p>
      </Faq>
      <Faq q="A message says some earlier steps could not be replayed">
        <p>A step above can't run any more, so the browser stopped there. Carry on by hand, and fix that step afterwards.</p>
      </Faq>
      <Faq q="The browser won't start">
        <p>Open <Ui>Health</Ui> and see what's marked missing. Firefox and WebKit are optional. If Chromium is missing, reinstall the app. Your projects and tests are kept.</p>
        <Go to="health">Open Health Check</Go>
      </Faq>
    </>
  },
  {
    id: 'recipes', group: 'Fix problems', label: 'Tricky elements', title: 'Tricky elements',
    lead: 'Proven patterns for elements that Pick or a plain Click struggle with.',
    keywords: 'selector autocomplete dropdown toast confirmation modal css no id attribute onclick text jquery',
    Body: () => <>
      <h3>Elements with no id or name</h3>
      <p>Go down this list and stop at the first one that finds exactly one element. Higher up lasts longer.</p>
      <Table head={['Find it by', 'Example']} rows={[
        ['Its visible text', <Code>{'button:has-text("Save")'}</Code>],
        ['A meaningful attribute', <Code>{'button[title="Restore To Default"]'}</Code>],
        ['Its click handler', <Code>{'button[onclick^="CloseLayer"]'}</Code>],
        ['An icon inside it', <Code>{'button:has(i.fa-times)'}</Code>],
        ['A stable parent', <Code>#MODALLAYER button.pull-right</Code>],
        ['Its position (last resort)', <Code>.modal-footer button:nth-child(2)</Code>]
      ]} />
      <ul>
        <li>Target the element that does the work. Click the <Code>button</Code>, not the icon inside it.</li>
        <li>Avoid classes that describe looks, like <Code>btn</Code>, <Code>pull-right</Code>, or <Code>col-md-4</Code>.</li>
        <li><Code>^=</Code> means "starts with" and <Code>*=</Code> means "contains". They ignore details that change from row to row.</li>
      </ul>

      <h3>Autocomplete suggestion lists</h3>
      <p>Suggestions often have ids like <Code>ui-id-73</Code> that change on every search, so don't Pick them. Find the row by its exact text.</p>
      <Demo steps={[
        ['Fill Input', '#searchBox = TAGAYTAY CITY CAVITE'],
        ['Wait for Element', '.ui-autocomplete .ui-menu-item-wrapper:text-is("TAGAYTAY CITY CAVITE")'],
        ['Click', '.ui-autocomplete .ui-menu-item-wrapper:text-is("TAGAYTAY CITY CAVITE")']
      ]} />
      <p><Code>:text-is()</Code> means an exact match. Don't add a step between typing and clicking, because the list closes when the box loses focus. If the click doesn't register, tick <strong>Dispatch DOM event</strong>.</p>

      <h3>A message that disappears quickly</h3>
      <p>A success message that lives two seconds can be gone before the check looks. On the <Ui>Assert Text</Ui> step:</p>
      <ul>
        <li>Tick <strong>Skip calm-playback wait</strong> so it starts looking right away.</li>
        <li>Set <strong>Max wait</strong> to about <Code>15000</Code> so it covers slow loading.</li>
        <li>Target the message itself, like <Code>#CONFIRMATIONMODALMESSAGE</Code>, not its parent popup.</li>
      </ul>
      <p>Still failing at 20000? The message really never appeared. Tick <Ui>⚡</Ui> on the Save step and check the response in the network log.</p>

      <h3>Checkbox that must be on</h3>
      <p>Use <Ui>Set Checkbox</Ui>, not Click. A Click would turn it <em>off</em> if it was already on.</p>

      <h3>More patterns</h3>
      <ul>
        <li>Popups that only sometimes appear: <T to="if-else">If / Else</T></li>
        <li>Values the app generates: <T to="capture">Reuse a value from the page</T></li>
        <li>Upload buttons: <T to="uploads">File uploads</T></li>
        <li>Maps: <T to="maps">Testing maps</T></li>
      </ul>
    </>
  },
  {
    id: 'faq', group: 'Fix problems', label: 'FAQ', title: 'Frequently asked questions',
    lead: 'Quick answers to what testers ask most.',
    keywords: 'question answer',
    Body: () => <>
      <Faq q="Will running a test create real data?">
        <p>Yes. It uses the real site, so a "create" test makes a real record. Use a test environment, and <Code>{'{{unique.*}}'}</Code> tokens so repeat runs don't collide.</p>
      </Faq>
      <Faq q="Can one test cover many different inputs?">
        <p>Yes. Add rows of <T to="test-data">test data</T>, then wrap the steps in a <T to="groups">repeating group</T>.</p>
      </Faq>
      <Faq q="Can I run a test without the browser window?">
        <p>Yes. Tick <strong>Run headless</strong> on the profile. Keep it off while you're building so you can watch.</p>
      </Faq>
      <Faq q="Does the app need the internet?">
        <p>Only to reach the site you're testing. Your tests and data stay on your computer.</p>
      </Faq>
      <Faq q="Can I test the same thing on staging and pre-prod?">
        <p>Yes. Use <Ui>⧉ Duplicate Profile</Ui> and change the Base URL. See <T to="profiles">Projects &amp; profiles</T>.</p>
      </Faq>
      <Faq q="What's the difference between Skip and Delete?">
        <p><Ui>⊘</Ui> keeps a step in the list but leaves it out of the run, so you can bring it back later.</p>
      </Faq>
      <Faq q="How do I stop someone changing a finished test?">
        <p>Use <Path items={['⋯', '🔒 Lock editing']} /> on the scenario. It still runs, but its steps can't be edited.</p>
      </Faq>
      <Faq q="Where are my tests saved?">
        <p>On your own computer. To move them or back them up, <T to="sharing">export them to a file</T>.</p>
      </Faq>
    </>
  },

  {
    id: 'steps', group: 'Reference', label: 'All steps', title: 'All steps',
    lead: 'Every step you can add, and what it does. The grey text lists its fields.',
    keywords: 'action reference catalog list palette library',
    Body: StepCatalog
  },
  {
    id: 'settings', group: 'Reference', label: 'Settings & Health', title: 'Settings & Health',
    lead: 'App-wide defaults, and how to check the app is ready to run.',
    keywords: 'configuration preferences health check app name retention screenshot trace video calm session log out',
    Body: () => <>
      <Go to="settings">Open Settings</Go>
      <Defs>
        <Define term="App Name">The name in the sidebar.</Define>
        <Define term="Default Browser">Used when a profile doesn't choose one.</Define>
        <Define term="Default Timeout">How long steps wait by default, in milliseconds.</Define>
        <Define term="History Retention">How many days to keep runs. Older runs and their files are deleted.</Define>
        <Define term="Run headless">Runs tests with no visible browser by default.</Define>
        <Define term="Screenshot on failure">Saves a picture when a step fails. It appears in the HTML and Word reports.</Define>
        <Define term="Record trace">Saves a step-by-step timeline when a run fails.</Define>
        <Define term="Record a video">Saves a video of every run. It can't start after a failure, so passes are recorded too.</Define>
        <Define term="Calm playback">Waits for the page to settle before each step.</Define>
        <Define term="Settle cap">The longest calm playback can wait, in milliseconds. 0 means no limit, which can stall on maps and live screens.</Define>
        <Define term="Browser Session">Logs the Pick and Record browser out, so you can switch users.</Define>
      </Defs>
      <p>Remember to press <Ui>Save Settings</Ui>.</p>
      <h3>Health check</h3>
      <p><Ui>Health</Ui> confirms the app can start its browsers. Chromium must be OK. If Firefox or WebKit shows <strong>Optional</strong>, it isn't installed, which only matters if a profile uses it.</p>
      <Go to="health">Open Health Check</Go>
    </>
  },

  {
    id: 'api', group: 'Beta', beta: true, label: 'API Profiles', title: 'API Profiles',
    lead: 'Test SOAP and REST APIs as a list of requests, like Postman or SoapUI.',
    keywords: 'rest soap wsdl postman token extract request response service',
    Body: () => <>
      <Warn>This is in beta and details may change. An expired SOAP token isn't refreshed automatically yet, and reports still use the browser test layout.</Warn>
      <h3>Get started</h3>
      <Steps>
        <Step title="Create an API profile">In a project, press <Ui>New Profile</Ui> and choose <Ui>🔌 API · beta</Ui>.</Step>
        <Step title="Add requests">Press <Ui>＋ New</Ui>, or use <Ui>⬇ Import WSDL</Ui> with a service's <Code>?wsdl</Code> URL to create one request per operation.</Step>
        <Step title="Try one">Press <Ui>▶ Send</Ui> and read the response.</Step>
        <Step title="Run them all">Press <Ui>▶ Run collection</Ui>. The run is saved to History.</Step>
      </Steps>
      <h3>Pass a token between requests</h3>
      <Steps>
        <Step title="Send your token request">For example <Code>genToken</Code>, with its credentials filled in.</Step>
        <Step title="Click the token in the response tree">Name it, for example <Code>Token</Code>. It's saved under <strong>Variables</strong>.</Step>
        <Step title="Use it in other requests">Put <Code>{'{{Token}}'}</Code> in a header, or in the SOAP <Code>ServiceHeader</Code>.</Step>
      </Steps>
      <Tip>Click the value instead of typing the path. The path has to be the full route, like <Code>Envelope.Body.genTokenResponse.genTokenResult</Code>, or the variable stays empty. Names are case-sensitive too.</Tip>
      <h3>Auth &amp; token panel</h3>
      <p>For REST, set the type to <strong>Bearer / token</strong> and choose your token request. The token is added to other requests, and <strong>Auto re-fetch token on 401 &amp; retry</strong> gets a new one when it expires. For SOAP, resend the token request by hand.</p>
      <h3>Run with many inputs</h3>
      <Defs>
        <Define term="Data tab">Bind a collection and group. The request runs once per row during Run collection.</Define>
        <Define term="Create collection">Builds test data from the request's own fields and wires them in.</Define>
        <Define term="Auto-fill header">Fills in the SOAP <Code>ServiceHeader</Code> with tokens, timestamps, and IDs.</Define>
        <Define term="Preview resolved">Shows the exact request that will be sent, with real values.</Define>
      </Defs>
      <h3>Other tools</h3>
      <Defs>
        <Define term="⟳ Re-sync WSDL">Updates existing requests after the service changes, without making duplicates.</Define>
        <Define term="⬆ Export Postman">Saves a Postman collection. Each data row becomes its own request.</Define>
      </Defs>
    </>
  },
  {
    id: 'android', group: 'Beta', beta: true, label: 'Android Apps', title: 'Android Apps',
    lead: 'Run native steps on a real Android phone connected by USB.',
    keywords: 'mobile phone appium adb native package activity locator device',
    Body: () => <>
      <Warn>This is in beta. There's no Record for Android yet, so you add steps by hand. iOS isn't supported.</Warn>
      <h3>One-time setup</h3>
      <Steps>
        <Step title="Turn on USB debugging">On the phone, go to Settings → About phone and tap <strong>Build number</strong> 7 times. Then turn on <strong>USB debugging</strong> in Developer options, plug in, and tap <strong>Allow</strong>.</Step>
        <Step title="Check the connection">Install Android platform-tools and run <Code>adb devices</Code>. Your phone should show as <Code>device</Code>.</Step>
        <Step title="Start Appium">Run <Code>npx appium</Code> in a terminal and leave it open while you test.</Step>
      </Steps>
      <h3>Create the profile</h3>
      <p>In a project, press <Ui>New Profile</Ui> and choose <Ui>📱 Android · beta</Ui>. It needs the app's <strong>App Package</strong>. <strong>Launch Activity</strong> is optional.</p>
      <p>To find them, open the app on your phone and run this. The part before the <Code>/</Code> is the package, and the part after is the activity.</p>
      <p><Code>adb shell dumpsys window | findstr mCurrentFocus</Code></p>
      <h3>Choose elements</h3>
      <p>Open the screen on your phone, then press <Ui>📱 Pick from screen</Ui> on the step and click the element in the list. The app fills in <strong>Find by</strong> and <strong>Locator</strong>.</p>
      <h3>Steps for Android</h3>
      <Table head={['Step', 'What it does']} rows={Object.values(actionsForPlatform('android')).flat()
        .filter(a => a.platform === 'android').map(a => [<Ui>{a.label}</Ui>, a.help])} />
      <p>Running, results, and History work the same as for web tests.</p>
    </>
  }
]
