<script setup lang="ts">
import { filterDragType } from '../../application/commanderFilters'
import type { FilterDrag } from '../../application/commanderFilters'
import type { RuleFilterDto, RuleFilterType } from '../../infrastructure/indexeddb/dto/card'
import RuleFilterItem from '../atoms/RuleFilterItem.vue'

const props = defineProps<{
  filters: RuleFilterDto[]
  selectedId: string | null
  disabled?: boolean
  description?: string
  filterTypes?: RuleFilterType[]
}>()
const emit = defineEmits<{ select: [id: string]; drop: [data: string] }>()

function canUseFilter(filter: RuleFilterDto): boolean {
  return (props.filterTypes ?? ['combat']).includes(filter.type)
}

function startDragging(event: DragEvent, filter: RuleFilterDto): void {
  if (props.disabled) return
  const payload: FilterDrag = { kind: 'library', filterId: filter.id }
  event.dataTransfer?.setData(filterDragType, JSON.stringify(payload))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
}

function allowDrop(event: DragEvent): void {
  if (!props.disabled && event.dataTransfer?.types.includes(filterDragType)) event.preventDefault()
}

function drop(event: DragEvent): void {
  if (props.disabled) return
  const data = event.dataTransfer?.getData(filterDragType)
  if (data) emit('drop', data)
}
</script>

<template>
  <section aria-label="Available filters" class="min-w-0 rounded-2xl border border-violet-300/20 bg-white/5 p-4" @dragover="allowDrop" @drop.prevent="drop">
    <h3 class="m-0 text-base font-bold text-violet-50">Available filters</h3>
    <p class="mt-1 text-xs text-slate-300">{{ props.description ?? 'Drag a filter to a card, or select one and use a + button. Drag a card filter back here to remove it.' }}</p>
    <p v-if="props.filters.length === 0" class="text-sm text-slate-300">No filters available.</p>
    <ul v-else class="m-0 flex max-h-[34rem] list-none flex-wrap content-start gap-1.5 overflow-y-auto p-0 pt-3">
      <li v-for="filter in props.filters" :key="filter.id" class="max-w-full">
        <button
          type="button"
          :draggable="!props.disabled && canUseFilter(filter)"
          :disabled="props.disabled || !canUseFilter(filter)"
          :aria-pressed="props.selectedId === filter.id"
          :title="!canUseFilter(filter) ? `${filter.type === 'movement' ? 'Movement' : 'Combat'} filters cannot be used here.` : filter.label"
          class="max-w-full cursor-grab rounded-lg border px-1.5 py-1 text-left text-xs text-violet-50 hover:bg-violet-400/10 focus-visible:outline focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
          :class="props.selectedId === filter.id ? 'border-violet-300 bg-violet-400/20' : 'border-violet-300/20 bg-white/5'"
          @click="emit('select', filter.id)"
          @dragstart="startDragging($event, filter)"
        >
          <RuleFilterItem :item="filter" rule-filters />
        </button>
      </li>
    </ul>
    <slot />
  </section>
</template>
