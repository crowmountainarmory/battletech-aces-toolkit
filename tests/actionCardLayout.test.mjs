import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let ActionCardTemplate
let ActionCardDeckTray
let DeckTray
let createActionCardDraft

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ default: ActionCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/ActionCardTemplate.vue'))
  ;({ default: ActionCardDeckTray } = await server.ssrLoadModule('/src/ui/organisms/ActionCardDeckTray.vue'))
  ;({ default: DeckTray } = await server.ssrLoadModule('/src/ui/organisms/DeckTray.vue'))
  ;({ createActionCardDraft } = await server.ssrLoadModule('/src/application/actionCards.ts'))
})

test('Action Card tray counts cards and groups movement previews by role', async () => {
  const first = draft()
  first.movementCard.defaultOrderNumber = 12
  first.movementFilters[0].targetFilterIds = ['armor']
  first.movementFilterActions[first.movementFilters[0].id] = ['walk']
  const second = draft()
  second.actionCard.id = 'second'
  second.actionCard.role = ' bRaWlEr '
  const third = draft()
  third.actionCard.id = 'third'
  third.actionCard.role = 'Striker'
  const props = { cards: [first, second, third], filters, currentId: first.actionCard.id, currentSaved: true, busy: false }
  const html = await renderToString(createSSRApp(ActionCardDeckTray, props))
  assert.match(html, /Action cards.*>3<\/span>/)
  let tray
  await renderToString(createSSRApp({
    setup() {
      tray = ActionCardDeckTray.setup(props, { emit() {}, expose() {} })
      return () => h('div')
    },
  }))
  assert.deepEqual(tray.groups.value.map(group => group.cards.map(card => card.actionCard.id)), [['id-1', 'second'], ['third']])
  assert.equal(tray.filterLabel('walk'), 'Walking')
  assert.equal(tray.orderNumber(first), '012')
})

test('same-role Movement previews overlap while remaining individually selectable', async () => {
  const first = draft()
  const second = draft()
  second.actionCard.id = 'second'
  second.movementCard.defaultOrderNumber = 2
  const setup = DeckTray.setup
  DeckTray.setup = (props, context) => {
    const state = setup(props, context)
    state.expanded.value = true
    return state
  }
  let html
  try {
    html = await renderToString(createSSRApp(ActionCardDeckTray, {
      cards: [first, second], filters, currentId: first.actionCard.id, currentSaved: true, busy: false,
    }))
  } finally {
    DeckTray.setup = setup
  }

  assert.equal((html.match(/aria-label="Open Brawler Movement \d{3} in workspace"/g) ?? []).length, 2)
  assert.equal((html.match(/-mt-\[5\.5rem\]/g) ?? []).length, 1)
  assert.match(html, /aria-label="Move Brawler Movement 001 down"/)
  assert.match(html, /aria-label="Remove Brawler Movement 002 from deck"/)
})

after(async () => {
  await server?.close()
})

function draft() {
  let nextId = 0
  return createActionCardDraft('Brawler', () => `id-${++nextId}`, '2026-01-01T00:00:00.000Z')
}

const filters = [{
  id: 'armor',
  type: 'combat',
  key: 'highest-armor',
  label: 'Highest Armor',
  description: null,
  iconName: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}, {
  id: 'walk',
  type: 'movement',
  key: 'walk',
  label: 'Walking',
  description: null,
  iconName: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}]

