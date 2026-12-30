import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let CommanderCardTemplate
let FilterZone
let FilterPalette
let InlineTextList
let InlineFilterText
let CommanderDeckTray
let DeckTray

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ default: CommanderCardTemplate } = await server.ssrLoadModule('/src/ui/organisms/CommanderCardTemplate.vue'))
  ;({ default: FilterZone } = await server.ssrLoadModule('/src/ui/atoms/FilterZone.vue'))
  ;({ default: FilterPalette } = await server.ssrLoadModule('/src/ui/organisms/FilterPalette.vue'))
  ;({ default: InlineTextList } = await server.ssrLoadModule('/src/ui/atoms/InlineTextList.vue'))
  ;({ default: InlineFilterText } = await server.ssrLoadModule('/src/ui/atoms/InlineFilterText.vue'))
  ;({ default: CommanderDeckTray } = await server.ssrLoadModule('/src/ui/organisms/CommanderDeckTray.vue'))
  ;({ default: DeckTray } = await server.ssrLoadModule('/src/ui/organisms/DeckTray.vue'))
})

test('strategy decision additions are disabled at the limit without hiding legacy entries', async () => {
  const render = items => renderToString(createSSRApp(InlineTextList, { label: 'Strategy decisions', items, maxItems: 4, resolveFilter() {} }))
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

test('commander deck tray shows a count when compact and previews when expanded', async () => {
  const { commander, mode } = cardProps()
  const props = {
    cards: [{ commander: { ...commander, id: 'one' }, mode }],
    filters: [],
    currentId: 'one',
    currentSaved: true,
    busy: false,
    portraits: {},
  }
  const compact = await renderToString(createSSRApp(CommanderDeckTray, props))
  assert.match(compact, /aria-expanded="false"/)
  assert.match(compact, /Commander cards.*>1<\/span>/)
  assert.doesNotMatch(compact, /Open Commander in workspace/)

  async function renderExpanded(componentProps) {
    const setup = DeckTray.setup
    DeckTray.setup = (trayProps, context) => {
      const state = setup(trayProps, context)
      state.expanded.value = true
      return state
    }
    try {
      return await renderToString(createSSRApp(CommanderDeckTray, componentProps))
    } finally {
      DeckTray.setup = setup
    }
  }
  const expanded = await renderExpanded(props)
  assert.match(expanded, /aria-expanded="true"/)
  assert.match(expanded, /aria-label="Open Commander in workspace"/)
  assert.match(expanded, /Advance, Engage, carefully/)
  assert.match(expanded, /aria-pressed="true"/)
  const draft = await renderExpanded({ ...props, currentSaved: false })
  assert.match(draft, /Save the workspace commander/)
  assert.match(draft, /<button(?=[^>]*disabled)(?=[^>]*aria-label="Open Commander in workspace")/)
  const cards = [...props.cards, { commander: { ...commander, id: 'two', name: 'Second' }, mode }]
  const ordered = await renderExpanded({ ...props, cards })
  const disabled = label => new RegExp(`<button(?=[^>]*\\sdisabled(?:\\s|=|>))(?=[^>]*aria-label="${label}")[^>]*>`)
  assert.match(ordered, disabled('Move Commander left'))
  assert.doesNotMatch(ordered, disabled('Move Commander right'))
  assert.doesNotMatch(ordered, disabled('Move Second left'))
  assert.match(ordered, disabled('Move Second right'))
  assert.match(ordered, /aria-label="Remove Commander from deck"/)
  const busy = await renderExpanded({ ...props, cards, busy: true })
  assert.match(busy, disabled('Move Commander right'))
  assert.match(busy, disabled('Remove Second from deck'))
})

test('both card faces group name and faction alongside the commander mode', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, cardProps()))
  const groupedFields = /<div[^>]*><label[^>]*><span[^>]*>Commander name<\/span><input[^>]*><\/label><label[^>]*><span[^>]*>Commander faction<\/span><input[^>]*><\/label><\/div><label[^>]*><span[^>]*>Commander mode<\/span><input[^>]*><\/label><\/div>/g
  assert.equal([...html.matchAll(groupedFields)].length, 2)
})

