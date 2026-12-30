import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'

let server
let displayRuleListItem
let RuleListField
let EditableListTray
let defaultRuleFilterSeeds
let toRuleFilterRecord
let customPartsFromFilter
let resolveInlineFilter
let FilterPalette

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ displayRuleListItem } = await server.ssrLoadModule('/src/ui/atoms/ruleFilterIcons.ts'))
  ;({ default: RuleListField } = await server.ssrLoadModule('/src/ui/atoms/RuleListField.vue'))
  ;({ default: EditableListTray } = await server.ssrLoadModule('/src/ui/atoms/EditableListTray.vue'))
  ;({ defaultRuleFilterSeeds, toRuleFilterRecord } = await server.ssrLoadModule('/src/infrastructure/indexeddb/seeds/ruleFilters.ts'))
  ;({ customPartsFromFilter } = await server.ssrLoadModule('/src/application/customMovementFilters.ts'))
  ;({ resolveInlineFilter } = await server.ssrLoadModule('/src/application/inlineText.ts'))
  ;({ default: FilterPalette } = await server.ssrLoadModule('/src/ui/organisms/FilterPalette.vue'))
})

after(async () => {
  await server?.close()
})

test('seeded comparison filters keep their labels and get matching icon names', () => {
  for (const seed of defaultRuleFilterSeeds) {
    const record = toRuleFilterRecord(seed)
    if (seed.key.startsWith('lowest-')) assert.equal(record.iconName, 'least')
    if (seed.key.startsWith('highest-')) assert.equal(record.iconName, 'most')
    assert.equal(record.label, seed.label)
  }
})

test('multi-icon movement seeds retain ordered parts in records, views, and inline snapshots', async () => {
  const seed = defaultRuleFilterSeeds.find((item) => item.key === 'least-enemies-in-range')
  assert.ok(seed)
  assert.equal(seed.type, 'movement')
  assert.equal(seed.group, 'Movement Relationship')
  const record = toRuleFilterRecord(seed)
  assert.deepEqual(record.customParts.map((part) => part.iconName), ['least', 'in_range'])
  assert.notStrictEqual(record.customParts, seed.customParts)
  assert.notStrictEqual(record.customParts[0], seed.customParts[0])
  assert.deepEqual(customPartsFromFilter(record), record.customParts)
  const segment = resolveInlineFilter(JSON.stringify({ kind: 'library', filterId: record.id }), {}, [record])
  assert.deepEqual(segment.customParts, record.customParts)
  assert.notStrictEqual(segment.customParts, record.customParts)

  for (const [component, props] of [
    [FilterPalette, { filters: [record], selectedId: null, filterTypes: ['movement'] }],
    [RuleListField, { items: [record], ruleFilters: true }],
    [RuleListField, { items: [seed.label], ruleFilters: true }],
    [EditableListTray, { items: [record], ruleFilters: true }],
  ]) {
    const html = await renderToString(createSSRApp(component, props))
    assert.match(html, /aria-label="Least enemies in range"/)
    assert.match(html, /alt="least".*alt="in_range"/)
    assert.equal((html.match(/<img /g) ?? []).length, 2)
  }
  const plain = await renderToString(createSSRApp(RuleListField, { items: [seed.label] }))
  assert.match(plain, /Least enemies in range/)
  assert.doesNotMatch(plain, /<img/)
})

test('rule list replaces only the comparison word with an accessible icon', async () => {
  const html = await renderToString(createSSRApp(RuleListField, {
    items: ['Lowest TMM', 'Highest Armor', 'Objective', 'Custom filter'],
    ruleFilters: true,
  }))
  assert.match(html, /aria-label="Lowest TMM"/)
  assert.match(html, /title="Lowest TMM"/)
  assert.match(html, /aria-label="Highest Armor"/)
  assert.match(html, /title="Highest Armor"/)
  assert.match(html, />TMM</)
  assert.match(html, />Armor</)
  assert.match(html, /Objective/)
  assert.match(html, /Custom filter/)
  assert.doesNotMatch(html, />Lowest TMM</)
  assert.doesNotMatch(html, />Highest Armor</)

  const order = await renderToString(createSSRApp(RuleListField, { items: ['Lowest TMM'] }))
  assert.match(order, /Lowest TMM/)
  assert.doesNotMatch(order, /<img/)
})

