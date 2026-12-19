<script setup lang="ts">
import { computed, ref } from 'vue'
import { filterDragType, maxCommanderGroupFilters } from '../../application/commanderFilters'
import type { FilterDrag } from '../../application/commanderFilters'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import RuleFilterItem from './RuleFilterItem.vue'

const props = defineProps<{
  label: string
  field: string
  items: string[]
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  maxItems?: number
  hideHeading?: boolean
  appearance?: 'default' | 'light'
}>()
const emit = defineEmits<{
  drop: [field: string, index: number, data: string]
  remove: [field: string, index: number]
  move: [field: string, sourceIndex: number, targetIndex: number]
  addSelected: [field: string]
}>()
const controlsOnRight = ref<number | null>(null)
const maxItems = computed(() => props.maxItems ?? maxCommanderGroupFilters)

function displayItem(value: string): string | RuleFilterDto {
  return props.filters.find((filter) => filter.id === value)
    ?? props.filters.find((filter) => filter.label === value)
    ?? value
}

function isCustomFilter(value: string): boolean {
  return !!props.filters.find((filter) => filter.id === value)?.customParts
}

function startDragging(event: DragEvent, index: number, value: string): void {
  const payload: FilterDrag<string> = { kind: 'card', field: props.field, index, value }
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
    class="min-w-0 rounded-lg border p-1"
    :class="appearance === 'light' ? 'border-black/20 bg-[#e6c9a5]' : 'border-violet-300/20 bg-white/5'"
    :aria-label="`${label} filters`"
    @dragover.prevent
    @drop.prevent="drop($event, items.length)"
  >
    <div v-if="!hideHeading || selectedFilter" class="relative flex items-start justify-between gap-1">
      <h4
        v-if="!hideHeading"
        class="m-0 min-w-0 break-words text-[0.8rem] font-semibold uppercase"
        :class="[appearance === 'light' ? 'text-black' : 'text-violet-200', { 'flex-1': $slots.header }]"
      ><slot name="header">{{ label }}</slot></h4>
      <button
        v-if="selectedFilter"
        type="button"
        class="rounded px-1 focus-visible:outline"
        :class="[
          appearance === 'light' ? 'text-black hover:bg-black/10 focus-visible:outline-black' : 'text-violet-200 hover:bg-white/10 focus-visible:outline-violet-300',
          { 'absolute right-0': hideHeading || $slots.header },
        ]"
        :aria-label="`Add selected filter to ${label}`"
        :disabled="items.length >= maxItems"
        :title="items.length >= maxItems ? (maxItems === 6 ? 'Maximum of six filters' : `Maximum of ${maxItems} filters`) : undefined"
        @click="emit('addSelected', field)"
      >+</button>
    </div>
    <p v-if="items.length === 0" class="my-1 text-xs" :class="appearance === 'light' ? 'text-black/60' : 'text-slate-400'">Drop filters here</p>
    <ol v-else class="m-0 flex list-none flex-col items-start gap-1 p-0 pt-1">
      <li
        v-for="(item, index) in items"
        :key="`${index}-${item}`"
        draggable="true"
        class="group relative max-w-full cursor-grab rounded px-1 py-0.5 text-xs active:cursor-grabbing"
        :class="[appearance === 'light' ? 'bg-white/35 text-black' : 'bg-white/5 text-violet-50', isCustomFilter(item) ? 'min-h-6' : 'h-6']"
        @mouseenter="positionControls($event, index)"
        @focusin="positionControls($event, index)"
        @dragstart="startDragging($event, index, item)"
        @dragover.prevent
        @drop.stop.prevent="drop($event, index)"
      >
        <span class="block" :class="isCustomFilter(item) ? 'break-words' : 'truncate'" :title="typeof displayItem(item) === 'string' ? item : undefined">
          <RuleFilterItem :item="displayItem(item)" rule-filters />
        </span>
        <div
          data-filter-controls
          class="pointer-events-none absolute top-0 z-20 flex min-h-full min-w-full rounded text-sm opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
          :class="[
            appearance === 'light' ? 'bg-[#c6a57d] text-black' : 'bg-[#2a2437] text-violet-200',
            controlsOnRight === index ? 'left-full' : 'right-full',
          ]"
        >
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline" :class="appearance === 'light' ? 'focus-visible:outline-black' : 'focus-visible:outline-violet-300'" :disabled="index === 0" :aria-label="`Move ${label} filter ${index + 1} up`" @click="emit('move', field, index, index - 1)">↑</button>
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline" :class="appearance === 'light' ? 'focus-visible:outline-black' : 'focus-visible:outline-violet-300'" :disabled="index === items.length - 1" :aria-label="`Move ${label} filter ${index + 1} down`" @click="emit('move', field, index, index + 2)">↓</button>
          <button type="button" class="min-h-7 min-w-7 flex-1 rounded hover:bg-white/10 focus-visible:outline" :class="appearance === 'light' ? 'focus-visible:outline-black' : 'focus-visible:outline-violet-300'" :aria-label="`Remove ${label} filter ${index + 1}`" @click="emit('remove', field, index)">×</button>
        </div>
      </li>
    </ol>
  </section>
</template>
