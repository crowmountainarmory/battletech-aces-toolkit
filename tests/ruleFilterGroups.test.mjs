import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server, groups, seeds, createCustomFilter, migrateRuleFilter, FilterPalette, CustomMovementFilterEditor
before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ ruleFilterGroups: groups } = await server.ssrLoadModule('/src/application/ruleFilterGroups.ts'))
  ;({ defaultRuleFilterSeeds: seeds } = await server.ssrLoadModule('/src/infrastructure/indexeddb/seeds/ruleFilters.ts'))
  ;({ createCustomFilter } = await server.ssrLoadModule('/src/application/customMovementFilters.ts'))
  ;({ migrateRuleFilter } = await server.ssrLoadModule('/src/infrastructure/indexeddb/database.ts'))
  ;({ default: FilterPalette } = await server.ssrLoadModule('/src/ui/organisms/FilterPalette.vue'))
  ;({ default: CustomMovementFilterEditor } = await server.ssrLoadModule('/src/ui/organisms/CustomMovementFilterEditor.vue'))
})
after(async () => { await server?.close() })

test('all built-in filters have an appropriate group', () => {
  assert.equal(new Set(seeds.map((seed) => seed.key)).size, seeds.length)
  for (const seed of seeds) assert.ok(groups[seed.type].includes(seed.group), seed.key)
  for (const seed of seeds.filter((item) => item.key.endsWith('-command-list'))) assert.equal(seed.group, 'Combat Target')
  assert.equal(seeds.find((item) => item.key === 'highest-armor').group, 'Combat Damage')
  assert.equal(seeds.find((item) => item.key === 'objective').group, 'Combat Other')
  const range = seeds.find((item) => item.key === 'range-6')
  assert.deepEqual([range.type, range.group], ['combat', 'Combat Range'])
})

test('migration moves movement range filters, including custom ones, to combat without changing IDs', () => {
  const builtIn = { id: 'built-in', type: 'movement', key: 'range-6', label: 'Range 6"', iconName: 'range' }
  const moved = { ...builtIn, type: 'combat', group: 'Combat Range' }
  assert.deepEqual(migrateRuleFilter(builtIn, 12), moved)
  assert.deepEqual(migrateRuleFilter({ ...builtIn, group: 'Movement Range' }, 13), moved)

  const custom = { ...builtIn, id: 'mine', key: 'custom-mine', group: 'Movement Range', customParts: [] }
  assert.deepEqual(migrateRuleFilter(custom, 13), { ...custom, type: 'combat', group: 'Combat Range' })

  const other = { ...custom, group: 'Movement Location' }
  assert.deepEqual(migrateRuleFilter(other, 13), other)
})

test('migration synchronizes built-in groups without changing other data', () => {
  const seed = seeds.find((item) => item.key === 'highest-armor')
  const existing = { id: 'existing', type: seed.type, key: seed.key, label: 'My label', iconName: 'most', createdAt: 'original' }
  assert.deepEqual(migrateRuleFilter(existing, 12), { ...existing, group: 'Combat Damage' })
  assert.deepEqual(migrateRuleFilter({ ...existing, group: 'Combat Other' }, 18), { ...existing, group: 'Combat Damage' })

  const movementSeed = seeds.find((item) => item.key === 'cover-vs-most')
  const movement = { id: 'existing-movement', ...movementSeed, group: 'Movement Relationship', createdAt: 'original' }
  assert.deepEqual(migrateRuleFilter(movement, 18), { ...movement, group: 'Movement Location' })
  const custom = { ...movement, key: 'custom-x', group: 'Movement Relationship' }
  assert.deepEqual(migrateRuleFilter(custom, 12), custom)
  const unknown = { ...existing, key: 'unknown', group: 'Combat Other' }
  assert.deepEqual(migrateRuleFilter(unknown, 18), unknown)
})

test('custom filters accept only optional groups of their own type', () => {
  const parts = [{ prefix: 'Cover', iconName: null, postfix: '' }]
  assert.equal(createCustomFilter('movement', 'Cover', parts, 'id', 'today', 'Movement Location').group, 'Movement Location')
  assert.equal(createCustomFilter('movement', 'Jump', parts, 'id', 'today', 'Movement Type').group, 'Movement Type')
  assert.equal(createCustomFilter('combat', 'Cover', parts, 'id', 'today').group, undefined)
  assert.throws(() => createCustomFilter('combat', 'Cover', parts, 'id', 'today', 'Movement Location'), /group/i)
  assert.throws(() => createCustomFilter('combat', 'Cover', parts, 'id', 'today', 'Movement Type'), /group/i)
})

test('Movement Type appears in movement group options and palettes', async () => {
  assert.ok(groups.movement.includes('Movement Type'))
  const editor = await renderToString(createSSRApp(CustomMovementFilterEditor, { type: 'movement', filters: [], save: async () => {} }))
  assert.match(editor, /<option value="Movement Type">Movement Type<\/option>/)

  const palette = await renderToString(createSSRApp(FilterPalette, {
    filters: [{ id: 'movement-type', type: 'movement', label: 'Walk', iconName: null, group: 'Movement Type' }],
    selectedId: null,
    filterTypes: ['movement'],
  }))
  assert.match(palette, /Movement Type/)
  assert.match(palette, />Walk</)
})

test('palette displays Movement Type before other movement groups', async () => {
  const filters = [
    { id: 'location', type: 'movement', label: 'Location', iconName: null, group: 'Movement Location' },
    { id: 'relationship', type: 'movement', label: 'Relationship', iconName: null, group: 'Movement Relationship' },
    { id: 'type', type: 'movement', label: 'Move', iconName: null, group: 'Movement Type' },
  ]
  const html = await renderToString(createSSRApp(FilterPalette, { filters, selectedId: null, filterTypes: ['movement'] }))
  assert.ok(html.indexOf('Movement Type') < html.indexOf('Movement Location'))
  assert.ok(html.indexOf('Movement Location') < html.indexOf('Movement Relationship'))
})

test('palette displays grouped and ungrouped filters without changing their order within groups', async () => {
  const filters = [
    { id: '1', type: 'combat', label: 'A', iconName: null, group: 'Combat Damage' },
    { id: '2', type: 'combat', label: 'B', iconName: null },
    { id: '3', type: 'combat', label: 'C', iconName: null, group: 'Combat Damage' },
  ]
  const html = await renderToString(createSSRApp(FilterPalette, { filters, selectedId: null }))
  assert.match(html, /Combat Damage/)
  assert.match(html, /Ungrouped/)
  assert.ok(html.indexOf('>A<') < html.indexOf('>C<'))
  assert.equal((html.match(/Combat Damage/g) ?? []).length, 1)
  assert.equal((html.match(/aria-expanded="true"/g) ?? []).length, 2)
  assert.doesNotMatch(html, /display:\s*none/)
})

test('custom editor offers only groups for its type and an ungrouped option', async () => {
  const html = await renderToString(createSSRApp(CustomMovementFilterEditor, { type: 'movement', filters: [], save: async () => {} }))
  assert.match(html, /Ungrouped/)
  for (const group of groups.movement) assert.match(html, new RegExp(group))
  assert.doesNotMatch(html, /Combat Damage/)
})
