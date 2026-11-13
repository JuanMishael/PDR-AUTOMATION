// Steps are a flat list with Group/If markers wrapping a range. "Units" are what you can safely
// move, copy or delete as one thing: a lone step, or a whole marked block with its body. Pure
// functions, so scripts/test-step-clipboard.mjs can check them.

const isGroupStart = a => a === 'groupStart' || a === 'loopStart'
const isGroupEnd   = a => a === 'groupEnd'   || a === 'loopEnd'
export const isBlockStart = a => isGroupStart(a) || a === 'ifStart'
export const isBlockEnd   = a => isGroupEnd(a)   || a === 'ifEnd'

// The [first, last] index span of the unit at idx. A block start reaches its matching end (and
// back from an end to its start); anything else is just itself.
export function unitRange(arr, idx) {
  const s = arr[idx]
  if (isBlockStart(s.action)) {
    let depth = 1, j = idx + 1
    while (j < arr.length && depth > 0) {
      if (isBlockStart(arr[j].action)) depth++
      else if (isBlockEnd(arr[j].action)) { depth--; if (depth === 0) break }
      j++
    }
    return [idx, Math.min(j, arr.length - 1)]
  }
  if (isBlockEnd(s.action)) {
    let depth = 1, j = idx - 1
    while (j >= 0 && depth > 0) {
      if (isBlockEnd(arr[j].action)) depth++
      else if (isBlockStart(arr[j].action)) { depth--; if (depth === 0) break }
      j--
    }
    return [Math.max(j, 0), idx]
  }
  return [idx, idx]
}

// Grow a set of step ids to whole units, so a copied Group/If carries its body and the copy
// can't land in the target with an unmatched marker.
export function expandUnits(steps, ids) {
  const want = new Set(ids), out = new Set()
  steps.forEach((s, i) => {
    if (!want.has(s.id)) return
    const [a, b] = unitRange(steps, i)
    for (let k = a; k <= b; k++) out.add(steps[k].id)
  })
  return [...out]
}

// A paste appends `copyCount` new steps at the end; this re-slots them directly behind `anchorId`.
// Returns null when the anchor is gone (a cut took it) — caller leaves them at the end.
export function placeAfter(allIds, copyCount, anchorId) {
  const cut = allIds.length - copyCount
  const rest = allIds.slice(0, cut), copies = allIds.slice(cut)
  const at = rest.indexOf(anchorId)
  if (at < 0 || !copies.length) return null
  return [...rest.slice(0, at + 1), ...copies, ...rest.slice(at + 1)]
}
