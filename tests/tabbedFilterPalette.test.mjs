import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

let server
let TabbedFilterPalette

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ default: TabbedFilterPalette } = await server.ssrLoadModule('/src/ui/organisms/TabbedFilterPalette.vue'))
})

after(async () => {
  await server?.close()
})

const filters = [
  {
    id: 'armor',
    type: 'combat',
    key: 'highest-armor',
    label: 'Highest Armor',
    description: null,
    iconName: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'walk',
    type: 'movement',
    key: 'bracket-any',
    label: 'Bracket Any',
    description: null,
    iconName: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]

test('tabbed palette defaults to combat and scopes the displayed filters to the selected type', async () => {
  const html = await renderToString(createSSRApp(TabbedFilterPalette, {
    filters,
    selectedId: null,
    label: 'Commander filter type',
    allowedTypes: ['combat'],
  }))

  assert.match(html, /role="tablist" aria-label="Commander filter type"/)
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Combat filters/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>Movement filters/)
  assert.match(html, /Highest Armor/)
  assert.doesNotMatch(html, /Bracket Any/)
})

test('movement tab can be the default while mismatched filter types stay disabled', async () => {
  const html = await renderToString(createSSRApp(TabbedFilterPalette, {
    filters,
    selectedId: null,
    label: 'Action Card filter type',
    allowedTypes: ['combat'],
    defaultType: 'movement',
  }))

  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Movement filters/)
  assert.match(html, /Bracket Any/)
  assert.match(html, /disabled[^>]*title="Movement filters cannot be used here\."/)
  assert.doesNotMatch(html, /Highest Armor/)
})

test('movement filters are enabled when both filter types are allowed', async () => {
  const html = await renderToString(createSSRApp(TabbedFilterPalette, {
    filters,
    selectedId: null,
    label: 'Commander filter type',
    allowedTypes: ['movement', 'combat'],
    defaultType: 'movement',
  }))

  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>Movement filters/)
  assert.match(html, /Bracket Any/)
  assert.match(html, /draggable="true"/)
  assert.doesNotMatch(html, /title="Movement filters cannot be used here\."/)
})

test('custom filter buttons have an opaque background for both filter types', async () => {
  for (const type of ['movement', 'combat']) {
    const html = await renderToString(createSSRApp(TabbedFilterPalette, {
      filters,
      selectedId: null,
      allowedTypes: ['movement', 'combat'],
      defaultType: type,
      allowCustom: true,
    }))

    assert.match(html, new RegExp(`<button[^>]*class="[^"]*\\bbg-amber-700\\b[^"]*"[^>]*>Create custom ${type} filter</button>`))
  }
})
