<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { effectiveInlineText, inlineTextValue } from '../../application/inlineText'
import { filterDragType } from '../../application/commanderFilters'
import type { InlineTextSegment } from '../../infrastructure/indexeddb/dto/card'
import { displayCustomPart, displayRuleListItem } from './ruleFilterIcons'

const props = defineProps<{
  label: string
  text: string
  segments?: InlineTextSegment[] | null
  multiline?: boolean
  placeholder?: string
  disabled?: boolean
  resolveFilter: (data: string) => InlineTextSegment | InlineTextSegment[]
}>()
const emit = defineEmits<{
  update: [text: string, segments: InlineTextSegment[]]
  error: [message: string]
}>()
const editor = ref<HTMLElement | null>(null)
const tokens = new WeakMap<Node, InlineTextSegment>()
const composing = ref(false)
const isEmpty = ref(!props.text)

function makeToken(segment: InlineTextSegment): HTMLElement {
  if (segment.type !== 'filter') throw new Error('Expected an inline filter.')
  const token = document.createElement('span')
  token.contentEditable = 'false'
  token.className = 'inline-filter'
  if (!segment.customParts || segment.customParts.some((part) => part.iconName)) {
    token.setAttribute('role', 'img')
    token.setAttribute('aria-label', segment.label)
  }
  token.title = segment.label
  tokens.set(token, segment)
  if (segment.customParts) {
    for (const part of segment.customParts) {
      token.append(document.createTextNode(part.prefix))
      const iconName = part.iconName
      if (iconName) {
        const display = displayCustomPart(part)
        if (display.iconUrl) {
          const image = document.createElement('img')
          image.src = display.iconUrl
          image.alt = iconName
          image.className = ['red', 'yellow', 'blue'].includes(iconName) ? 'inline-filter-custom-badge' : 'inline-filter-custom-icon'
          image.addEventListener('error', () => {
            console.warn(`Unable to render Aces icon "${iconName}" for rule filter "${segment.label}".`)
            image.replaceWith(document.createTextNode(iconName))
          })
          token.append(image)
        } else {
          token.append(document.createTextNode(iconName))
        }
      }
      token.append(document.createTextNode(part.postfix))
    }
    return token
  }
  const display = displayRuleListItem(segment, true)
  if (display.iconUrl) {
    const image = document.createElement('img')
    image.src = display.iconUrl
    image.alt = ''
    image.className = ['red', 'yellow', 'blue'].includes(display.iconName ?? '') ? 'inline-filter-badge' : 'inline-filter-icon'
    image.addEventListener('error', () => {
      console.warn(`Unable to render Aces icon "${display.iconName}" for rule filter "${display.originalLabel}".`)
      token.textContent = segment.label
    })
    token.append(image)
  }
  token.append(document.createTextNode(display.label))
  return token
}

function readSegments(): InlineTextSegment[] {
  const root = editor.value
  if (!root) return []
  const result: InlineTextSegment[] = []
  function addText(text: string): void {
    if (!text) return
    const previous = result[result.length - 1]
    if (previous?.type === 'text') previous.text += text
    else result.push({ type: 'text', text })
  }
  function visit(node: Node): void {
    const token = tokens.get(node)
    if (token) {
      result.push(token)
    } else if (node.nodeType === Node.TEXT_NODE) {
      addText(node.textContent ?? '')
    } else if (node instanceof HTMLElement) {
      if (node.tagName === 'BR') {
        let next = node.nextSibling
        while (next?.nodeType === Node.TEXT_NODE && !next.textContent) next = next.nextSibling
        if (next) addText('\n')
      } else {
        const block = node !== root && (node.tagName === 'DIV' || node.tagName === 'P')
        if (block && node.previousSibling) addText('\n')
        node.childNodes.forEach(visit)
      }
    }
  }
  visit(root)
  return result
}

function renderSegments(segments: InlineTextSegment[]): void {
  const root = editor.value
  if (!root) return
  root.replaceChildren(...segments.map((segment) => segment.type === 'text'
    ? document.createTextNode(segment.text)
    : makeToken(segment)))
}

function update(): void {
  const segments = readSegments()
  const text = inlineTextValue(segments)
  isEmpty.value = !text
  if (composing.value) return
  emit('update', text, segments)
}

function currentRange(): Range {
  const root = editor.value
  if (!root) throw new Error('The text field is not available.')
  const selection = window.getSelection()
  if (selection?.rangeCount && root.contains(selection.getRangeAt(0).commonAncestorContainer)) {
    return selection.getRangeAt(0)
  }
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  return range
}

function insertNode(node: Node, range: Range): void {
  const lastNode = node instanceof DocumentFragment ? node.lastChild : node
  if (!lastNode) throw new Error('There is nothing to insert.')
  range.deleteContents()
  range.insertNode(node)
  range.setStartAfter(lastNode)
  range.collapse(true)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
  editor.value?.focus()
  update()
}

