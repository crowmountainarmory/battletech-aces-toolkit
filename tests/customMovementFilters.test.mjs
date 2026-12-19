import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server, createCustomMovementFilter, customPartsFromFilter, customPartsToInlineText, inlineTextToCustomParts, RuleFilterItem, TabbedFilterPalette, DeckPrint, createActionCardDraft, resolveActionCardConditionFilter, CustomMovementFilterEditor
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ createCustomMovementFilter, customPartsFromFilter, customPartsToInlineText, inlineTextToCustomParts } = await server.ssrLoadModule('/src/application/customMovementFilters.ts'))
  ;({ default: RuleFilterItem } = await server.ssrLoadModule('/src/ui/atoms/RuleFilterItem.vue'))
  ;({ default: TabbedFilterPalette } = await server.ssrLoadModule('/src/ui/organisms/TabbedFilterPalette.vue'))
  ;({ default: DeckPrint } = await server.ssrLoadModule('/src/ui/organisms/DeckPrint.vue'))
  ;({ default: CustomMovementFilterEditor } = await server.ssrLoadModule('/src/ui/organisms/CustomMovementFilterEditor.vue'))
  ;({ createActionCardDraft, resolveActionCardConditionFilter } = await server.ssrLoadModule('/src/application/actionCards.ts'))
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

test('starting from an existing movement filter copies its icon and label', () => {
  const base = { type: 'movement', label: 'In Range', iconName: 'in_range' }
  assert.deepEqual(customPartsFromFilter(base), [{ prefix: '', iconName: 'in_range', postfix: ' In Range' }])
  assert.throws(() => customPartsFromFilter({ ...base, type: 'combat' }), /movement/i)
  assert.throws(() => customPartsFromFilter({ ...base, iconName: null }), /icon/i)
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
  const html = await renderToString(createSSRApp(CustomMovementFilterEditor, { filters: [], save: async () => {} }))
  assert.match(html, /aria-label="Custom filter text"/)
  assert.match(html, /aria-label="Movement filter icons"/)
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

test('custom creation control appears only on enabled movement palette', async () => {
  const props = { filters: [], selectedId: null, allowedTypes: ['movement', 'combat'], allowCustomMovement: true }
  const movement = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, defaultType: 'movement' }))
  assert.match(movement, /Create custom movement filter/)
  const combat = await renderToString(createSSRApp(TabbedFilterPalette, { ...props, defaultType: 'combat' }))
  assert.doesNotMatch(combat, /Create custom movement filter/)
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
