import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let createOrderCardDraft
let validateOrderCard
let buildDeckPrintPages
let DeckPrint
let OrderCardTemplate

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ createOrderCardDraft, validateOrderCard } = await server.ssrLoadModule('/src/application/orderCards.ts'))
  ;({ buildDeckPrintPages } = await server.ssrLoadModule('/src/application/deckPrint.ts'))
  ;({ default: DeckPrint } = await server.ssrLoadModule('/src/ui/organisms/DeckPrint.vue'))
  ;({ default: OrderCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/OrderCardTemplate.vue'))
})

after(async () => {
  await server?.close()
})

function draft() {
  let nextId = 0
  return createOrderCardDraft('deck-1', 17, () => `id-${++nextId}`, '2026-01-01T00:00:00.000Z')
}

test('Order Card drafts include a phase, landscape-ready content, and a named range filter', () => {
  const card = draft()
  assert.equal(card.type, 'order')
  assert.equal(card.orderNumber, 17)
  assert.equal(card.phase, 'both')
  assert.equal(card.name, 'New Order')
  assert.equal(card.filters.length, 1)
  assert.deepEqual(card.filters[0], {
    id: 'id-2',
    name: 'Filter 1',
    condition: null,
    rangeBracket: 'short',
    targetFilterIds: [],
    movementFilterIds: [],
  })
  assert.deepEqual(validateOrderCard(card).filters[0].movementFilterIds, [])
  assert.deepEqual(validateOrderCard(card).filters[0].targetFilterIds, [])
})

test('Order Card validation rejects invalid numbers, phases, excess filters, and duplicate movement references', () => {
  const card = draft()
  assert.throws(() => validateOrderCard({ ...card, orderNumber: 1000 }), /between 000 and 999/i)
  assert.throws(() => validateOrderCard({ ...card, phase: 'support' }), /phase is invalid/i)
  assert.throws(() => validateOrderCard({
    ...card,
    filters: Array.from({ length: 5 }, (_, index) => ({ ...card.filters[0], id: `filter-${index}` })),
  }), /between one and 4 filters/i)
  assert.throws(() => validateOrderCard({
    ...card,
    filters: [{ ...card.filters[0], movementFilterIds: ['movement-1', 'movement-1'] }],
  }), /unique, non-empty IDs/i)
  assert.throws(() => validateOrderCard({
    ...card,
    filters: [{ ...card.filters[0], movementFilterIds: ['movement-1', 'movement-2', 'movement-3', 'movement-4', 'movement-5'] }],
  }), /at most 4 action filters/i)
  assert.throws(() => validateOrderCard({
    ...card,
    filters: [{ ...card.filters[0], targetFilterIds: ['target-1', 'target-2', 'target-3'] }],
  }), /at most 2 target filters/i)
})

test('the editable Order Card matches Action Card sizing and fills the filter column', async () => {
  const html = await renderToString(createSSRApp(OrderCardTemplate, {
    card: draft(),
    filters: [],
    selectedFilter: null,
  }))
  assert.match(html, /lg:grid-cols-\[minmax\(12rem,0\.75fr\)_minmax\(0,1\.75fr\)\]/)
  assert.match(html, /Movement filters/)
  assert.match(html, /Combat filters/)
  assert.match(html, /aria-label="Order Card flavor text"/)
  assert.match(html, /Drag and drop movement or combat filters here/)
  assert.match(html, /aria-label="Order Card front" class="[^"]*max-w-2xl/)
  assert.match(html, /aria-label="Order Card name"[^>]*class="[^"]*text-4xl!/)
  assert.match(html, /aria-label="Order number"[^>]*class="[^"]*w-30[^"]*text-5xl!/)
  assert.match(html, /class="grid min-h-0 flex-1 auto-rows-fr grid-cols-\[2fr_1fr\] gap-2"/)
  assert.match(html, /aria-label="Order Card flavor text" class="[^"]*row-span-full/)
  assert.match(html, /<fieldset[^>]*class="[^"]*min-h-0[^"]*overflow-y-auto/)
  assert.doesNotMatch(html, /aria-label="Order Card filters"|>Filters<\/h3>|Add Order Card filter/)
  assert.doesNotMatch(html, /aria-label="(?:Move|Remove) Filter 1 filter/)
})

test('existing Order Cards with multiple filters remain editable and printable', async () => {
  const card = draft()
  card.filters.push({ ...card.filters[0], id: 'legacy-filter', name: 'Legacy Filter' })
  for (const printSide of [undefined, 'front']) {
    const html = await renderToString(createSSRApp(OrderCardTemplate, {
      card, filters: [], selectedFilter: null, printSide,
    }))
    assert.match(html, /aria-label="Order Card filter 1 name"/)
    assert.match(html, /aria-label="Order Card filter 2 name"/)
    assert.doesNotMatch(html, /Add Order Card filter/)
    if (!printSide) assert.match(html, /aria-label="Remove Legacy Filter filter"/)
  }
})

