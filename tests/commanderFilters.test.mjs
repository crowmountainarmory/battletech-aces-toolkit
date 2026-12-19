import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import { reactive } from 'vue'

let server
let moveCommanderFilter
let parseFilterDrag
let insertCommanderFilter
let effectiveInlineText
let inlineTextValue
let resolveInlineFilter
let snapshotCommanderMode
let commanderRepository

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ moveCommanderFilter, parseFilterDrag, insertCommanderFilter } = await server.ssrLoadModule('/src/application/commanderFilters.ts'))
  ;({ effectiveInlineText, inlineTextValue, resolveInlineFilter, snapshotCommanderMode } = await server.ssrLoadModule('/src/application/inlineText.ts'))
  commanderRepository = await server.ssrLoadModule('/src/infrastructure/indexeddb/repositories/commanderRepository.ts')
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

test('custom movement filters retain their icon chain when copied from the library or a commander group', () => {
  const parts = [{ prefix: 'Near ', iconName: 'in_range', postfix: ' target' }]
  const filter = { id: 'custom', type: 'movement', label: 'Custom', iconName: null, customParts: parts }
  const mode = { redTargetFilters: ['custom'] }
  const library = resolveInlineFilter('{"kind":"library","filterId":"custom"}', mode, [filter])
  const group = resolveInlineFilter('{"kind":"card","field":"redTargetFilters","index":0,"value":"custom"}', mode, [filter])
  assert.deepEqual(library.customParts, parts)
  assert.deepEqual(group.customParts, parts)
  assert.notEqual(library.customParts, parts)
  assert.notEqual(library.customParts[0], parts[0])
})

test('commander save snapshots are cloneable with reactive custom filters in every inline field', () => {
  const part = { prefix: 'Near ', iconName: 'target', postfix: '' }
  const token = { type: 'filter', filterId: 'custom', label: 'Custom', iconName: null, customParts: [part] }
  const mode = reactive({
    orders: ['Custom'], supportOrders: ['Custom'], strategyDecisions: ['Custom'],
    redTargetFilters: ['custom'], yellowTargetFilters: [], blueTargetFilters: [],
    emplacementTargetFilters: [], artilleryTargetFilters: [], bspCardTargetFilters: [],
    inlineText: { orders: [token], supportOrders: [token], strategyDecisions: [[token], null] },
  })
  const snapshot = snapshotCommanderMode(mode)
  assert.deepEqual(structuredClone(snapshot), snapshot)
  mode.inlineText.orders[0].customParts[0].prefix = 'Changed'
  assert.equal(snapshot.inlineText.orders[0].customParts[0].prefix, 'Near ')
  assert.equal(snapshot.inlineText.supportOrders[0].customParts[0].prefix, 'Near ')
  assert.equal(snapshot.inlineText.strategyDecisions[0][0].customParts[0].prefix, 'Near ')
})

test('commander custom filter groups and inline chains survive a repository save and reload', async () => {
  const stores = new Map([
    ['decks', new Map([['deck', { id: 'deck', workspaceCommanderCardId: 'commander' }]])],
    ['commanderCards', new Map()],
    ['commanderModes', new Map()],
    ['portraits', new Map()],
  ])
  const request = (value) => {
    const result = { result: value }
    queueMicrotask(() => result.onsuccess?.())
    return result
  }
  const db = {
    close() {},
    transaction() {
      const tx = {
        objectStore(name) {
          const records = stores.get(name)
          return {
            put(record) { records.set(record.id, structuredClone(record)) },
            get(id) { return request(structuredClone(records.get(id))) },
            index() { return { get: (id) => request(structuredClone([...records.values()].find((item) => item.commanderCardId === id))) } },
          }
        },
      }
      setTimeout(() => tx.oncomplete?.(), 0)
      return tx
    },
  }
  const original = globalThis.indexedDB
  globalThis.indexedDB = { open: () => request(db) }
  try {
    const token = { type: 'filter', filterId: 'custom', label: 'Custom', iconName: null, customParts: [{ prefix: 'Near ', iconName: 'target', postfix: ' units' }] }
    const mode = reactive({
      id: 'mode', commanderCardId: 'commander', mode: 'A', createdAt: 'today', updatedAt: 'today',
      orders: ['Custom'], supportOrders: [], strategyDecisions: [],
      redTargetFilters: ['custom'], yellowTargetFilters: [], blueTargetFilters: [],
      emplacementTargetFilters: [], artilleryTargetFilters: [], bspCardTargetFilters: [],
      inlineText: { orders: [token] },
    })
    const commander = { id: 'commander', type: 'commander', name: 'Test', faction: '', createdAt: 'today', updatedAt: 'today' }
    await commanderRepository.saveDeckCommander({ commander, mode: snapshotCommanderMode(mode) })
    const loaded = await commanderRepository.getOrCreateDeckCommander('deck')
    assert.deepEqual(loaded.mode.redTargetFilters, ['custom'])
    assert.deepEqual(loaded.mode.inlineText.orders[0].customParts, token.customParts)
  } finally {
    if (original === undefined) delete globalThis.indexedDB
    else globalThis.indexedDB = original
  }
})
