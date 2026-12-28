import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let buildDeckPrintPages
let DeckPrint
let createActionCardDraft
let overflowingPrintArea
let CommanderDeckTray
let ActionCardDeckTray
let OrderCardDeckTray
let DeckTray

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ buildDeckPrintPages } = await server.ssrLoadModule('/src/application/deckPrint.ts'))
  ;({ default: DeckPrint } = await server.ssrLoadModule('/src/ui/organisms/DeckPrint.vue'))
  ;({ createActionCardDraft } = await server.ssrLoadModule('/src/application/actionCards.ts'))
  ;({ overflowingPrintArea } = await server.ssrLoadModule('/src/ui/printOverflow.ts'))
  ;({ default: CommanderDeckTray } = await server.ssrLoadModule('/src/ui/organisms/CommanderDeckTray.vue'))
  ;({ default: ActionCardDeckTray } = await server.ssrLoadModule('/src/ui/organisms/ActionCardDeckTray.vue'))
  ;({ default: OrderCardDeckTray } = await server.ssrLoadModule('/src/ui/organisms/OrderCardDeckTray.vue'))
  ;({ default: DeckTray } = await server.ssrLoadModule('/src/ui/organisms/DeckTray.vue'))
})

after(async () => {
  await server?.close()
})

function action(role, id) {
  let next = 0
  const card = createActionCardDraft(role, () => `${id}-${++next}`, '2026-01-01T00:00:00.000Z')
  return card
}

function commander() {
  const timestamp = '2026-01-01T00:00:00.000Z'
  return {
    commander: { id: 'commander', type: 'commander', name: 'Test Commander', faction: 'Test Faction', createdAt: timestamp, updatedAt: timestamp },
    mode: {
      id: 'mode', commanderCardId: 'commander', mode: 'A', orders: ['Advance'],
      redTargetFilters: [], yellowTargetFilters: [], blueTargetFilters: [], supportOrders: ['Support'],
      emplacementTargetFilters: [], artilleryTargetFilters: [], bspCardTargetFilters: [], strategyDecisions: ['Hold'],
      createdAt: timestamp, updatedAt: timestamp,
    },
  }
}

test('print pages preserve every saved card, group roles and paginate without mixing them', () => {
  const commanders = Array.from({ length: 4 }, (_, index) => ({ commander: { id: `c${index}` } }))
  const actions = [
    action('Brawler', 'a'), action('Striker', 'b'), action(' brawler ', 'c'),
    action('Brawler', 'd'), action('Brawler', 'e'), action('Brawler', 'f'),
  ]
  const pages = buildDeckPrintPages(commanders, actions)
  assert.deepEqual(pages.map(page => [page.kind, page.cards.length]), [
    ['commander', 3], ['commander', 1], ['action', 4], ['action', 1], ['action', 1],
  ])
  assert.deepEqual(pages.slice(2).map(page => page.role), ['Brawler', 'Brawler', 'Striker'])
  assert.deepEqual(pages.slice(2).flatMap(page => page.cards.map(card => card.actionCard.id)), ['a-1', 'c-1', 'd-1', 'e-1', 'f-1', 'b-1'])
  assert.deepEqual(buildDeckPrintPages([], []), [])
})

test('print output includes both commander faces and their distinct content', async () => {
  const html = await renderToString(createSSRApp(DeckPrint, {
    pages: buildDeckPrintPages([commander()], []), filters: [], portraits: {},
  }))
  assert.equal((html.match(/aria-label="Commander card front"/g) ?? []).length, 1)
  assert.equal((html.match(/aria-label="Commander card back"/g) ?? []).length, 1)
  assert.equal((html.match(/value="Test Commander"/g) ?? []).length, 2)
  assert.match(html, /aria-label="Orders"/)
  assert.match(html, /aria-label="Support orders"/)
})

