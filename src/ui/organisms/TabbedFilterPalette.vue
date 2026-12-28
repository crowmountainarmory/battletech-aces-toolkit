<script setup lang="ts">
import { computed, reactive, ref, useId } from 'vue'
import type { CustomMovementFilterPart, RuleFilterDto, RuleFilterType } from '../../infrastructure/indexeddb/dto/card'
import type { RuleFilterGroup } from '../../application/ruleFilterGroups'
import FilterPalette from './FilterPalette.vue'
import CustomMovementFilterEditor from './CustomMovementFilterEditor.vue'

const props = withDefaults(defineProps<{
  filters: RuleFilterDto[]
  selectedId: string | null
  label?: string
  description?: string
  disabled?: boolean
  allowedTypes?: RuleFilterType[]
  defaultType?: RuleFilterType
  allowCustom?: boolean
  saveCustom?: (type: RuleFilterType, name: string, parts: CustomMovementFilterPart[], group?: RuleFilterGroup) => Promise<void>
}>(), {
  label: 'Filter type',
  allowedTypes: () => ['combat'],
  defaultType: 'combat',
})
const emit = defineEmits<{
  select: [id: string | null]
  drop: [data: string]
}>()

const filterType = ref(props.defaultType)
const editingCustom = reactive<Record<RuleFilterType, boolean>>({ movement: false, combat: false })
const customTypes = computed(() => (['movement', 'combat'] as const).filter((type) => props.allowCustom && props.allowedTypes.includes(type)))
const movementTab = ref<HTMLButtonElement | null>(null)
const combatTab = ref<HTMLButtonElement | null>(null)
const idPrefix = useId()
const movementTabId = `${idPrefix}-movement-tab`
const combatTabId = `${idPrefix}-combat-tab`
const panelId = `${idPrefix}-filter-panel`
const visibleFilters = computed(() => props.filters.filter((filter) => filter.type === filterType.value))
const visibleSelectedId = computed(() => {
  const selected = props.filters.find((filter) => filter.id === props.selectedId)
  return selected?.type === filterType.value ? selected.id : null
})

function selectFilterType(type: RuleFilterType): void {
  filterType.value = type
  const selected = props.filters.find((filter) => filter.id === props.selectedId)
  if (selected && selected.type !== type) emit('select', null)
}

function handleTabKeydown(event: KeyboardEvent, currentType: RuleFilterType): void {
  let nextType: RuleFilterType
  if (event.key === 'ArrowRight') nextType = currentType === 'movement' ? 'combat' : 'movement'
  else if (event.key === 'ArrowLeft') nextType = currentType === 'combat' ? 'movement' : 'combat'
  else if (event.key === 'Home') nextType = 'movement'
  else if (event.key === 'End') nextType = 'combat'
  else return
  event.preventDefault()
  selectFilterType(nextType)
  const tab = nextType === 'movement' ? movementTab.value : combatTab.value
  tab?.focus()
}

function selectFilter(id: string): void {
  if (!visibleFilters.value.some((filter) => filter.id === id && props.allowedTypes.includes(filter.type))) return
  emit('select', props.selectedId === id ? null : id)
}
</script>

<template>
  <div>
    <div class="mb-2 flex gap-1 border-b border-violet-300/20" role="tablist" :aria-label="label">
      <button
        :id="movementTabId"
        ref="movementTab"
        type="button"
        role="tab"
        :aria-controls="panelId"
        :aria-selected="filterType === 'movement'"
        :tabindex="filterType === 'movement' ? 0 : -1"
        class="rounded-t-lg border-b-2 px-3 py-2 text-sm font-bold"
        :class="filterType === 'movement' ? 'border-amber-300 text-amber-100' : 'border-transparent text-slate-400 hover:text-violet-100'"
        @click="selectFilterType('movement')"
        @keydown="handleTabKeydown($event, 'movement')"
      >Movement filters</button>
      <button
        :id="combatTabId"
        ref="combatTab"
        type="button"
        role="tab"
        :aria-controls="panelId"
        :aria-selected="filterType === 'combat'"
        :tabindex="filterType === 'combat' ? 0 : -1"
        class="rounded-t-lg border-b-2 px-3 py-2 text-sm font-bold"
        :class="filterType === 'combat' ? 'border-red-300 text-red-100' : 'border-transparent text-slate-400 hover:text-violet-100'"
        @click="selectFilterType('combat')"
        @keydown="handleTabKeydown($event, 'combat')"
      >Combat filters</button>
    </div>
    <div
      :id="panelId"
      role="tabpanel"
      tabindex="0"
      :aria-labelledby="filterType === 'movement' ? movementTabId : combatTabId"
    >
      <FilterPalette
        :filters="visibleFilters"
        :selected-id="visibleSelectedId"
        :disabled="disabled"
        :description="description"
        :filter-types="allowedTypes"
        @select="selectFilter"
        @drop="emit('drop', $event)"
      >
        <template v-for="type in customTypes" :key="type">
          <div v-if="editingCustom[type] || filterType === type" v-show="filterType === type">
            <button v-if="!editingCustom[type]" type="button" :disabled="disabled" class="mt-2 rounded-lg border border-amber-300/40 bg-amber-700 px-3 py-2 text-sm text-amber-100 disabled:opacity-50" @click="editingCustom[type] = true">Create custom {{ type }} filter</button>
            <CustomMovementFilterEditor v-else-if="saveCustom" :type="type" :filters="filters" :save="(name, parts, group) => saveCustom!(type, name, parts, group)" @close="editingCustom[type] = false" />
          </div>
        </template>
      </FilterPalette>
    </div>
  </div>
</template>
