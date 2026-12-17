import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let CommanderCardTemplate
let InlineTextList

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ default: CommanderCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/CommanderCardTemplate.vue'))
  ;({ default: InlineTextList } = await server.ssrLoadModule('/src/ui/atoms/InlineTextList.vue'))
})

test('strategy decision additions are disabled at the limit without hiding legacy entries', async () => {
  const render = items => renderToString(createSSRApp(InlineTextList, { label: 'Strategy decisions', items, maxItems: 4 }))
  const available = await render(['one', 'two', 'three'])
  const full = await render(['one', 'two', 'three', 'four'])
  const legacy = await render(['one', 'two', 'three', 'four', 'five'])
  const disabledAdd = /<button(?=[^>]*disabled)(?=[^>]*aria-label="Add Strategy decisions item")[^>]*>/
  assert.doesNotMatch(available, disabledAdd)
  assert.match(full, disabledAdd)
  assert.match(legacy, /aria-label="Strategy decisions 5"/)
  assert.match(legacy, /aria-label="Remove Strategy decisions 5"/)
})

after(async () => {
  await server?.close()
})

test('both card faces have one input for their orders and retain their filter groups', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, {
    commander: { name: 'Commander', faction: 'Faction' },
    mode: {
      mode: 'A',
      orders: ['Advance', 'Engage, carefully'],
      supportOrders: ['Air Support', 'Medevac'],
      redTargetFilters: [],
      yellowTargetFilters: [],
      blueTargetFilters: [],
      emplacementTargetFilters: [],
      artilleryTargetFilters: [],
      bspCardTargetFilters: [],
      strategyDecisions: [],
    },
    filters: [],
    selectedFilter: null,
  }))

  assert.match(html, /aria-label="Orders"[^>]*value="Advance, Engage, carefully"|value="Advance, Engage, carefully"[^>]*aria-label="Orders"/)
  assert.match(html, /aria-label="Support orders"[^>]*value="Air Support, Medevac"|value="Air Support, Medevac"[^>]*aria-label="Support orders"/)
  assert.doesNotMatch(html, /aria-label="Add Orders item"/)
  assert.doesNotMatch(html, /aria-label="Add Support orders item"/)
  for (const group of ['Red', 'Yellow', 'Blue', 'Emplacements', 'Artillery', 'BSP Cards']) {
    assert.match(html, new RegExp(`aria-label="${group} filters"`))
  }
})
