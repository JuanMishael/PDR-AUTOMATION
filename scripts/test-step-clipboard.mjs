// Copying/moving steps between scenarios must carry whole Group/If blocks and drop the copies
// right behind the step you right-clicked — never inside a block, never with a stray marker.
// Run: node scripts/test-step-clipboard.mjs
import assert from 'node:assert'
import { expandUnits, placeAfter, unitRange } from '../src/renderer/src/lib/stepUnits.js'

const steps = [
  { id: 'a', action: 'navigate' },
  { id: 'g', action: 'groupStart' },
  { id: 'b', action: 'click' },
  { id: 'i', action: 'ifStart' },
  { id: 'c', action: 'fill' },
  { id: 'ie', action: 'ifEnd' },
  { id: 'ge', action: 'groupEnd' },
  { id: 'd', action: 'click' }
]

// A plain step is its own unit; a block start reaches its matching end, nesting and all.
assert.deepStrictEqual(unitRange(steps, 0), [0, 0])
assert.deepStrictEqual(unitRange(steps, 1), [1, 6])
assert.deepStrictEqual(unitRange(steps, 3), [3, 5])
assert.deepStrictEqual(unitRange(steps, 6), [1, 6], 'an end marker resolves back to its start')

// Ticking only the group start still copies the whole block.
assert.deepStrictEqual(expandUnits(steps, ['g']), ['g', 'b', 'i', 'c', 'ie', 'ge'])
assert.deepStrictEqual(expandUnits(steps, ['a', 'd']), ['a', 'd'])
assert.deepStrictEqual(expandUnits(steps, ['c']), ['c'])

// Paste appends 2 copies, then they slot in behind the anchor.
const after = ['a', 'b', 'd', 'c1', 'c2']
assert.deepStrictEqual(placeAfter(after, 2, 'a'), ['a', 'c1', 'c2', 'b', 'd'])
assert.deepStrictEqual(placeAfter(after, 2, 'd'), ['a', 'b', 'd', 'c1', 'c2'])
assert.strictEqual(placeAfter(after, 2, 'gone'), null, 'a cut anchor leaves the copies at the end')

console.log('ok — step clipboard units')
