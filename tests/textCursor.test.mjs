import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('text-entry controls use the text cursor without affecting other inputs', async () => {
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')
  const rule = css.match(/([^{}]+)\{\s*cursor:\s*text;\s*\}/)
  assert.ok(rule, 'Expected a text cursor rule')

  const selectors = rule[1].trim().split(/\s*,\s*/)
  for (const selector of [
    'input:not([type])',
    "input[type='text']",
    "input[type='search']",
    "input[type='email']",
    "input[type='url']",
    "input[type='tel']",
    "input[type='password']",
    'textarea',
    "[contenteditable='true']",
  ]) {
    assert.ok(selectors.includes(selector), `Expected ${selector} to use the text cursor`)
  }
  assert.ok(!selectors.includes('input'), 'Non-text inputs should retain their cursor')
})

test('empty text field placeholders are hidden while focused', async () => {
  const component = await readFile(new URL('../src/ui/atoms/InlineFilterText.vue', import.meta.url), 'utf8')
  assert.match(component, /\.inline-filter-text\[data-placeholder\]:not\(:focus\)::before\s*\{/)

  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')
  assert.match(css, /input:focus::placeholder,\s*textarea:focus::placeholder\s*\{\s*opacity:\s*0;\s*\}/)
})
