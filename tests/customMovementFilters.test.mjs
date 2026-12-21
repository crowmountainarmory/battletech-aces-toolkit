import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server, createCustomMovementFilter, createCustomFilter, customPartsFromFilter, customPartsToInlineText, inlineTextToCustomParts, RuleFilterItem, TabbedFilterPalette, DeckPrint, createActionCardDraft, resolveActionCardConditionFilter, CustomMovementFilterEditor, ActionCardTemplate, CommanderCardTemplate, resolveInlineFilter
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ createCustomMovementFilter, createCustomFilter, customPartsFromFilter, customPartsToInlineText, inlineTextToCustomParts } = await server.ssrLoadModule('/src/application/customMovementFilters.ts'))
  ;({ default: RuleFilterItem } = await server.ssrLoadModule('/src/ui/atoms/RuleFilterItem.vue'))
  ;({ default: TabbedFilterPalette } = await server.ssrLoadModule('/src/ui/organisms/TabbedFilterPalette.vue'))
  ;({ default: DeckPrint } = await server.ssrLoadModule('/src/ui/organisms/DeckPrint.vue'))
  ;({ default: CustomMovementFilterEditor } = await server.ssrLoadModule('/src/ui/organisms/CustomMovementFilterEditor.vue'))
  ;({ createActionCardDraft, resolveActionCardConditionFilter } = await server.ssrLoadModule('/src/application/actionCards.ts'))
  ;({ default: ActionCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/ActionCardTemplate.vue'))
  ;({ default: CommanderCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/CommanderCardTemplate.vue'))
  ;({ resolveInlineFilter } = await server.ssrLoadModule('/src/application/inlineText.ts'))
})
after(async () => { await server?.close() })

test('creates a movement-only filter with independent ordered icon parts', () => {
  const parts = [
    { prefix: 'Move ', iconName: 'in_range', postfix: ' of ' },
    { prefix: '', iconName: 'target', postfix: ' units' },
  ]
  const filter = createCustomMovementFilter('  My filter  ', parts, 'test-id', 'today')
  assert.equal(filter.type, 'movement')
  assert.equal(filter.label, 'My filter')
  assert.deepEqual(filter.customParts, parts)
  parts[0].prefix = 'changed'
  assert.equal(filter.customParts[0].prefix, 'Move ')
  assert.throws(() => createCustomMovementFilter(' ', parts), /name/i)
  assert.throws(() => createCustomMovementFilter('Name', []), /text or.*icon/i)
  assert.throws(() => createCustomMovementFilter('Name', [{ prefix: '', iconName: 'invalid', postfix: '' }]), /icon/i)
})

test('starting from an existing filter copies its icon and label, or its text when it has no icon', () => {
  const base = { type: 'movement', label: 'In Range', iconName: 'in_range' }
  assert.deepEqual(customPartsFromFilter(base), [{ prefix: '', iconName: 'in_range', postfix: ' In Range' }])
  assert.throws(() => customPartsFromFilter({ ...base, type: 'combat' }), /movement/i)
  assert.deepEqual(customPartsFromFilter({ ...base, iconName: null }), [{ prefix: 'In Range', iconName: null, postfix: '' }])
  assert.deepEqual(customPartsFromFilter({ type: 'combat', label: 'Hit Target\'s Rear', iconName: null }, 'combat'), [{ prefix: 'Hit Target\'s Rear', iconName: null, postfix: '' }])
  assert.throws(() => customPartsFromFilter(base, 'combat'), /combat/i)
})

test('custom filters can be created as combat filters with the same chain rules', () => {
  const parts = [{ prefix: 'Closest to ', iconName: 'target', postfix: ' unit' }]
  const combat = createCustomFilter('combat', ' Closest ', parts, 'c1', 'today')
  assert.equal(combat.type, 'combat')
  assert.equal(combat.key, 'custom-c1')
  assert.equal(combat.label, 'Closest')
  assert.deepEqual(combat.customParts, parts)
  assert.equal(createCustomFilter('combat', 'Text', [{ prefix: 'Hit rear', iconName: null, postfix: '' }]).type, 'combat')
  assert.throws(() => createCustomFilter('combat', ' ', parts), /name/i)
  assert.throws(() => createCustomFilter('combat', 'Blank', [{ prefix: ' ', iconName: null, postfix: '' }]), /text or.*icon/i)
  assert.throws(() => createCustomFilter('other', 'Name', parts), /movement or combat/i)
  assert.equal(createCustomMovementFilter('Move', parts).type, 'movement')
})

test('editable text and dropped icons convert into a chain without losing spaces or order', () => {
  const parts = [
    { prefix: 'Move ', iconName: 'in_range', postfix: ' near ' },
    { prefix: 'the ', iconName: 'target', postfix: ' unit' },
  ]
  const segments = customPartsToInlineText(parts)
  assert.deepEqual(inlineTextToCustomParts(segments), [
    { prefix: 'Move ', iconName: 'in_range', postfix: ' near the ' },
    { prefix: '', iconName: 'target', postfix: ' unit' },
  ])
  assert.deepEqual(inlineTextToCustomParts([{ type: 'text', text: 'No icon' }]), [
    { prefix: 'No icon', iconName: null, postfix: '' },
  ])
  assert.throws(() => inlineTextToCustomParts([{ type: 'text', text: '   ' }]), /text or.*icon/i)
  assert.throws(() => inlineTextToCustomParts([{ type: 'filter', label: 'missing', iconName: null, filterId: null }]), /icon/i)
})

test('text-only custom filters preserve their content when saved, copied, and rendered', async () => {
  const content = '  Stay behind cover  '
  const parts = inlineTextToCustomParts([{ type: 'text', text: content }])
  const filter = createCustomMovementFilter('Cover', parts, 'text-only', 'today')
  assert.deepEqual(filter.customParts, [{ prefix: content, iconName: null, postfix: '' }])
  assert.deepEqual(customPartsToInlineText(customPartsFromFilter(filter)), [{ type: 'text', text: content }])
  assert.deepEqual(inlineTextToCustomParts([{ type: 'filter', label: filter.label, iconName: null, filterId: filter.id, customParts: filter.customParts }]), parts)
  const html = await renderToString(createSSRApp(RuleFilterItem, { item: filter, ruleFilters: true }))
  assert.match(html, /Stay behind cover/)
  assert.doesNotMatch(html, /<img/)
  assert.doesNotMatch(html, /role="img"/)
  assert.throws(() => createCustomMovementFilter('Blank', [{ prefix: ' ', iconName: null, postfix: '' }]), /text or.*icon/i)

  let id = 0
  const card = createActionCardDraft('Brawler', () => String(++id), 'today')
  card.movementFilters[0].targetFilterIds = [filter.id]
  const printed = await renderToString(createSSRApp(DeckPrint, {
    pages: [{ kind: 'action', role: 'Brawler', cards: [card] }], filters: [filter], portraits: {},
  }))
  assert.match(printed, /Stay behind cover/)
})

test('custom filter tray provides a text field and draggable icon choices', async () => {
  const html = await renderToString(createSSRApp(CustomMovementFilterEditor, { type: 'movement', filters: [], save: async () => {} }))
  assert.match(html, /aria-label="Custom filter text"/)
  assert.match(html, /aria-label="Filter icons"/)
  assert.match(html, /draggable="true"/)
  assert.match(html, /aria-label="Insert in range icon"/)
  assert.doesNotMatch(html, /Prefix text/)
})

test('custom filter renders each icon in order with surrounding text', async () => {
  const filter = createCustomMovementFilter('My chain', [
    { prefix: 'Before ', iconName: 'in_range', postfix: ' between ' },
    { prefix: 'then ', iconName: 'target', postfix: ' after' },
  ], 'id', 'today')
  const html = await renderToString(createSSRApp(RuleFilterItem, { item: filter, ruleFilters: true }))
  assert.match(html, /aria-label="My chain"/)
  assert.match(html, /Before .*in_range.* between .*then .*target.* after/)
})

test('custom creation control and tray appear on each enabled tab with matching labels', async () => {
  const props = { filters: [], selectedId: null, allowedTypes: ['movement', 'combat'], allowCustom: true, saveCustom: async () => {} }
  const movement = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, defaultType: 'movement' }))
  assert.match(movement, /Create custom movement filter/)
  assert.doesNotMatch(movement, /Create custom combat filter/)
  const combat = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, defaultType: 'combat' }))
  assert.match(combat, /Create custom combat filter/)
  assert.doesNotMatch(combat, /Create custom movement filter/)
  const disabled = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, allowCustom: false }))
  assert.doesNotMatch(disabled, /Create custom/)
  const combatOnly = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, allowedTypes: ['combat'], defaultType: 'movement' }))
  assert.doesNotMatch(combatOnly, /Create custom movement filter/)
  const tray = await renderToString(createSSRApp(CustomMovementFilterEditor, { type: 'combat', filters: [], save: async () => {} }))
  assert.match(tray, /aria-label="Custom combat filter editor"/)
  assert.match(tray, /Custom combat filter/)
  assert.doesNotMatch(tray, /movement/i)
})