test('the movement filter drop zone fills the remaining filter section', async () => {
  for (const printSide of [undefined, 'front']) {
    const html = await renderToString(createSSRApp(OrderCardTemplate, {
      card: draft(), filters: [], selectedFilter: null, printSide,
    }))
    assert.match(html, /<fieldset[^>]*class="[^"]*\bflex\b[^"]*flex-col/)
    assert.match(html, /<section class="[^"]*\bflex-1\b[^"]*" aria-label="Filter 1 filters"/)
    assert.doesNotMatch(html, /<section class="[^"]*\bflex-1\b[^"]*" aria-label="Filter 1 target filters"/)
  }
})

test('Order Card targets accept both filter types while the lower group follows the phase', async () => {
  const movement = { id: 'walk', type: 'movement', label: 'Walk' }
  const combat = { id: 'armor', type: 'combat', label: 'Armor' }
  const props = { card: { ...draft(), phase: 'movement' }, filters: [movement, combat], selectedFilter: null }
  const emitted = []
  let editor
  await renderToString(createSSRApp({
    setup() {
      editor = OrderCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
      return () => h('div')
    },
  }))
  const movementField = props.card.filters[0].id
  const targetField = `target:${movementField}`
  const applyUpdate = () => {
    props.card = emitted.findLast(([event]) => event === 'update')[1]
    emitted.length = 0
  }
  editor.dropFilter(targetField, 0, JSON.stringify({ kind: 'library', filterId: combat.id }))
  applyUpdate()
  editor.dropFilter(movementField, 0, JSON.stringify({ kind: 'library', filterId: combat.id }))
  assert.ok(emitted.some(([event, message]) => event === 'error' && /movement/i.test(message)))
  assert.equal(emitted.some(([event]) => event === 'update'), false)
  emitted.length = 0
  editor.dropFilter(movementField, 0, JSON.stringify({ kind: 'card', field: targetField, index: 0, value: combat.id }))
  assert.ok(emitted.some(([event, message]) => event === 'error' && /movement/i.test(message)))
  assert.equal(emitted.some(([event]) => event === 'update'), false)
  emitted.length = 0
  editor.dropFilter(targetField, 1, JSON.stringify({ kind: 'library', filterId: movement.id }))
  applyUpdate()
  editor.moveMovementFilter(targetField, 1, 0)
  applyUpdate()
  assert.deepEqual(props.card.filters[0].targetFilterIds, ['walk', 'armor'])
  editor.dropFilter(targetField, 2, JSON.stringify({ kind: 'library', filterId: combat.id }))
  assert.ok(emitted.some(([event, message]) => event === 'error' && /at most 2 filters/i.test(message)))
  assert.equal(emitted.some(([event]) => event === 'update'), false)
  emitted.length = 0
  editor.removeMovementFilter(targetField, 1)
  applyUpdate()
  editor.dropFilter(targetField, 1, JSON.stringify({ kind: 'library', filterId: combat.id }))
  applyUpdate()
  assert.deepEqual(props.card.filters[0].targetFilterIds, ['walk', 'armor'])
})

test('Order Card lower filter group accepts the types matching its phase', async () => {
  const filters = [{ id: 'walk', type: 'movement', label: 'Walk' }, { id: 'armor', type: 'combat', label: 'Armor' }]
  for (const [phase, accepted] of [['movement', ['walk']], ['combat', ['armor']], ['both', ['walk', 'armor']]]) {
    const props = { card: { ...draft(), phase }, filters, selectedFilter: null }
    props.card.filters[0].targetFilterIds = filters.map(({ id }) => id)
    const html = await renderToString(createSSRApp(OrderCardTemplate, props))
    const label = phase === 'both' ? 'movement or combat' : phase
    assert.ok(html.includes(`Drag and drop ${label} filters here`))
    const emitted = []
    let editor
    await renderToString(createSSRApp({
      setup() {
        editor = OrderCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
        return () => h('div')
      },
    }))
    for (const [index, { id }] of filters.entries()) {
      emitted.length = 0
      editor.dropFilter(props.card.filters[0].id, 0, JSON.stringify({ kind: 'library', filterId: id }))
      assert.equal(emitted.some(([event]) => event === 'update'), accepted.includes(id), `${phase} ${id}`)
      emitted.length = 0
      editor.dropFilter(props.card.filters[0].id, 0, JSON.stringify({
        kind: 'card', field: `target:${props.card.filters[0].id}`, index, value: id,
      }))
      assert.equal(emitted.some(([event]) => event === 'update'), accepted.includes(id), `${phase} moving ${id}`)
    }
  }
})

test('Order Card print pages pair each front and back side by side, four pairs per page', async () => {
  const cards = Array.from({ length: 5 }, (_, index) => ({
    ...draft(),
    id: `order-${index}`,
    orderNumber: index,
    name: `Order ${index}`,
  }))
  const pages = buildDeckPrintPages([], [], cards)
  assert.deepEqual(pages.map((page) => [page.kind, page.cards.length]), [
    ['order', 4], ['order', 1],
  ])
  assert.deepEqual(buildDeckPrintPages([], [], []).filter((page) => page.kind === 'order'), [])
  assert.deepEqual(buildDeckPrintPages([], [], cards.slice(0, 4)).map((page) => page.cards.length), [4])
  assert.deepEqual(pages.flatMap((page) => page.cards.map((card) => card.id)), cards.map((card) => card.id))

  const html = await renderToString(createSSRApp(DeckPrint, { pages, filters: [], portraits: {} }))
  assert.equal((html.match(/aria-label="Order Card front"/g) ?? []).length, 5)
  assert.equal((html.match(/aria-label="Order Card back"/g) ?? []).length, 5)
  assert.equal((html.match(/>Action Card<\/article>/g) ?? []).length, 5)
  assert.equal((html.match(/class="deck-print-orders"/g) ?? []).length, 2)
  for (const row of [1, 2, 3, 4]) {
    assert.match(html, new RegExp(`class="deck-print-order" style="grid-column:1;grid-row:${row};"[^>]*>.*?aria-label="Order Card front"`))
    assert.match(html, new RegExp(`class="deck-print-order" style="grid-column:2;grid-row:${row};"[^>]*>.*?aria-label="Order Card back"`))
  }
  assert.match(html, /class="deck-print-orders"/)
  assert.match(html, /aspect-\[7\/5\]/)
  assert.doesNotMatch(html, /Available filters/)
})
