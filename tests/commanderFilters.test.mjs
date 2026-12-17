import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let moveCommanderFilter
let parseFilterDrag
let insertCommanderFilter

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ moveCommanderFilter, parseFilterDrag, insertCommanderFilter } = await server.ssrLoadModule('/src/application/commanderFilters.ts'))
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

test('filter groups accept up to five entries and permit reordering a full or legacy overfull group', () => {
  const mode = { redTargetFilters: ['a', 'b', 'c', 'd'], blueTargetFilters: ['e', 'f', 'g', 'h', 'i'] }
  const full = insertCommanderFilter(mode, 'redTargetFilters', 4, 'j')
  assert.deepEqual(full.redTargetFilters, ['a', 'b', 'c', 'd', 'j'])
  assert.throws(() => insertCommanderFilter(full, 'redTargetFilters', 0, 'k'), /five/i)
  assert.throws(() => moveCommanderFilter(full, 'redTargetFilters', 0, 'blueTargetFilters', 0), /five/i)
  assert.deepEqual(moveCommanderFilter(full, 'redTargetFilters', 0, 'redTargetFilters', 5).redTargetFilters, ['b', 'c', 'd', 'j', 'a'])
  const legacy = { redTargetFilters: ['a', 'b', 'c', 'd', 'e', 'f'], blueTargetFilters: [] }
  assert.deepEqual(moveCommanderFilter(legacy, 'redTargetFilters', 0, 'redTargetFilters', 6).redTargetFilters, ['b', 'c', 'd', 'e', 'f', 'a'])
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