test('print output contains both faces of each saved Action Card without editor controls', async () => {
  const details = action('Brawler', 'a')
  details.combatCard.defaultOrderNumber = 7
  const html = await renderToString(createSSRApp(DeckPrint, {
    pages: buildDeckPrintPages([], [details]), filters: [], portraits: {},
  }))
  assert.equal((html.match(/aria-label="Movement side"/g) ?? []).length, 1)
  assert.equal((html.match(/aria-label="Combat side"/g) ?? []).length, 1)
  assert.match(html, /value="001" aria-label="Movement order number"/)
  assert.match(html, /value="007" aria-label="Combat order number"/)
  assert.doesNotMatch(html, /Available filters/)
})

test('Action Card print gradients use a separate layer without overriding solid backgrounds', async () => {
  const component = await readFile(new URL('../src/ui/organisms/DeckPrint.vue', import.meta.url), 'utf8')
  const printCell = component.match(/\.deck-print-action\s*\{([^}]+)\}/)?.[1]
  const gradientFace = component.match(/\.deck-print-root \.action-card-face\.bg-gradient-to-b\s*\{([^}]+)\}/)?.[1]
  const gradientLayer = component.match(/\.deck-print-root \.action-card-face\.bg-gradient-to-b::before\s*\{([^}]+)\}/)?.[1]

  assert.ok(printCell, 'Action Card print cell styles should exist')
  assert.match(printCell, /\bzoom:\s*0\.5\s*;/)
  assert.doesNotMatch(printCell, /\btransform\s*:/)
  assert.ok(gradientFace, 'Gradient faces should have an isolated print layer')
  assert.match(gradientFace, /background-image:\s*none\s*;/)
  assert.match(gradientFace, /isolation:\s*isolate\s*;/)
  assert.ok(gradientLayer, 'The isolated print layer should be present')
  assert.match(gradientLayer, /--tw-gradient-stops:\s*inherit\s*;/)
  assert.match(gradientLayer, /background-image:\s*linear-gradient\(var\(--tw-gradient-stops\)\)/)
  assert.doesNotMatch(component, /\.action-card-face\[aria-label="(?:Movement|Combat) side"\]/)
})

test('print preparation reports clipped card content instead of silently omitting it', () => {
  const field = {
    tagName: 'DIV', clientWidth: 100, scrollWidth: 100, clientHeight: 20, scrollHeight: 50,
    getAttribute: () => 'Orders', closest: () => null,
  }
  assert.equal(overflowingPrintArea({ querySelectorAll: () => [field] }), 'Orders')
  field.scrollHeight = 20
  assert.equal(overflowingPrintArea({ querySelectorAll: () => [field] }), null)
})

test('all deck trays expose printing only when the deck has saved cards', async () => {
  for (const component of [CommanderDeckTray, ActionCardDeckTray, OrderCardDeckTray]) {
    const props = { cards: [], filters: [], currentId: '', currentSaved: true, busy: false, portraits: {} }
    const empty = await renderToString(createSSRApp(component, { ...props, canPrint: false }))
    const available = await renderToString(createSSRApp(component, { ...props, canPrint: true }))
    assert.match(empty, /<button[^>]*\sdisabled(?=[\s=>])[^>]*>Print deck \/ Save PDF<\/button>/)
    assert.match(available, /<button(?![^>]*\sdisabled(?:\s|=|>))[^>]*>Print deck \/ Save PDF<\/button>/)
  }
})

test('Order Card tray exposes selection, reordering and removal through the shared tray', async () => {
  const setup = DeckTray.setup
  DeckTray.setup = (props, context) => {
    const state = setup(props, context)
    state.expanded.value = true
    return state
  }
  try {
    const html = await renderToString(createSSRApp(OrderCardDeckTray, {
      cards: [{ id: 'one', name: 'Advance', orderNumber: 4 }, { id: 'two', name: 'Hold', orderNumber: 7 }],
      currentId: 'one', busy: false, canPrint: true,
    }))
    assert.match(html, /aria-label="Open 004 Advance in workspace" aria-pressed="true"/)
    assert.match(html, /aria-label="Move 007 Hold left"/)
    assert.match(html, /aria-label="Remove 007 Hold from deck"/)
    assert.match(html, /aria-expanded="true"/)
  } finally {
    DeckTray.setup = setup
  }
})
