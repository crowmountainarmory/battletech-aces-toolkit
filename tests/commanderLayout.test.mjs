import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let CommanderCardTemplate
let CommanderFilterZone
let InlineTextList

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ default: CommanderCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/CommanderCardTemplate.vue'))
  ;({ default: CommanderFilterZone } = await server.ssrLoadModule('/src/ui/atoms/CommanderFilterZone.vue'))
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

function cardProps() {
  return {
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
  }
}

test('both card faces group name and faction alongside the commander mode', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, cardProps()))
  const groupedFields = /<div[^>]*><label[^>]*><span[^>]*>Commander name<\/span><input[^>]*><\/label><label[^>]*><span[^>]*>Commander faction<\/span><input[^>]*><\/label><\/div><label[^>]*><span[^>]*>Commander mode<\/span><input[^>]*><\/label><\/div>/g
  assert.equal([...html.matchAll(groupedFields)].length, 2)
})

test('front orders wrap in a textarea while support orders remain a single input', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, cardProps()))

  assert.match(html, /<textarea[^>]*aria-label="Orders"[^>]*>Advance, Engage, carefully<\/textarea>/)
  assert.match(html, /aria-label="Support orders"[^>]*value="Air Support, Medevac"|value="Air Support, Medevac"[^>]*aria-label="Support orders"/)
  assert.doesNotMatch(html, /aria-label="Add Orders item"/)
  assert.doesNotMatch(html, /aria-label="Add Support orders item"/)
  assert.doesNotMatch(html, /<h3[^>]*>Front<\/h3>/)
  assert.match(html, /aria-label="No commander photo"/)
  for (const group of ['Red', 'Yellow', 'Blue', 'Emplacements', 'Artillery', 'BSP Cards']) {
    assert.match(html, new RegExp(`aria-label="${group} filters"`))
  }
})

test('a provided commander photo replaces the placeholder on the front', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, {
    ...cardProps(),
    photoSrc: 'data:image/png;base64,abc',
  }))
  assert.match(html, /<img[^>]*src="data:image\/png;base64,abc"[^>]*alt="Commander portrait"/)
  assert.doesNotMatch(html, /aria-label="No commander photo"/)
})

test('filter zone headers accept slot content and retain a text fallback', async () => {
  const props = { label: 'Red', field: 'redTargetFilters', items: [], filters: [], selectedFilter: null }
  const fallback = (await renderToString(createSSRApp(CommanderFilterZone, props))).replaceAll(/<!--\[-->|<!--\]-->/g, '')
  const custom = (await renderToString(createSSRApp({
    render: () => h(CommanderFilterZone, props, { header: () => h('span', 'Custom header') }),
  }))).replaceAll(/<!--\[-->|<!--\]-->/g, '')
  assert.match(fallback, /<h4[^>]*>Red<\/h4>/)
  assert.match(custom, /<h4[^>]*><span>Custom header<\/span><\/h4>/)
  assert.match(custom, /aria-label="Red filters"/)
})

test('front filter headers show labeled color icons and back headers retain text', async () => {
  const html = (await renderToString(createSSRApp(CommanderCardTemplate, cardProps()))).replaceAll(/<!--\[-->|<!--\]-->/g, '')
  for (const color of ['Red', 'Yellow', 'Blue']) {
    const icon = await readFile(new URL(`../src/assets/aces_icons/${color.toLowerCase()}.svg`, import.meta.url))
    const header = html.match(new RegExp(`<h4[^>]*><img[^>]*src="([^"]*)"[^>]*alt="${color}"[^>]*><\\/h4>`))
    assert.ok(header, `Expected a ${color} icon header`)
    assert.equal(header[1], `data:image/svg+xml;base64,${icon.toString('base64')}`)
  }
  for (const label of ['Emplacements', 'Artillery', 'BSP Cards']) {
    assert.match(html, new RegExp(`<h4[^>]*>${label}<\\/h4>`))
  }
})