test('commander filter groups render custom movement filter icon chains', async () => {
  const props = cardProps()
  props.mode.redTargetFilters = ['custom']
  props.filters = [{ id: 'custom', type: 'movement', label: 'Custom chain', iconName: null, customParts: [
    { prefix: 'Near ', iconName: 'in_range', postfix: ' target' },
  ] }]
  props.selectedFilter = props.filters[0]
  const html = await renderToString(createSSRApp(CommanderCardTemplate, props))
  assert.match(html, /aria-label="Add selected filter to Red"/)
  assert.match(html, /aria-label="Custom chain"/)
  assert.match(html, /Near .*in_range.* target/)
})

test('orders and support orders use editable multiline fields', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, cardProps()))

  assert.match(html, /role="textbox"[^>]*aria-label="Orders"[^>]*aria-multiline="true"[^>]*contenteditable="true"/)
  assert.match(html, /role="textbox"[^>]*aria-label="Support orders"[^>]*aria-multiline="true"[^>]*contenteditable="true"/)
  assert.doesNotMatch(html, /aria-label="Add Orders item"/)
  assert.doesNotMatch(html, /aria-label="Add Support orders item"/)
  assert.doesNotMatch(html, /<h3[^>]*>Front<\/h3>/)
  assert.match(html, /aria-label="No commander photo"/)
  assert.match(html, /<button[^>]*aria-label="Add commander portrait"/)
  for (const group of ['Red', 'Yellow', 'Blue', 'Emplacements', 'Artillery', 'BSP Cards']) {
    assert.match(html, new RegExp(`aria-label="${group} filters"`))
  }
})

test('empty commander fields show placeholders without replacing card content', async () => {
  const props = cardProps()
  const empty = await renderToString(createSSRApp(CommanderCardTemplate, {
    ...props,
    commander: { ...props.commander, name: '', faction: '' },
    mode: { ...props.mode, orders: [], supportOrders: [] },
  }))
  assert.equal((empty.match(/placeholder="Commander name"/g) ?? []).length, 2)
  assert.equal((empty.match(/placeholder="Faction"/g) ?? []).length, 2)
  assert.match(empty, /aria-label="Orders"/)
  assert.match(empty, /aria-label="Support orders"/)

  const populated = await renderToString(createSSRApp(CommanderCardTemplate, props))
  assert.doesNotMatch(populated, /data-placeholder="Add (?:support )?orders"/)
})

test('clearing inline text ignores a trailing browser line break but keeps real line breaks', async () => {
  const emitted = []
  let field
  await renderToString(createSSRApp({
    setup() {
      field = InlineFilterText.setup(
        { label: 'Orders', text: '', resolveFilter() {} },
        { emit: (...args) => emitted.push(args), expose() {} },
      )
      return () => h('div')
    },
  }))
  class Element {
    constructor(tagName, childNodes = []) {
      this.nodeType = 1
      this.tagName = tagName
      this.childNodes = childNodes
      childNodes.forEach((node, index) => { node.nextSibling = childNodes[index + 1] ?? null })
    }
  }
  const text = value => ({ nodeType: 3, textContent: value })
  const oldNode = globalThis.Node
  const oldElement = globalThis.HTMLElement
  try {
    globalThis.Node = { TEXT_NODE: 3 }
    globalThis.HTMLElement = Element
    field.editor.value = new Element('DIV', [new Element('BR'), text('')])
    field.update()
    assert.deepEqual(emitted.pop(), ['update', '', []])
    assert.equal(field.isEmpty.value, true)

    field.editor.value = new Element('DIV', [text('First'), new Element('BR'), text(''), text('Second')])
    field.update()
    assert.deepEqual(emitted.pop(), ['update', 'First\nSecond', [{ type: 'text', text: 'First\nSecond' }]])
    assert.equal(field.isEmpty.value, false)
  } finally {
    if (oldNode === undefined) delete globalThis.Node
    else globalThis.Node = oldNode
    if (oldElement === undefined) delete globalThis.HTMLElement
    else globalThis.HTMLElement = oldElement
  }
})

test('a provided commander photo replaces the placeholder on the front', async () => {
  const html = await renderToString(createSSRApp(CommanderCardTemplate, {
    ...cardProps(),
    photoSrc: 'data:image/png;base64,abc',
  }))
  assert.match(html, /<img[^>]*src="data:image\/png;base64,abc"[^>]*alt="Commander portrait"/)
  assert.doesNotMatch(html, /aria-label="No commander photo"/)
  assert.match(html, /aria-label="Change commander portrait"/)
})

