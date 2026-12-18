<script setup lang="ts">
import type { InlineTextSegment } from '../../infrastructure/indexeddb/dto/card'
import InlineFilterText from './InlineFilterText.vue'

const props = defineProps<{
  label: string
  items: string[]
  segments?: (InlineTextSegment[] | null)[]
  maxItems?: number
  disabled?: boolean
  resolveFilter: (data: string) => InlineTextSegment
}>()
const emit = defineEmits<{
  update: [items: string[], segments: (InlineTextSegment[] | null)[]]
  error: [message: string]
}>()

function currentSegments(): (InlineTextSegment[] | null)[] {
  return props.items.map((_, index) => props.segments?.[index] ?? null)
}

function updateItem(index: number, text: string, value: InlineTextSegment[]): void {
  const items = [...props.items]
  const segments = currentSegments()
  items[index] = text
  segments[index] = value
  emit('update', items, segments)
}

function removeItem(index: number): void {
  emit('update', props.items.filter((_, i) => i !== index), currentSegments().filter((_, i) => i !== index))
}
</script>

<template>
  <section class="grid gap-1">
    <div class="flex items-center justify-between gap-2">
      <h4 class="m-0 font-semibold uppercase tracking-wider text-violet-200">{{ label }}</h4>
      <button
        type="button"
        class="rounded px-1 text-violet-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300"
        :aria-label="`Add ${label} item`"
        :disabled="disabled || (maxItems !== undefined && items.length >= maxItems)"
        :title="maxItems !== undefined && items.length >= maxItems ? `Maximum of ${maxItems} items` : undefined"
        @click="emit('update', [...items, ''], [...currentSegments(), null])"
      >+</button>
    </div>
    <div v-for="(item, index) in items" :key="index" class="group flex items-center gap-1">
      <InlineFilterText
        :text="item"
        :segments="segments?.[index]"
        :disabled="disabled"
        :label="`${label} ${index + 1}`"
        :resolve-filter="resolveFilter"
        class="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-violet-50 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
        @update="(text, value) => updateItem(index, text, value)"
        @error="emit('error', $event)"
      />
      <button
        type="button"
        :disabled="disabled"
        class="rounded px-1 text-violet-200 opacity-0 focus:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed"
        :aria-label="`Remove ${label} ${index + 1}`"
        @click="removeItem(index)"
      >×</button>
    </div>
  </section>
</template>

<style scoped>
h4,
:deep(.inline-filter-text) {
  font-size: 0.65rem;
}
</style>
