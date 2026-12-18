<script setup lang="ts">
import { ref } from 'vue'
import { filterDragType, maxCommanderGroupFilters } from '../../application/commanderFilters'
import type { CommanderFilterField, FilterDrag } from '../../application/commanderFilters'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import RuleFilterItem from './RuleFilterItem.vue'

const props = defineProps<{
  label: string
  field: CommanderFilterField
  items: string[]
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
}>()
const emit = defineEmits<{
  drop: [field: CommanderFilterField, index: number, data: string]
  remove: [field: CommanderFilterField, index: number]
  move: [field: CommanderFilterField, sourceIndex: number, targetIndex: number]
  addSelected: [field: CommanderFilterField]
}>()
const controlsOnRight = ref<number | null>(null)

function displayItem(value: string): string | RuleFilterDto {
  return props.filters.find((filter) => filter.id === value)
    ?? props.filters.find((filter) => filter.label === value)
    ?? value
}

function startDragging(event: DragEvent, index: number, value: string): void {
  const payload: FilterDrag = { kind: 'card', field: props.field, index, value }
  event.dataTransfer?.setData(filterDragType, JSON.stringify(payload))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove'
}

function drop(event: DragEvent, index: number): void {
  const data = event.dataTransfer?.getData(filterDragType)
  if (data) emit('drop', props.field, index, data)
}

function positionControls(event: Event, index: number): void {
  const item = event.currentTarget
  if (!(item instanceof HTMLElement)) throw new Error('Expected a filter item.')
  const controls = item.querySelector<HTMLElement>('[data-filter-controls]')
  if (!controls) throw new Error('Expected filter controls.')
  const card = item.closest('article')
  const leftEdge = card && getComputedStyle(card).overflowX !== 'visible'
    ? Math.max(0, card.getBoundingClientRect().left)
    : 0
  controlsOnRight.value = item.getBoundingClientRect().left - leftEdge < controls.getBoundingClientRect().width ? index : null
}
</script>

<template>
  <section
    class="min-w-0 rounded-lg border border-violet-300/20 bg-white/5 p-1"
    :aria-label="`${label} filters`"
    @dragover.prevent
    @drop.prevent="drop($event, items.length)"
  >
    <div class="relative flex items-start justify-between gap-1">
      <h4 class="m-0 min-w-0 break-words text-[0.8rem] font-semibold uppercase text-violet-200" :class="{ 'flex-1': $slots.header }"><slot name="header">{{ label }}</slot></h4>
      <button
        v-if="selectedFilter"
        type="button"
        class="rounded px-1 text-violet-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300"
        :class="{ 'absolute right-0': $slots.header }"
        :aria-label="`Add selected filter to ${label}`"
        :disabled="items.length >= maxCommanderGroupFilters"
        :title="items.length >= maxCommanderGroupFilters ? 'Maximum of six filters' : undefined"
        @click="emit('addSelected', field)"
      >+</button>
    </div>
    <p v-if="items.length === 0" class="my-1 text-xs text-slate-400">Drop filters here</p>
    <ol v-else class="m-0 flex list-none flex-col items-start gap-1 p-0 pt-1">
      <li
        v-for="(item, index) in items"
        :key="`${index}-${item}`"
        draggable="true"
        class="group relative h-6 max-w-full cursor-grab rounded bg-white/5 px-1 py-0.5 text-xs text-violet-50 active:cursor-grabbing"
        @mouseenter="positionControls($event, index)"
        @focusin="positionControls($event, index)"
        @dragstart="startDragging($event, index, item)"
        @dragover.prevent
        @drop.stop.prevent="drop($event, index)"
      >
        <span class="block truncate" :title="typeof displayItem(item) === 'string' ? item : undefined">
          <RuleFilterItem :item="displayItem(item)" rule-filters />
        </span>
        <div
          data-filter-controls
          class="pointer-events-none absolute top-0 z-20 flex min-h-full min-w-full rounded bg-[#2a2437] text-sm text-violet-200 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
          :class="controlsOnRight === index ? 'left-full' : 'right-full'"
        >
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300" :disabled="index === 0" :aria-label="`Move ${label} filter ${index + 1} up`" @click="emit('move', field, index, index - 1)">↑</button>
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300" :disabled="index === items.length - 1" :aria-label="`Move ${label} filter ${index + 1} down`" @click="emit('move', field, index, index + 2)">↓</button>
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300" :aria-label="`Remove ${label} filter ${index + 1}`" @click="emit('remove', field, index)">×</button>
        </div>
      </li>
    </ol>
  </section>
</template>
