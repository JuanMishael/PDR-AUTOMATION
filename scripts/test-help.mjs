// Self-check: the in-app manual can't quietly fall behind the app.
//   node scripts/test-help.mjs
// Fails when a step in the library has no plain-English `help`, when a Help link points at a topic
// that doesn't exist, or when a "go there" button names a screen the app doesn't have.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const ROOT = resolve(import.meta.dirname, '..')
const read = p => readFileSync(resolve(ROOT, p), 'utf-8')

// actionDefs is ESM in a .js file, which plain node won't load as a module.
const out = resolve(ROOT, 'node_modules/.pdr-test/actionDefs.mjs')
await build({ entryPoints: [resolve(ROOT, 'src/renderer/src/components/actionDefs.js')], outfile: out, format: 'esm', logLevel: 'warning' })
const { ACTION_DEFS } = await import(pathToFileURL(out).href)

const noHelp = Object.entries(ACTION_DEFS).filter(([, d]) => !d.hidden && !d.help).map(([k]) => k)
assert.deepEqual(noHelp, [], `steps with no help text: ${noHelp.join(', ')}`)

const topics = read('src/renderer/src/components/helpTopics.jsx').replace(/^\s*\/\/.*$/gm, '')
const ids = new Set([...topics.matchAll(/^\s+id: '([\w-]+)', group:/gm)].map(m => m[1]))
assert.ok(ids.size > 20, `expected the topic list, found ${ids.size} ids`)

const taskBlock = topics.slice(topics.indexOf('const TASKS'), topics.indexOf('function Home'))
const taskLinks = [...taskBlock.matchAll(/^\s+\['([\w-]+)',/gm)].map(m => m[1])
assert.ok(taskLinks.length >= 9, `expected the home task list, found ${taskLinks.length}`)
const links = [...topics.matchAll(/<T to="([\w-]+)"|open\('([\w-]+)'\)/g)].map(m => m[1] || m[2])
const dead = [...new Set([...links, ...taskLinks])].filter(id => !ids.has(id))
assert.deepEqual(dead, [], `Help links to missing topics: ${dead.join(', ')}`)

const app = read('src/renderer/src/App.jsx')
const screens = new Set([...app.slice(app.indexOf('const SCREENS'), app.indexOf('export default')).matchAll(/^\s+(\w+):/gm)].map(m => m[1]))
const badScreens = [...topics.matchAll(/<Go to="(\w+)"/g)].map(m => m[1]).filter(s => !screens.has(s))
assert.deepEqual(badScreens, [], `Help buttons to missing screens: ${badScreens.join(', ')}`)

const deepLinks = [...read('src/renderer/src/screens/Projects.jsx').matchAll(/topic: '([\w-]+)'/g)].map(m => m[1])
assert.deepEqual(deepLinks.filter(id => !ids.has(id)), [], 'a screen links to a missing Help topic')

console.log(`PASS  ${ids.size} topics, ${links.length + taskLinks.length} links, ${Object.keys(ACTION_DEFS).length} steps`)
