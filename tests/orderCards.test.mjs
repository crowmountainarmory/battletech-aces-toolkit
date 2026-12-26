import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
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
  }), /at most 4 movement filters/i)
  assert.throws(() => validateOrderCard({
    ...card,
    filters: [{ ...card.filters[0], targetFilterIds: ['target-1', 'target-2', 'target-3'] }],
  }), /at most 2 target filters/i)
})

test('the editable Order Card keeps the palette at left and presents inline flavor text beside filters', async () => {
  const html = await renderToString(createSSRApp(OrderCardTemplate, {
    card: draft(),
    filters: [],
    selectedFilter: null,
  }))
  assert.match(html, /xl:grid-cols-\[minmax\(12rem,0\.8fr\)_minmax\(0,1\.3fr\)\]/)
  assert.match(html, /Movement filters/)
  assert.match(html, /Combat filters/)
  assert.match(html, /aria-label="Order Card flavor text"/)
  assert.match(html, /aria-label="Order Card filter 1 range bracket"/)
  assert.match(html, /Drop movement filters here/)
  assert.match(html, /aspect-\[7\/5\]/)
  assert.match(html, /group-hover:opacity-100/)
})

test('Order Card print pages paginate eight landscape cards and generate a matching Action Card reverse sheet', async () => {
  const cards = Array.from({ length: 4 }, (_, index) => ({
    ...draft(),
    id: `order-${index}`,
    orderNumber: index,
    name: `Order ${index}`,
  }))
  const pages = buildDeckPrintPages([], [], cards)
  assert.deepEqual(pages.map((page) => [page.kind, page.side, page.cards.length]), [
    ['order', 'front', 4], ['order', 'back', 4],
  ])

  const html = await renderToString(createSSRApp(DeckPrint, { pages, filters: [], portraits: {} }))
  assert.equal((html.match(/aria-label="Order Card front"/g) ?? []).length, 4)
  assert.equal((html.match(/aria-label="Order Card back"/g) ?? []).length, 4)
  assert.equal((html.match(/>Action Card<\/article>/g) ?? []).length, 4)
  assert.match(html, /class="deck-print-orders"/)
  assert.match(html, /aspect-\[7\/5\]/)
  assert.doesNotMatch(html, /Available filters/)
})