test('filter zone headers accept slot content and retain a text fallback', async () => {
  const props = { label: 'Red', field: 'redTargetFilters', items: [], filters: [], selectedFilter: null }
  const fallback = (await renderToString(createSSRApp(FilterZone, props))).replaceAll(/<!--\[-->|<!--\]-->/g, '')
  const custom = (await renderToString(createSSRApp({
    render: () => h(FilterZone, props, { header: () => h('span', 'Custom header') }),
  }))).replaceAll(/<!--\[-->|<!--\]-->/g, '')
  assert.match(fallback, /<h4[^>]*>Red<\/h4>/)
  assert.match(custom, /<h4[^>]*><span>Custom header<\/span><\/h4>/)
  assert.match(custom, /aria-label="Red filters"/)
})

test('empty filter zones show a default or provided placeholder', async () => {
  const props = { label: 'Red', field: 'redTargetFilters', items: [], filters: [], selectedFilter: null }
  const fallback = await renderToString(createSSRApp(FilterZone, props))
  const custom = await renderToString(createSSRApp(FilterZone, { ...props, placeholder: 'Custom placeholder' }))
  assert.match(fallback, />Drag and drop filters here<\/p>/)
  assert.match(custom, />Custom placeholder<\/p>/)
})

test('active filter zones stack their controls above neighboring zones', async () => {
  const html = await renderToString(createSSRApp(FilterZone, {
    label: 'Movement', field: 'movement', items: ['First', 'Second'], filters: [], selectedFilter: null,
  }))

  assert.match(html, /<section class="[^"]*\brelative\b[^"]*hover:z-10[^"]*focus-within:z-20![^"]*" aria-label="Movement filters"/)
  assert.match(html, /data-filter-controls[^>]*group-hover:opacity-100[^>]*group-focus-within:opacity-100/)
})

test('filter additions remain available for five entries and stop at six', async () => {
  const props = { label: 'Red', field: 'redTargetFilters', filters: [], selectedFilter: { id: 'test', label: 'Test', iconName: null } }
  const render = items => renderToString(createSSRApp(FilterZone, { ...props, items }))
  const five = await render(['a', 'b', 'c', 'd', 'e'])
  const six = await render(['a', 'b', 'c', 'd', 'e', 'f'])
  const disabledAdd = /<button(?=[^>]*disabled)(?=[^>]*aria-label="Add selected filter to Red")[^>]*>/
  assert.doesNotMatch(five, disabledAdd)
  assert.match(six, disabledAdd)
  assert.match(six, /Maximum of six filters/)
})

test('filter palette accepts filter drags and forwards their payload', async () => {
  const emitted = []
  let palette
  await renderToString(createSSRApp({
    setup() {
      palette = FilterPalette.setup(
        { filters: [], selectedId: null },
        { emit: (...args) => emitted.push(args), expose() {} },
      )
      return () => h('div')
    },
  }))

  let prevented = false
  palette.allowDrop({ dataTransfer: { types: ['text/plain'] }, preventDefault: () => { prevented = true } })
  assert.equal(prevented, false)
  palette.allowDrop({ dataTransfer: { types: ['application/x-aces-rule-filter'] }, preventDefault: () => { prevented = true } })
  assert.equal(prevented, true)
  const data = '{"kind":"card","field":"redTargetFilters","index":0,"value":"a"}'
  palette.drop({ dataTransfer: { getData: type => type === 'application/x-aces-rule-filter' ? data : '' } })
  palette.drop({ dataTransfer: { getData: () => '' } })
  assert.deepEqual(emitted, [['drop', data]])
})

test('removing a strategy decision keeps the remaining inline filters aligned', async () => {
  const first = [{ type: 'filter', filterId: 'a', label: 'A', iconName: null }]
  const third = [{ type: 'filter', filterId: 'c', label: 'C', iconName: null }]
  const emitted = []
  let list
  await renderToString(createSSRApp({
    setup() {
      list = InlineTextList.setup(
        { label: 'Strategy decisions', items: ['A', 'B', 'C'], segments: [first, null, third], resolveFilter() {} },
        { emit: (...args) => emitted.push(args), expose() {} },
      )
      return () => h('div')
    },
  }))
  list.removeItem(1)
  assert.deepEqual(emitted, [['update', ['A', 'C'], [first, third]]])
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