test('the tray drags in filters of its own type only and keeps text-only filters as text', async () => {
  const filters = [
    { id: 'm', type: 'movement', label: 'In Range', iconName: 'in_range' },
    { id: 'c', type: 'combat', label: 'Hit Target\'s Rear', iconName: null },
  ]
  let tray
  await renderToString(createSSRApp({
    setup() {
      tray = CustomMovementFilterEditor.setup({ type: 'combat', filters, save: async () => {} }, { emit() {}, expose() {} })
      return () => null
    },
  }))
  assert.deepEqual(tray.resolveFilter(JSON.stringify({ kind: 'library', filterId: 'c' })), [{ type: 'text', text: 'Hit Target\'s Rear' }])
  assert.throws(() => tray.resolveFilter(JSON.stringify({ kind: 'library', filterId: 'm' })), /combat filter/i)
  assert.equal(tray.resolveFilter(JSON.stringify({ kind: 'library', filterId: 'aces-icon:target' }))[1].iconName, 'target')
})

test('custom chains are preserved in conditions and rendered on printed movement faces', async () => {
  const filter = createCustomMovementFilter('Custom chain', [
    { prefix: 'Near ', iconName: 'in_range', postfix: ' and ' },
    { prefix: '', iconName: 'target', postfix: ' units' },
  ], 'custom-id', 'today')
  const token = resolveActionCardConditionFilter(JSON.stringify({ kind: 'library', filterId: filter.id }), {}, [filter])
  assert.deepEqual(token.customParts, filter.customParts)
  assert.notEqual(token.customParts, filter.customParts)
  let id = 0
  const card = createActionCardDraft('Brawler', () => String(++id), 'today')
  card.movementFilterActions[card.movementFilters[0].id] = [filter.id]
  const html = await renderToString(createSSRApp(DeckPrint, {
    pages: [{ kind: 'action', role: 'Brawler', cards: [card] }], filters: [filter], portraits: {},
  }))
  assert.match(html, /Near .*in_range.* and .*target.* units/)
})