test('Action Card editor stacks exact landscape movement/combat faces and uses shared filter zones', async () => {
  const details = draft()
  details.movementFilterActions[details.movementFilters[0].id] = ['in-range']
  const html = await renderToString(createSSRApp(ActionCardTemplate, { details, filters, selectedFilter: null }))

  assert.match(html, /aria-label="Movement side"/)
  assert.match(html, /aria-label="Combat side"/)
  assert.match(html, /from-\[#8b5e3c\] to-\[#49301f\]/)
  assert.match(html, /from-\[#7f1d1d\] to-\[#2a0f12\]/)
  assert.match(html, /aspect-\[7\/5\]/)
  assert.match(html, /class="action-card-face aspect-\[7\/5\] flex w-full max-w-4xl flex-col/)
  assert.match(html, /class="flex min-h-0 min-w-0 flex-1 flex-nowrap gap-2"/)
  assert.equal((html.match(/class="movement-filter-card relative flex min-h-0 min-w-0 flex-1"/g) ?? []).length, 3)
  assert.ok(html.indexOf('aria-label="Movement side"') < html.indexOf('aria-label="Combat side"'))
  assert.equal((html.match(/aria-label="Movement filter \d+ name"/g) ?? []).length, 3)
  assert.equal((html.match(/aria-label="Movement side role"/g) ?? []).length, 1)
  assert.equal((html.match(/aria-label="Combat side role"/g) ?? []).length, 1)
  assert.ok(html.indexOf('aria-label="Movement side role"') < html.indexOf('>Movement</p>'))
  assert.ok(html.indexOf('aria-label="Combat side role"') < html.indexOf('>Combat</p>'))
  for (const side of ['Movement', 'Combat']) {
    assert.match(html, new RegExp(`<input[^>]*aria-label="${side} side role"[^>]*class="[^"]*!text-\\[2rem\\]`))
    assert.match(html, new RegExp(`<p class="[^"]*pl-8[^"]*"[^>]*>${side}</p>`))
  }
  assert.equal((html.match(/aria-label="(?:Movement|Combat) order number"/g) ?? []).length, 2)
  assert.equal((html.match(/value="001"/g) ?? []).length, 2)
  assert.equal((html.match(/!text-5xl/g) ?? []).length, 2)
  assert.equal((html.match(/w-\[7\.5rem\]/g) ?? []).length, 2)
  assert.doesNotMatch(html, />1–4 filters<\/span>/)
  assert.equal((html.match(/value="Brawler"/g) ?? []).length, 2)
  assert.doesNotMatch(html, /Action Card role/)
  assert.equal((html.match(/aria-label="(?:aggressive|balanced|cautious|Combat filter) filters"/g) ?? []).length, 4)
  assert.equal((html.match(/aria-label="(?:aggressive|balanced|cautious) target filters"/g) ?? []).length, 3)
  assert.doesNotMatch(html, />Ground<\/option>/)
  assert.doesNotMatch(html, /<h4[^>]*>(?:aggressive|balanced|cautious)<\/h4>/)
  assert.equal((html.match(/bg-\[#e6c9a5\]/g) ?? []).length, 6)
  assert.doesNotMatch(html, />Target filter<\/h4>/)
  assert.match(html, /flex min-h-0 flex-1 flex-col/)
  assert.match(html, /bg-white\/35 text-black/)
  assert.equal((html.match(/placeholder="Movement filter name"/g) ?? []).length, 3)
  assert.equal((html.match(/role="textbox"[^>]*aria-label="(?:aggressive|balanced|cautious) condition"/g) ?? []).length, 3)
  assert.equal((html.match(/aria-placeholder="Add condition"/g) ?? []).length, 3)
  assert.doesNotMatch(html, />Condition<\/span>/)
  assert.doesNotMatch(html, /placeholder="Filter label"/)
  assert.doesNotMatch(html, />Label\s*<input/)
  assert.match(html, /bg-\[#202020\]/)
  assert.match(html, /text-center/)
  assert.match(html, /uppercase/)
  assert.match(html, /movement-filter-card/)
  assert.match(html, /data-filter-controls/)
  assert.match(html, /data-filter-controls[^>]*class="[^"]*absolute -top-7 -right-2/)
  assert.doesNotMatch(html, /data-filter-controls[^>]*class="[^"]*self-end/)
  assert.ok(html.indexOf('data-filter-controls') < html.indexOf('aria-label="aggressive condition"'))
  assert.doesNotMatch(html, /<legend[^>]*>Movement filter \d+<\/legend>/)
  assert.doesNotMatch(html, /<label[^>]*>Profile/)
  for (const profile of ['aggressive', 'balanced', 'cautious']) {
    assert.match(html, new RegExp(`aria-label="${profile} filters"`))
    assert.ok(html.indexOf(`aria-label="${profile} condition"`) < html.indexOf(`aria-label="${profile} filters"`))
  }
  assert.match(html, /aria-label="Move aggressive filter left"/)
  assert.match(html, /aria-label="Move aggressive filter right"/)
  assert.match(html, /aria-label="Remove aggressive filter"/)
  assert.doesNotMatch(html, /aria-label="Remove movement filter \d+"/)
  const disabledButton = label => new RegExp(`<button(?=[^>]*disabled)(?=[^>]*aria-label="${label}")[^>]*>`)
  assert.match(html, disabledButton('Move aggressive filter left'))
  assert.match(html, disabledButton('Move cautious filter right'))
  assert.match(html, /aria-label="Available filters"/)
  assert.match(html, /Combat filter filters/)
  assert.match(html, /Highest Armor/)
  assert.doesNotMatch(html, /Walking/)
  assert.match(html, /role="tablist" aria-label="Action Card filter type"/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>Movement filters/)
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Combat filters/)
  assert.match(html, /role="tabpanel"[^>]*aria-labelledby="[^"]+-combat-tab"/)
  assert.match(html, /aria-label="Add Overheat item"/)
})

test('Movement and Combat order numbers render independently', async () => {
  const details = draft()
  details.movementCard.defaultOrderNumber = 12
  details.combatCard.defaultOrderNumber = 7
  const html = await renderToString(createSSRApp(ActionCardTemplate, { details, filters, selectedFilter: null }))

  assert.match(html, /value="012" aria-label="Movement order number"/)
  assert.match(html, /value="007" aria-label="Combat order number"/)
})

test('combat filter occupies the left half above the bottom overheat section', async () => {
  const html = await renderToString(createSSRApp(ActionCardTemplate, { details: draft(), filters, selectedFilter: null }))
  const combat = html.slice(html.indexOf('<article aria-label="Combat side"'))

  assert.match(combat, /<article aria-label="Combat side" class="[^"]*flex[^"]*flex-col/)
  assert.match(combat, /<div class="grid min-h-0 flex-1 grid-cols-2 gap-3"[^>]*><section[^>]*aria-label="Combat filter filters"/)
  assert.match(combat, /<div class="mt-3 shrink-0 rounded-xl[^"]*"[^>]*><section[^>]*><div[^>]*><h4[^>]*>Overheat<\/h4>/)
})

test('target filter zones use light styling without a heading and retain add controls', async () => {
  const details = draft()
  details.movementFilters[0].targetFilterIds = ['armor']
  const html = await renderToString(createSSRApp(ActionCardTemplate, { details, filters, selectedFilter: filters[1] }))

  assert.match(html, /<section class="[^"]*bg-\[#e6c9a5\][^"]*" aria-label="aggressive target filters"/)
  assert.doesNotMatch(html, />Target filter<\/h4>/)
  assert.match(html, /aria-label="Add selected filter to aggressive target"/)
  assert.match(html, /bg-white\/35 text-black/)
})

test('movement target zones accept movement filters and reject combat filters', async () => {
  const second = { ...filters[1], id: 'walk-2' }
  const third = { ...filters[1], id: 'walk-3' }
  const props = { details: draft(), filters: [...filters, second, third], selectedFilter: filters[1] }
  const emitted = []
  let editor
  await renderToString(createSSRApp({
    setup() {
      editor = ActionCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
      return () => h('div')
    },
  }))

  const target = `target:${props.details.movementFilters[0].id}`
  editor.addSelectedFilter(target)
  props.details = emitted.find(([event]) => event === 'update')[1]
  assert.deepEqual(props.details.movementFilters[0].targetFilterIds, ['walk'])
  assert.deepEqual(editor.groupItems(target), ['walk'])

  emitted.length = 0
  editor.dropFilter(target, 0, JSON.stringify({ kind: 'library', filterId: 'armor' }))
  assert.match(emitted[0][1], /only movement filters/i)
  assert.deepEqual(props.details.movementFilters[0].targetFilterIds, ['walk'])

  emitted.length = 0
  editor.removeFilter(target, 0)
  props.details = emitted.find(([event]) => event === 'update')[1]
  assert.deepEqual(props.details.movementFilters[0].targetFilterIds, [])

  emitted.length = 0
  editor.dropFilter(target, 0, JSON.stringify({ kind: 'library', filterId: 'walk' }))
  props.details = emitted.find(([event]) => event === 'update')[1]
  assert.deepEqual(props.details.movementFilters[0].targetFilterIds, ['walk'])
  emitted.length = 0
  editor.dropFilter(target, 1, JSON.stringify({ kind: 'library', filterId: 'walk-2' }))
  props.details = emitted.find(([event]) => event === 'update')[1]
  assert.deepEqual(props.details.movementFilters[0].targetFilterIds, ['walk', 'walk-2'])
  emitted.length = 0
  editor.dropFilter(target, 2, JSON.stringify({ kind: 'library', filterId: 'walk-3' }))
  assert.equal(emitted.some(([event]) => event === 'update'), false)
  assert.ok(emitted.some(([event]) => event === 'error'))
  emitted.length = 0
  editor.moveFilter(target, 1, 0)
  assert.deepEqual(emitted.find(([event]) => event === 'update')[1].movementFilters[0].targetFilterIds, ['walk-2', 'walk'])
})

test('legacy combat targets can be reordered but not moved to a different movement group', async () => {
  const details = draft()
  details.movementFilters[0].targetFilterIds = ['armor', 'walk']
  const props = { details, filters, selectedFilter: null }
  const emitted = []
  let editor
  await renderToString(createSSRApp({
    setup() {
      editor = ActionCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
      return () => h('div')
    },
  }))
  const target = `target:${details.movementFilters[0].id}`
  editor.dropFilter(target, 2, JSON.stringify({ kind: 'card', field: target, index: 0, value: 'armor' }))
  assert.deepEqual(emitted.find(([event]) => event === 'update')[1].movementFilters[0].targetFilterIds, ['walk', 'armor'])
  emitted.length = 0
  editor.dropFilter(details.movementFilters[1].id, 0, JSON.stringify({ kind: 'card', field: target, index: 0, value: 'armor' }))
  assert.match(emitted[0][1], /only movement filters/i)
})

test('moving an action into a full movement target group respects the two-filter limit', async () => {
  const details = draft()
  details.movementFilters[0].targetFilterIds = ['walk', 'walk-2']
  details.movementFilterActions[details.movementFilters[1].id] = ['walk-3']
  const props = { details, filters: [...filters, { ...filters[1], id: 'walk-2' }, { ...filters[1], id: 'walk-3' }], selectedFilter: null }
  const emitted = []
  let editor
  await renderToString(createSSRApp({
    setup() {
      editor = ActionCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
      return () => h('div')
    },
  }))
  const source = details.movementFilters[1].id
  editor.dropFilter(`target:${details.movementFilters[0].id}`, 2, JSON.stringify({ kind: 'card', field: source, index: 0, value: 'walk-3' }))
  assert.match(emitted[0][1], /at most 2 filters/i)
  assert.equal(emitted.some(([event]) => event === 'update'), false)
})

test('combat group accepts up to five combat filters, reorders and removes them', async () => {
  const extra = [2, 3, 4, 5, 6].map((number) => ({ ...filters[0], id: `armor-${number}` }))
  const props = { details: draft(), filters: [...filters, ...extra], selectedFilter: filters[0] }
  const emitted = []
  let editor
  await renderToString(createSSRApp({
    setup() {
      editor = ActionCardTemplate.setup(props, { emit: (...args) => emitted.push(args), expose() {} })
      return () => h('div')
    },
  }))
  const field = props.details.combatCard.id
  const lastUpdate = () => emitted.filter(([event]) => event === 'update').at(-1)[1]
  editor.addSelectedFilter(field)
  props.details = lastUpdate()
  for (const [index, extraFilter] of extra.slice(0, 4).entries()) {
    editor.dropFilter(field, index + 1, JSON.stringify({ kind: 'library', filterId: extraFilter.id }))
    props.details = lastUpdate()
  }
  assert.deepEqual(props.details.combatFilterIds, ['armor', 'armor-2', 'armor-3', 'armor-4', 'armor-5'])

  emitted.length = 0
  editor.dropFilter(field, 5, JSON.stringify({ kind: 'library', filterId: 'armor-6' }))
  assert.equal(emitted.some(([event]) => event === 'update'), false)
  assert.match(emitted.find(([event]) => event === 'error')[1], /at most 5 filters/i)

  emitted.length = 0
  editor.moveFilter(field, 4, 0)
  props.details = lastUpdate()
  assert.deepEqual(props.details.combatFilterIds, ['armor-5', 'armor', 'armor-2', 'armor-3', 'armor-4'])
  emitted.length = 0
  editor.removeFilter(field, 0)
  assert.deepEqual(lastUpdate().combatFilterIds, ['armor', 'armor-2', 'armor-3', 'armor-4'])
})

test('combat filter zone shows an add control until five filters are present', async () => {
  const details = draft()
  details.combatFilterIds = ['armor']
  const open = await renderToString(createSSRApp(ActionCardTemplate, { details, filters, selectedFilter: filters[0] }))
  assert.doesNotMatch(open, /<button(?=[^>]*disabled)(?=[^>]*aria-label="Add selected filter to Combat filter")/)
  details.combatFilterIds = ['armor', 'a2', 'a3', 'a4', 'a5']
  const full = await renderToString(createSSRApp(ActionCardTemplate, { details, filters, selectedFilter: filters[0] }))
  assert.match(full, /<button(?=[^>]*disabled)(?=[^>]*aria-label="Add selected filter to Combat filter")/)
  assert.match(full, /title="Maximum of 5 filters"/)
})

test('movement and overheat add controls enforce their four-entry limits', async () => {
  const details = draft()
  const fourthMovementFilter = {
    ...details.movementFilters[0],
    id: 'fourth-filter',
    sortOrder: 3,
  }
  const movementFull = await renderToString(createSSRApp(ActionCardTemplate, {
    details: { ...details, movementFilters: [...details.movementFilters, fourthMovementFilter] },
    filters,
    selectedFilter: null,
  }))
  assert.equal((movementFull.match(/class="movement-filter-card relative flex min-h-0 min-w-0 flex-1"/g) ?? []).length, 4)
  assert.match(movementFull, /class="flex min-h-0 min-w-0 flex-1 flex-nowrap gap-2"/)
  const overheatFull = await renderToString(createSSRApp(ActionCardTemplate, {
    details: {
      ...details,
      combatCard: { ...details.combatCard, overheat: ['one', 'two', 'three', 'four'] },
    },
    filters,
    selectedFilter: null,
  }))
  const disabledButton = label => new RegExp(`<button(?=[^>]*disabled)(?=[^>]*aria-label="${label}")[^>]*>`)

  assert.match(movementFull, disabledButton('Add movement filter'))
  assert.match(overheatFull, disabledButton('Add Overheat item'))
  assert.match(overheatFull, /aria-label="Overheat 4"/)
})
