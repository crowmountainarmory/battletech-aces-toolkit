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
  assert.deepEqual(groups.combat, ['Combat Target', 'Combat Damage', 'Combat Other'])
  assert.deepEqual(groups.movement, ['Movement Range', 'Movement Location', 'Movement Relationship', 'Movement Other'])
  for (const seed of seeds) assert.ok(groups[seed.type].includes(seed.group), seed.key)
  for (const seed of seeds.filter((item) => item.key.endsWith('-command-list'))) assert.equal(seed.group, 'Combat Target')
  assert.equal(seeds.find((item) => item.key === 'highest-armor').group, 'Combat Damage')
  assert.equal(seeds.find((item) => item.key === 'objective').group, 'Combat Other')
  assert.equal(seeds.find((item) => item.key === 'range-6').group, 'Movement Range')
})

test('migration fills missing built-in groups without changing custom or existing data', () => {
  const seed = seeds.find((item) => item.key === 'highest-armor')
  const existing = { id: 'existing', type: seed.type, key: seed.key, label: 'My label', iconName: 'most', createdAt: 'original' }
  assert.deepEqual(migrateRuleFilter(existing, 12), { ...existing, group: 'Combat Damage' })
  assert.deepEqual(migrateRuleFilter({ ...existing, group: 'Combat Other' }, 12), { ...existing, group: 'Combat Other' })
  const custom = { ...existing, key: 'custom-x', customParts: [] }
  assert.deepEqual(migrateRuleFilter(custom, 12), custom)
})

test('custom filters accept only optional groups of their own type', () => {
  const parts = [{ prefix: 'Cover', iconName: null, postfix: '' }]
  assert.equal(createCustomFilter('movement', 'Cover', parts, 'id', 'today', 'Movement Location').group, 'Movement Location')
  assert.equal(createCustomFilter('combat', 'Cover', parts, 'id', 'today').group, undefined)
  assert.throws(() => createCustomFilter('combat', 'Cover', parts, 'id', 'today', 'Movement Location'), /group/i)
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
})

test('custom editor offers only groups for its type and an ungrouped option', async () => {
  const html = await renderToString(createSSRApp(CustomMovementFilterEditor, { type: 'movement', filters: [], save: async () => {} }))
  assert.match(html, /Ungrouped/)
  for (const group of groups.movement) assert.match(html, new RegExp(group))
  assert.doesNotMatch(html, /Combat Damage/)
})