test('custom combat filters render on the combat face and carry into Overheat and the Commander card', async () => {
  const filter = createCustomFilter('combat', 'Closest chain', [{ prefix: 'Closest ', iconName: 'target', postfix: ' unit' }], 'combat-custom', 'today')
  const text = createCustomFilter('combat', 'Rear only', [{ prefix: 'Rear arc only', iconName: null, postfix: '' }], 'combat-text', 'today')
  let id = 0
  const card = createActionCardDraft('Brawler', () => String(++id), 'today')
  card.combatFilterIds = [filter.id, text.id]
  const printed = await renderToString(createSSRApp(DeckPrint, { pages: [{ kind: 'action', role: 'Brawler', cards: [card] }], filters: [filter, text], portraits: {} }))
  assert.match(printed, /Closest .*target.* unit/)
  assert.match(printed, /Rear arc only/)
  let template
  await renderToString(createSSRApp({ setup() { template = ActionCardTemplate.setup({ details: card, filters: [filter, text], selectedFilter: null }, { emit() {}, expose() {} }); return () => null } }))
  const overheat = template.resolveFilter(JSON.stringify({ kind: 'library', filterId: filter.id }))
  assert.deepEqual(overheat.customParts, filter.customParts)
  assert.notEqual(overheat.customParts, filter.customParts)
  const inline = resolveInlineFilter(JSON.stringify({ kind: 'library', filterId: filter.id }), { redTargetFilters: [] }, [filter])
  assert.deepEqual(inline.customParts, filter.customParts)
  const commander = await renderToString(createSSRApp(CommanderCardTemplate, {
    commander: { id: 'c', name: 'Cmdr', faction: '' },
    mode: { mode: 'A', orders: [], supportOrders: [], strategyDecisions: [], redTargetFilters: [filter.id, text.id], yellowTargetFilters: [], blueTargetFilters: [], emplacementTargetFilters: [], artilleryTargetFilters: [], bspCardTargetFilters: [] },
    filters: [filter, text], selectedFilter: filter,
  }))
  assert.match(commander, /Closest .*target.* unit/)
  assert.match(commander, /Rear arc only/)
})