function dropRange(event: DragEvent): Range {
  const root = editor.value
  const position = document.caretPositionFromPoint?.(event.clientX, event.clientY)
  let range: Range | null = null
  if (root && position && root.contains(position.offsetNode)) {
    range = document.createRange()
    range.setStart(position.offsetNode, position.offset)
    range.collapse(true)
  } else {
    const fallback = document.caretRangeFromPoint?.(event.clientX, event.clientY)
    if (root && fallback && root.contains(fallback.commonAncestorContainer)) range = fallback
  }
  if (!range) return currentRange()
  let node: Node | null = range.startContainer
  while (node && node !== root) {
    if (tokens.has(node) && node instanceof HTMLElement) {
      const bounds = node.getBoundingClientRect()
      if (event.clientX < bounds.left + bounds.width / 2) range.setStartBefore(node)
      else range.setStartAfter(node)
      range.collapse(true)
      break
    }
    node = node.parentNode
  }
  return range
}

function allowDrop(event: DragEvent): void {
  if (props.disabled) return
  if (event.dataTransfer?.types.includes(filterDragType)) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  } else if (event.dataTransfer?.types.includes('text/plain')) {
    event.preventDefault()
  }
}

function drop(event: DragEvent): void {
  event.preventDefault()
  if (props.disabled) return
  const data = event.dataTransfer?.getData(filterDragType)
  if (!data) {
    const text = event.dataTransfer?.getData('text/plain')
    if (text) insertNode(document.createTextNode(props.multiline ? text : text.replace(/[\r\n]+/g, ' ')), dropRange(event))
    return
  }
  insertFilter(data, dropRange(event))
}

function paste(event: ClipboardEvent): void {
  event.preventDefault()
  if (props.disabled) return
  const text = event.clipboardData?.getData('text/plain')
  if (text) insertNode(document.createTextNode(props.multiline ? text : text.replace(/[\r\n]+/g, ' ')), currentRange())
}

function insertFilter(data: string, range = currentRange()): void {
  if (props.disabled) return
  try {
    const result = props.resolveFilter(data)
    const segments = Array.isArray(result) ? result : [result]
    const fragment = document.createDocumentFragment()
    for (const segment of segments) {
      if (segment.type === 'text') {
        if (segment.text) fragment.append(document.createTextNode(segment.text))
      } else {
        fragment.append(makeToken(segment))
      }
    }
    insertNode(fragment, range)
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to insert the filter.')
  }
}

defineExpose({ insertFilter })

onMounted(() => renderSegments(effectiveInlineText(props.text, props.segments)))
watch(() => [props.text, props.segments] as const, ([text, segments]) => {
  const expected = effectiveInlineText(text, segments)
  if (JSON.stringify(readSegments()) !== JSON.stringify(expected)) renderSegments(expected)
  isEmpty.value = !text
})
</script>

<template>
  <div
    ref="editor"
    role="textbox"
    :aria-label="label"
    :aria-multiline="multiline ? 'true' : undefined"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-placeholder="placeholder"
    :data-placeholder="isEmpty ? placeholder : undefined"
    :contenteditable="disabled ? 'false' : 'true'"
    class="inline-filter-text min-w-0 rounded border border-transparent bg-white opacity-80 px-1 py-0.5 text-black hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
    :class="{ multiline }"
    @input="update"
    @compositionstart="composing = true"
    @compositionend="composing = false; update()"
    @keydown.enter="!multiline && !$event.isComposing && $event.preventDefault()"
    @paste="paste"
    @dragover="allowDrop"
    @drop.stop="drop"
  ></div>
</template>

<style scoped>
.inline-filter-text {
  min-height: calc(1.5em + 0.25rem + 2px);
  white-space: pre;
  overflow-x: auto;
  overflow-y: auto;
}

.inline-filter-text.multiline {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.inline-filter-text[data-placeholder]:not(:focus)::before {
  content: attr(data-placeholder);
  color: #94a3b8;
  pointer-events: none;
}

.inline-filter-text :deep(.inline-filter) {
  display: inline;
  white-space: nowrap;
}

.inline-filter-text :deep(.inline-filter-icon),
.inline-filter-text :deep(.inline-filter-badge),
.inline-filter-text :deep(.inline-filter-custom-icon),
.inline-filter-text :deep(.inline-filter-custom-badge) {
  display: inline-block;
  height: 1em;
  width: 1em;
  vertical-align: middle;
}

.inline-filter-text :deep(.inline-filter-icon),
.inline-filter-text :deep(.inline-filter-badge) {
  margin-right: 0.25em;
}

.inline-filter-text :deep(.inline-filter-badge),
.inline-filter-text :deep(.inline-filter-custom-badge) {
  width: 2.5em;
}
</style>
