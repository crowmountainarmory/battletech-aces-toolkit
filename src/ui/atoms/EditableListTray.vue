<script setup lang="ts">
import { ref } from 'vue'
import RuleFilterItem from './RuleFilterItem.vue'
import { displayRuleListItem } from './ruleFilterIcons'

const props = withDefaults(
  defineProps<{
    label?: string
    addLabel?: string
    reorderable?: boolean
    ruleFilters?: boolean
  }>(),
  {
    addLabel: 'Add item',
    reorderable: false,
  },
)

const items = defineModel<string[]>('items', { default: () => [] })

const draft = ref<string | null>(null)
const draggedIndex = ref<number | null>(null)

function startAdding(): void {
  draft.value = ''
}

function commitDraft(): void {
  const value = draft.value?.trim()

  if (value) {
    items.value = [...items.value, value]
  }

  draft.value = null
}

function cancelDraft(): void {
  draft.value = null
}

function removeItem(index: number): void {
  items.value = items.value.filter((_, itemIndex) => itemIndex !== index)
}

function startDragging(index: number, event: DragEvent): void {
  if (!props.reorderable) return

  draggedIndex.value = index
  event.dataTransfer?.setData('text/plain', String(index))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function dropItem(index: number): void {
  const sourceIndex = draggedIndex.value
  draggedIndex.value = null

  if (sourceIndex === null || sourceIndex === index) return

  const reorderedItems = [...items.value]
  const [draggedItem] = reorderedItems.splice(sourceIndex, 1)
  reorderedItems.splice(index, 0, draggedItem)
  items.value = reorderedItems
}
</script>

<template>
  <div class="grid min-w-0 gap-1.5">
    <p v-if="label" class="m-0 text-[0.56rem] uppercase tracking-widest text-violet-200">
      {{ label }}
    </p>
    <div class="flex flex-wrap gap-1.5">
      <div
        v-for="(item, index) in items"
        :key="`${index}-${item}`"
        :draggable="reorderable"
        class="group relative rounded-md border border-violet-300/30 bg-white/5 px-2 py-1 text-[0.68rem] text-violet-50"
        :class="reorderable ? 'cursor-grab active:cursor-grabbing' : ''"
        @dragstart="startDragging(index, $event)"
        @dragover.prevent
        @drop.prevent="dropItem(index)"
        @dragend="draggedIndex = null"
      >
        <RuleFilterItem :item="item" :rule-filters="ruleFilters" />
        <button
          class="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-[0.55rem] leading-none text-white opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100"
          type="button"
          :aria-label="`Remove ${displayRuleListItem(item, ruleFilters ?? false).originalLabel}`"
          @click="removeItem(index)"
        >
          ×
        </button>
      </div>

      <input
        v-if="draft !== null"
        v-model="draft"
        class="w-24 rounded-md border border-violet-300/40 bg-transparent px-2 py-1 text-[0.68rem] text-violet-50 outline-none focus:border-violet-200"
        type="text"
        autofocus
        @keydown.enter="commitDraft"
        @keydown.esc="cancelDraft"
        @blur="commitDraft"
      />
      <button
        v-else
        class="rounded-md border border-dashed border-violet-300/40 px-2 py-1 text-[0.68rem] text-violet-300 transition hover:border-violet-200 hover:text-violet-50"
        type="button"
        @click="startAdding"
      >
        + {{ addLabel }}
      </button>
    </div>
  </div>
</template>
