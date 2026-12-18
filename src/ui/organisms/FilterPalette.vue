<script setup lang="ts">
import { filterDragType } from '../../application/commanderFilters'
import type { FilterDrag } from '../../application/commanderFilters'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import RuleFilterItem from '../atoms/RuleFilterItem.vue'

defineProps<{ filters: RuleFilterDto[]; selectedId: string | null }>()
const emit = defineEmits<{ select: [id: string]; drop: [data: string] }>()

function startDragging(event: DragEvent, filter: RuleFilterDto): void {
  const payload: FilterDrag = { kind: 'library', filterId: filter.id }
  event.dataTransfer?.setData(filterDragType, JSON.stringify(payload))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
}

function allowDrop(event: DragEvent): void {
  if (event.dataTransfer?.types.includes(filterDragType)) event.preventDefault()
}

function drop(event: DragEvent): void {
  const data = event.dataTransfer?.getData(filterDragType)
  if (data) emit('drop', data)
}
</script>

<template>
  <section aria-label="Available filters" class="min-w-0 rounded-2xl border border-violet-300/20 bg-white/5 p-4" @dragover="allowDrop" @drop.prevent="drop">
    <h3 class="m-0 text-base font-bold text-violet-50">Available filters</h3>
    <p class="mt-1 text-xs text-slate-300">Drag a filter to a card, or select one and use a + button. Drag a card filter back here to remove it.</p>
    <p v-if="filters.length === 0" class="text-sm text-slate-300">No filters available.</p>
    <ul v-else class="m-0 flex max-h-[34rem] list-none flex-wrap content-start gap-1.5 overflow-y-auto p-0 pt-3">
      <li v-for="filter in filters" :key="filter.id" class="max-w-full">
        <button
          type="button"
          :draggable="filter.type === 'combat'"
          :disabled="filter.type !== 'combat'"
          :aria-pressed="selectedId === filter.id"
          :title="filter.type !== 'combat' ? 'Movement filters cannot be used on commander cards.' : filter.label"
          class="max-w-full cursor-grab rounded-lg border px-1.5 py-1 text-left text-xs text-violet-50 hover:bg-violet-400/10 focus-visible:outline focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
          :class="selectedId === filter.id ? 'border-violet-300 bg-violet-400/20' : 'border-violet-300/20 bg-white/5'"
          @click="emit('select', filter.id)"
          @dragstart="startDragging($event, filter)"
        >
          <RuleFilterItem :item="filter" rule-filters />
        </button>
      </li>
    </ul>
  </section>
</template>