test('editing filters shows comparison icons and subjects without changing other items', async () => {
  const html = await renderToString(createSSRApp(EditableListTray, {
    items: ['Lowest TMM', 'Highest Armor', 'Objective'],
    ruleFilters: true,
    reorderable: true,
  }))
  assert.match(html, /aria-label="Lowest TMM"/)
  assert.match(html, /title="Lowest TMM"/)
  assert.match(html, /aria-label="Highest Armor"/)
  assert.match(html, />TMM</)
  assert.match(html, />Armor</)
  assert.doesNotMatch(html, />Lowest TMM</)
  assert.doesNotMatch(html, />Highest Armor</)
  assert.match(html, />Objective</)

  const order = await renderToString(createSSRApp(EditableListTray, { items: ['Lowest TMM'] }))
  assert.match(order, />Lowest TMM</)
  assert.doesNotMatch(order, /<img/)
})

test('Objective displays the blue target beside its label in view and edit modes', async () => {
  const seed = defaultRuleFilterSeeds.find((item) => item.key === 'objective')
  assert.equal(toRuleFilterRecord(seed).iconName, 'in_range')
  const objective = displayRuleListItem('Objective', true)
  assert.equal(objective.iconName, 'in_range')
  assert.ok(objective.iconUrl)
  assert.equal(objective.label, 'Objective')

  for (const component of [RuleListField, EditableListTray]) {
    const html = await renderToString(createSSRApp(component, {
      items: ['Objective'],
      ruleFilters: true,
    }))
    assert.match(html, /aria-label="Objective"/)
    assert.match(html, /title="Objective"/)
    assert.match(html, /<img /)
    assert.match(html, />Objective</)
  }
})

test('command list filters display only their labeled color badges in view and edit modes', async () => {
  for (const color of ['red', 'yellow', 'blue']) {
    const label = `${color[0].toUpperCase()}${color.slice(1)} Command List`
    const seed = defaultRuleFilterSeeds.find((item) => item.key === `${color}-command-list`)
    assert.equal(toRuleFilterRecord(seed).iconName, color)
    const item = displayRuleListItem(label, true)
    assert.ok(item.iconUrl)
    assert.equal(item.label, '')
    assert.equal(item.originalLabel, color[0].toUpperCase() + color.slice(1))
    const svg = await readFile(new URL(`../src/assets/aces_icons/${color}.svg`, import.meta.url), 'utf8')
    assert.match(svg, new RegExp(`>${color.toUpperCase()}<`))

    for (const component of [RuleListField, EditableListTray]) {
      const html = await renderToString(createSSRApp(component, { items: [label], ruleFilters: true }))
      const colorLabel = color[0].toUpperCase() + color.slice(1)
      assert.match(html, new RegExp(`aria-label="${colorLabel}"`))
      assert.match(html, new RegExp(`title="${colorLabel}"`))
      assert.match(html, /<img /)
      assert.doesNotMatch(html, /Command List/)
      if (component === EditableListTray) assert.match(html, new RegExp(`aria-label="Remove ${colorLabel}"`))
    }
  }
})

test('color names in other filters and ordinary lists remain intact', () => {
  const otherFilter = displayRuleListItem({ label: 'Red Zone', iconName: 'red' }, true)
  assert.equal(otherFilter.label, 'Zone')
  assert.equal(otherFilter.originalLabel, 'Red Zone')
  assert.deepEqual(displayRuleListItem('Red Command List', false), {
    label: 'Red Command List',
    originalLabel: 'Red Command List',
  })
})

test('invalid icon names warn and keep the original label', () => {
  const warnings = []
  const warn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    assert.deepEqual(displayRuleListItem({ label: 'Lowest Armor', iconName: 'missing' }, true), {
      label: 'Lowest Armor',
      originalLabel: 'Lowest Armor',
    })
  } finally {
    console.warn = warn
  }
  assert.match(warnings.join('\n'), /missing.*Lowest Armor/)
})
