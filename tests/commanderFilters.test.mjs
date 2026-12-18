import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let moveCommanderFilter
let parseFilterDrag
let insertCommanderFilter
let effectiveInlineText
let inlineTextValue
let resolveInlineFilter

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ moveCommanderFilter, parseFilterDrag, insertCommanderFilter } = await server.ssrLoadModule('/src/application/commanderFilters.ts'))
  ;({ effectiveInlineText, inlineTextValue, resolveInlineFilter } = await server.ssrLoadModule('/src/application/inlineText.ts'))
})

after(async () => {
  await server?.close()
})

test('moving filters preserves their order across and within groups', () => {
  const mode = { redTargetFilters: ['a', 'b', 'c'], blueTargetFilters: ['d'] }
  const reordered = moveCommanderFilter(mode, 'redTargetFilters', 0, 'redTargetFilters', 3)
  assert.deepEqual(reordered.redTargetFilters, ['b', 'c', 'a'])
  const moved = moveCommanderFilter(reordered, 'redTargetFilters', 1, 'blueTargetFilters', 0)
  assert.deepEqual(moved.redTargetFilters, ['b', 'a'])
  assert.deepEqual(moved.blueTargetFilters, ['c', 'd'])
  assert.deepEqual(mode.redTargetFilters, ['a', 'b', 'c'])
})

test('stale positions are rejected rather than removing another filter', () => {
  const mode = { redTargetFilters: ['a'], blueTargetFilters: [] }
  assert.throws(() => moveCommanderFilter(mode, 'redTargetFilters', 1, 'blueTargetFilters', 0))
  assert.throws(() => moveCommanderFilter(mode, 'redTargetFilters', 0, 'blueTargetFilters', 2))
})

test('filter groups accept up to six entries and permit reordering a full or legacy overfull group', () => {
  const mode = { redTargetFilters: ['a', 'b', 'c', 'd', 'e'], blueTargetFilters: ['f', 'g', 'h', 'i', 'j', 'k'] }
  const full = insertCommanderFilter(mode, 'redTargetFilters', 5, 'l')
  assert.deepEqual(full.redTargetFilters, ['a', 'b', 'c', 'd', 'e', 'l'])
  assert.throws(() => insertCommanderFilter(full, 'redTargetFilters', 0, 'm'), /six/i)
  assert.throws(() => moveCommanderFilter(full, 'redTargetFilters', 0, 'blueTargetFilters', 0), /six/i)
  assert.deepEqual(moveCommanderFilter(full, 'redTargetFilters', 0, 'redTargetFilters', 6).redTargetFilters, ['b', 'c', 'd', 'e', 'l', 'a'])
  const legacy = { redTargetFilters: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], blueTargetFilters: [] }
  assert.deepEqual(moveCommanderFilter(legacy, 'redTargetFilters', 0, 'redTargetFilters', 7).redTargetFilters, ['b', 'c', 'd', 'e', 'f', 'g', 'a'])
  assert.deepEqual(moveCommanderFilter(legacy, 'redTargetFilters', 0, 'blueTargetFilters', 0).blueTargetFilters, ['a'])
})

test('drag payloads accept only recognized library items and card locations', () => {
  assert.deepEqual(parseFilterDrag('{"kind":"library","filterId":"rf-1"}'), { kind: 'library', filterId: 'rf-1' })
  assert.deepEqual(
    parseFilterDrag('{"kind":"card","field":"redTargetFilters","index":1,"value":"rf-1"}'),
    { kind: 'card', field: 'redTargetFilters', index: 1, value: 'rf-1' },
  )
  assert.equal(parseFilterDrag('{"kind":"card","field":"orders","index":0,"value":"x"}'), null)
  assert.equal(parseFilterDrag('{"kind":"card","field":"redTargetFilters","index":-1,"value":"x"}'), null)
  assert.equal(parseFilterDrag('not-json'), null)
})

test('inline movement filters resolve library and card drags without changing the source group', () => {
  const filters = [{ id: 'movement', type: 'movement', label: 'Bracket Any', iconName: 'any' }]
  const mode = { redTargetFilters: ['Bracket Any', 'movement'] }
  const expected = { type: 'filter', filterId: 'movement', label: 'Bracket Any', iconName: 'any' }
  assert.deepEqual(resolveInlineFilter('{"kind":"library","filterId":"movement"}', mode, filters), expected)
  assert.deepEqual(resolveInlineFilter('{"kind":"card","field":"redTargetFilters","index":0,"value":"Bracket Any"}', mode, filters), expected)
  assert.deepEqual(mode.redTargetFilters, ['Bracket Any', 'movement'])
  assert.deepEqual(
    resolveInlineFilter('{"kind":"card","field":"redTargetFilters","index":0,"value":"Unknown legacy filter"}', { redTargetFilters: ['Unknown legacy filter'] }, filters),
    { type: 'filter', filterId: null, label: 'Unknown legacy filter', iconName: null },
  )
  assert.throws(() => resolveInlineFilter('{"kind":"card","field":"redTargetFilters","index":0,"value":"stale"}', mode, filters), /changed/)
  assert.throws(() => resolveInlineFilter('{"kind":"library","filterId":"missing"}', mode, filters), /no longer available/)
  assert.throws(() => resolveInlineFilter('invalid', mode, filters), /recognized/)
})

test('inline text keeps a plain-text fallback and ignores stale rich content', () => {
  const segments = [{ type: 'text', text: 'Target ' }, { type: 'filter', filterId: 'armor', label: 'Highest Armor Lost', iconName: 'most' }]
  assert.equal(inlineTextValue(segments), 'Target Highest Armor Lost')
  assert.deepEqual(effectiveInlineText('Target Highest Armor Lost', segments), segments)
  assert.deepEqual(effectiveInlineText('Edited elsewhere', segments), [{ type: 'text', text: 'Edited elsewhere' }])
  assert.deepEqual(effectiveInlineText('Existing text'), [{ type: 'text', text: 'Existing text' }])
})
