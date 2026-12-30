<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { RuleFilterGroup } from '../../application/ruleFilterGroups'
import { maxActionCardCombatFilters, maxActionCardMovementFilters, maxActionCardOverheatEntries, maxMovementTargetFilters, moveActionCardMovementFilter, resolveActionCardConditionFilter, updateActionCardOrderNumber, updateActionCardRole } from '../../application/actionCards'
import { insertRuleFilter, maxCommanderGroupFilters, moveRuleFilter, parseFilterDrag } from '../../application/commanderFilters'
import type { ActionCardDetailsDto, CustomMovementFilterPart, InlineTextSegment, MovementFilterDto, RuleFilterDto, RuleFilterType } from '../../infrastructure/indexeddb/dto/card'
import FilterZone from '../atoms/FilterZone.vue'
import InlineFilterText from '../atoms/InlineFilterText.vue'
import InlineTextList from '../atoms/InlineTextList.vue'
import TabbedFilterPalette from './TabbedFilterPalette.vue'

const props = defineProps<{
  details: ActionCardDetailsDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  busy?: boolean
  printSide?: 'movement' | 'combat'
  saveCustom?: (type: RuleFilterType, name: string, parts: CustomMovementFilterPart[], group?: RuleFilterGroup) => Promise<void>
}>()
const emit = defineEmits<{
  update: [details: ActionCardDetailsDto]
  error: [message: string]
  selectFilter: [id: string | null]
}>()

const actionFilterTypes: RuleFilterType[] = ['movement', 'combat']
const movementFilterIds = computed(() => props.details.movementFilters.map((filter) => filter.id))
const filterGroupIds = computed(() => [
  ...movementFilterIds.value,
  ...movementFilterIds.value.map(targetFilterField),
  props.details.combatCard.id,
])
const combatOrderNumberDirty = ref(
  props.details.combatCard.defaultOrderNumber !== null
    && props.details.combatCard.defaultOrderNumber !== props.details.movementCard.defaultOrderNumber,
)

watch(() => props.details.actionCard.id, () => {
  combatOrderNumberDirty.value = props.details.combatCard.defaultOrderNumber !== null
    && props.details.combatCard.defaultOrderNumber !== props.details.movementCard.defaultOrderNumber
})

function movementFilterTitle(filter: MovementFilterDto, index: number): string {
  return filter.profile.trim() || `Movement filter ${index + 1}`
}

function formatOrderNumber(orderNumber: number): string {
  return String(orderNumber).padStart(3, '0')
}

function selectOrderNumber(event: Event): void {
  if (!(event.currentTarget instanceof HTMLInputElement)) {
    throw new Error('Expected an order number input.')
  }
  event.currentTarget.select()
}

function orderNumberValue(event: Event, previousValue: number): number | null {
  const value = inputValue(event)
  if (/^\d{1,3}$/.test(value)) return Number(value)
  emit('error', 'Order number must contain one to three digits.')
  if (event.target instanceof HTMLInputElement) event.target.value = formatOrderNumber(previousValue)
  return null
}

function inputValue(event: Event): string {
  const target = event.target
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) {
    throw new Error('Expected an Action Card input.')
  }
  return target.value
}

function updateRole(event: Event): void {
  emit('update', updateActionCardRole(props.details, inputValue(event)))
}

function updateMovementOrderNumber(event: Event): void {
  const value = orderNumberValue(event, props.details.movementCard.defaultOrderNumber)
  if (value === null) return
  emit('update', updateActionCardOrderNumber(props.details, 'movement', value, !combatOrderNumberDirty.value))
  emit('error', '')
}

function markCombatOrderNumberDirty(): void {
  combatOrderNumberDirty.value = true
}

function updateCombatOrderNumber(event: Event): void {
  const previousValue = props.details.combatCard.defaultOrderNumber ?? props.details.movementCard.defaultOrderNumber
  const value = orderNumberValue(event, previousValue)
  if (value === null) {
    combatOrderNumberDirty.value = props.details.combatCard.defaultOrderNumber !== null
      && props.details.combatCard.defaultOrderNumber !== props.details.movementCard.defaultOrderNumber
    return
  }
  combatOrderNumberDirty.value = true
  emit('update', updateActionCardOrderNumber(props.details, 'combat', value))
  emit('error', '')
}

function updateMovementFilter(index: number, patch: Partial<MovementFilterDto>): void {
  emit('update', {
    ...props.details,
    movementFilters: props.details.movementFilters.map((filter, filterIndex) =>
      filterIndex === index ? { ...filter, ...patch } : filter),
  })
}

function addMovementFilter(): void {
  if (props.details.movementFilters.length >= maxActionCardMovementFilters) {
    emit('error', 'A movement side can contain at most four filters.')
    return
  }
  const timestamp = new Date().toISOString()
  const movementFilters = props.details.movementFilters.map((filter) => ({ ...filter }))
  const addedFilter: MovementFilterDto = {
    id: crypto.randomUUID(),
    movementCardId: props.details.movementCard.id,
    profile: 'balanced',
    condition: null,
    targetFilterIds: [],
    sortOrder: movementFilters.length,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  movementFilters.push(addedFilter)
  emit('update', {
    ...props.details,
    movementFilters,
    movementFilterActions: { ...props.details.movementFilterActions, [addedFilter.id]: [] },
  })
  emit('error', '')
}

function removeMovementFilter(index: number): void {
  if (props.details.movementFilters.length <= 1) {
    emit('error', 'A movement side must keep at least one filter.')
    return
  }
  const movementFilters = props.details.movementFilters
    .filter((_, filterIndex) => filterIndex !== index)
    .map((filter, sortOrder) => ({ ...filter, sortOrder }))
  const movementFilterActions = Object.fromEntries(movementFilters.map((filter) => [
    filter.id,
    props.details.movementFilterActions[filter.id] ?? [],
  ]))
  emit('update', { ...props.details, movementFilters, movementFilterActions })
  emit('error', '')
}

function moveMovementFilter(index: number, direction: -1 | 1): void {
  try {
    emit('update', moveActionCardMovementFilter(props.details, index, index + direction))
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the movement filter.')
  }
}

function targetFilterField(id: string): string {
  return `target:${id}`
}

function groupItems(field: string): string[] {
  if (field === props.details.combatCard.id) {
    return props.details.combatFilterIds
  }
  const movementFilter = props.details.movementFilters.find((filter) => targetFilterField(filter.id) === field)
  if (movementFilter) return movementFilter.targetFilterIds
  return props.details.movementFilterActions[field] ?? []
}

function groupType(field: string): RuleFilterType | null {
  if (field === props.details.combatCard.id) return 'combat'
  if (props.details.movementFilters.some((filter) => targetFilterField(filter.id) === field)) return 'combat'
  return movementFilterIds.value.includes(field) ? 'movement' : null
}

function groupLimit(field: string): number {
  if (field === props.details.combatCard.id) return maxActionCardCombatFilters
  return props.details.movementFilters.some((filter) => targetFilterField(filter.id) === field)
    ? maxMovementTargetFilters : maxCommanderGroupFilters
}

function updateGroups(groups: Record<string, string[]>): void {
  const movementFilterActions = Object.fromEntries(movementFilterIds.value.map((id) => [id, groups[id] ?? []]))
  emit('update', {
    ...props.details,
    combatFilterIds: groups[props.details.combatCard.id] ?? [],
    movementFilters: props.details.movementFilters.map((filter) => ({
      ...filter,
      targetFilterIds: groups[targetFilterField(filter.id)] ?? [],
    })),
    movementFilterActions,
  })
  emit('error', '')
}

function addSelectedFilter(field: string): void {
  const type = groupType(field)
  const filter = props.selectedFilter
  if (!type || !filter || filter.type !== type) {
    emit('error', `Select an available ${type ?? 'matching'} filter first.`)
    return
  }
  try {
    const groups = Object.fromEntries(filterGroupIds.value.map((id) => [id, groupItems(id)]))
    updateGroups({
      ...groups,
      [field]: insertRuleFilter(
        groups[field] ?? [],
        (groups[field] ?? []).length,
        filter.id,
        groupLimit(field),
      ),
    })
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to add the filter.')
  }
}

function dropFilter(field: string, index: number, data: string): void {
  const drag = parseFilterDrag(data, filterGroupIds.value)
  if (!drag) {
    emit('error', 'The dragged filter could not be recognized.')
    return
  }
  const targetType = groupType(field)
  if (!targetType) {
    emit('error', 'The filter target is unavailable.')
    return
  }
  const groups = Object.fromEntries(filterGroupIds.value.map((id) => [id, groupItems(id)]))
  if (drag.kind === 'library') {
    const filter = props.filters.find((item) => item.id === drag.filterId)
    if (!filter) {
      emit('error', 'The dragged filter is no longer available.')
      return
    }
    if (filter.type !== targetType) {
      emit('error', `Only ${targetType} filters can be added here.`)
      return
    }
    try {
      updateGroups({
        ...groups,
        [field]: insertRuleFilter(
          groups[field] ?? [],
          index,
          filter.id,
          groupLimit(field),
        ),
      })
    } catch (error) {
      emit('error', error instanceof Error ? error.message : 'Unable to add the filter.')
    }
    return
  }
  if (groups[drag.field]?.[drag.index] !== drag.value) {
    emit('error', 'The dragged filter changed. Try again.')
    return
  }
  if (drag.field !== field) {
    const filter = props.filters.find((item) => item.id === drag.value)
    if (!filter) {
      emit('error', 'The dragged filter is no longer available.')
      return
    }
    if (filter.type !== targetType) {
      emit('error', `Only ${targetType} filters can be moved here.`)
      return
    }
  }
  if (groupType(drag.field) !== targetType) {
    emit('error', `Only ${targetType} filters can be moved here.`)
    return
  }
  try {
    updateGroups(moveRuleFilter(
      groups,
      drag.field,
      drag.index,
      field,
      index,
      groupLimit(field),
    ))
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the filter.')
  }
}

function removeFilter(field: string, index: number): void {
  const items = groupItems(field)
  if (!Number.isInteger(index) || index < 0 || index >= items.length) {
    emit('error', 'The filter position changed. Try again.')
    return
  }
  updateGroups({ ...Object.fromEntries(filterGroupIds.value.map((id) => [id, groupItems(id)])), [field]: items.filter((_, itemIndex) => itemIndex !== index) })
}

function moveFilter(field: string, sourceIndex: number, targetIndex: number): void {
  try {
    const groups = Object.fromEntries(filterGroupIds.value.map((id) => [id, groupItems(id)]))
    updateGroups(moveRuleFilter(groups, field, sourceIndex, field, targetIndex))
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the filter.')
  }
}

function dropFilterOnPalette(data: string): void {
  const drag = parseFilterDrag(data, filterGroupIds.value)
  if (!drag) {
    emit('error', 'The dragged filter could not be recognized.')
    return
  }
  if (drag.kind === 'library') return
  const items = groupItems(drag.field)
  if (items[drag.index] !== drag.value) {
    emit('error', 'The dragged filter changed. Try again.')
    return
  }
  removeFilter(drag.field, drag.index)
}

function updateOverheat(items: string[], segments: (InlineTextSegment[] | null)[]): void {
  emit('update', {
    ...props.details,
    combatCard: {
      ...props.details.combatCard,
      overheat: items,
      overheatInlineText: segments,
    },
  })
}

function resolveFilter(data: string): InlineTextSegment {
  const drag = parseFilterDrag(data)
  if (!drag || drag.kind !== 'library') {
    throw new Error('Only available rule filters can be inserted into overheat.')
  }
  const filter = props.filters.find((item) => item.id === drag.filterId && item.type === 'combat')
  if (!filter) throw new Error('The selected combat filter is no longer available.')
  return {
    type: 'filter',
    filterId: filter.id,
    label: filter.label,
    iconName: filter.iconName,
    ...(filter.customParts ? { customParts: filter.customParts.map((part) => ({ ...part })) } : {}),
  }
}

function resolveConditionFilter(data: string): InlineTextSegment {
  const groups = Object.fromEntries(filterGroupIds.value.map((id) => [id, groupItems(id)]))
  return resolveActionCardConditionFilter(data, groups, props.filters)
}

function reportError(message: string): void {
  emit('error', message)
}

function isLastMovementFilter(index: number): boolean {
  return props.details.movementFilters.length - 1 === index
}

</script>

<template>
  <section class="grid min-w-0 gap-4" :class="{ 'action-print-template': printSide }">
    <div class="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(12rem,0.75fr)_minmax(0,1.75fr)]">
      <TabbedFilterPalette
        v-if="!printSide"
        label="Action Card filter type"
        :filters="filters"
        :selected-id="selectedFilter?.id ?? null"
        :allowed-types="actionFilterTypes"
        default-type="combat"
        :allow-custom="!!saveCustom"
        :save-custom="saveCustom"
        description="Drag a filter to a matching Action Card group, or select it and use +. Drag a card filter back here to remove it."
        @select="emit('selectFilter', $event)"
        @drop="dropFilterOnPalette"
      />
      <div class="grid min-w-0 gap-4">
      <article
        v-if="!printSide || printSide === 'movement'"
        aria-label="Movement side"
        class="action-card-face aspect-7/5 w-full flex max-w-2xl flex-col overflow-y-auto rounded-2xl border border-[#d6b38a]/60 bg-gradient-to-b from-[#8b5e3c] to-[#49301f] p-3 text-[#fff3e0] shadow-lg sm:p-4"
      >
        <header class="mb-2 flex shrink-0 items-center justify-between gap-3">
          <div class="min-w-0">
            <label class="block min-w-0">
              <span class="sr-only">Movement side role</span>
              <input
                :value="details.actionCard.role"
                aria-label="Movement side role"
                :disabled="busy"
                autocomplete="off"
                class="w-full rounded border border-transparent bg-transparent px-1 text-4xl! font-black text-[#fff3e0] placeholder:text-[#f2d2ad]/70 hover:border-[#f2d2ad]/30 focus:border-[#f2d2ad]/60 focus:outline-none disabled:opacity-60"
                placeholder="New role"
                @input="updateRole"
              />
            </label>
            <p class="pl-8 text-xs font-bold uppercase tracking-wider text-[#f2d2ad]">Movement</p>
          </div>
          <input
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="3"
            pattern="[0-9]{1,3}"
            :value="formatOrderNumber(details.movementCard.defaultOrderNumber)"
            aria-label="Movement order number"
            :disabled="busy"
            class="inline-flex min-h-12 w-30 shrink-0 items-center justify-center rounded-md border-[#f2d2ad]/50 border-4 bg-white opacity-80 text-black font-bold px-3 py-1 text-center text-5xl! leading-none tabular-nums focus:border-[#fff3e0] focus:outline-none disabled:opacity-60"
            @click="selectOrderNumber"
            @change="updateMovementOrderNumber"
          />
        </header>

        <div class="flex min-h-0 min-w-0 flex-1 flex-nowrap gap-2">
          <div
            v-for="(filter, index) in details.movementFilters"
            :key="filter.id"
            class="movement-filter-card relative flex min-h-0 min-w-0 flex-1"
          >
            <fieldset
              :aria-label="movementFilterTitle(filter, index)"
              class="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 rounded-xl border border-[#f2d2ad]/30 bg-black/15 p-2"
            >
              <legend class="max-w-full px-1">
                <input
                  :value="filter.profile"
                  :aria-label="`Movement filter ${index + 1} name`"
                  :disabled="busy"
                  class="w-full min-w-0 rounded border border-[#f2d2ad]/20 bg-[#202020] px-1 py-1 text-center text-sm font-bold uppercase text-[#fff3e0] placeholder:text-[#f2d2ad]/70 hover:border-[#f2d2ad]/40 focus:border-[#f2d2ad]/60 focus:outline-none"
                  placeholder="Movement filter name"
                  @input="updateMovementFilter(index, { profile: inputValue($event) })"
                />
              </legend>
              <div
                data-filter-controls
                class="absolute -top-7 -right-2 z-20 flex min-h-7 min-w-7 rounded bg-[#392619] text-sm text-violet-200 transition-opacity"
              >
                <button
                  type="button"
                  class="min-h-7 min-w-7 flex-1 rounded px-1 hover:bg-black/20 focus-visible:outline focus-visible:outline-[#f2d2ad] disabled:opacity-40"
                  :disabled="busy || index === 0"
                  :aria-label="`Move ${movementFilterTitle(filter, index)} filter left`"
                  title="Move left"
                  @click="moveMovementFilter(index, -1)"
                >←</button>
                <button
                  type="button"
                  class="min-h-7 min-w-7 flex-1 rounded px-1 hover:bg-black/20 focus-visible:outline focus-visible:outline-[#f2d2ad] disabled:opacity-40"
                  :disabled="busy || index === details.movementFilters.length - 1"
                  :aria-label="`Move ${movementFilterTitle(filter, index)} filter right`"
                  title="Move right"
                  @click="moveMovementFilter(index, 1)"
                >→</button>
                <button
                  type="button"
                  class="min-h-7 min-w-7 flex-1 rounded px-1 hover:bg-black/20 focus-visible:outline focus-visible:outline-[#f2d2ad] disabled:opacity-40"
                  :disabled="busy || details.movementFilters.length <= 1"
                  :aria-label="`Remove ${movementFilterTitle(filter, index)} filter`"
                  title="Remove filter"
                  @click="removeMovementFilter(index)"
                >×</button>
              </div>
              <InlineFilterText
                v-if="!isLastMovementFilter(index)"
                :label="`${movementFilterTitle(filter, index)} condition`"
                placeholder="Add condition"
                :text="filter.condition ?? ''"
                :segments="filter.conditionInlineText"
                :disabled="busy"
                :resolve-filter="resolveConditionFilter"
                multiline
                class="min-w-0 rounded border border-[#f2d2ad]/30 bg-[#392619] px-1.5 py-1 text-xs text-[#fff3e0]"
                @update="(text, segments) => updateMovementFilter(index, { condition: text || null, conditionInlineText: segments })"
                @error="reportError"
              />
              <FilterZone
                placeholder="Drag and drop combat filters here"
                :label="`${movementFilterTitle(filter, index)} target`"
                :field="targetFilterField(filter.id)"
                :items="groupItems(targetFilterField(filter.id))"
                :filters="filters"
                :selected-filter="selectedFilter?.type === 'combat' ? selectedFilter : null"
                :max-items="maxMovementTargetFilters"
                hide-heading
                appearance="light"
                class="min-h-10 shrink-0"
                @drop="dropFilter"
                @remove="removeFilter"
                @move="moveFilter"
                @add-selected="addSelectedFilter"
              />
              <FilterZone
                placeholder="Drag and drop movement filters here"
                :label="movementFilterTitle(filter, index)"
                :field="filter.id"
                :items="groupItems(filter.id)"
                :filters="filters"
                :selected-filter="selectedFilter?.type === 'movement' ? selectedFilter : null"
                :max-items="maxCommanderGroupFilters"
                hide-heading
                appearance="light"
                class="flex min-h-0 flex-1 flex-col"
                @drop="dropFilter"
                @remove="removeFilter"
                @move="moveFilter"
                @add-selected="addSelectedFilter"
              />
            </fieldset>
          </div>
        </div>
        <button
          type="button"
          :disabled="busy || details.movementFilters.length >= maxActionCardMovementFilters"
          aria-label="Add movement filter"
          class="mt-2 self-start shrink-0 rounded-lg border border-dashed border-[#f2d2ad]/60 px-3 py-1.5 text-xs font-bold hover:bg-black/15 disabled:cursor-not-allowed disabled:opacity-50"
          @click="addMovementFilter"
        >+ Add movement filter</button>
      </article>

      <article
        v-if="!printSide || printSide === 'combat'"
        aria-label="Combat side"
        class="action-card-face aspect-7/5 flex w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border border-red-300/50 bg-gradient-to-b from-[#7f1d1d] to-[#2a0f12] p-3 text-red-50 shadow-lg sm:p-4"
      >
        <header class="mb-2 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <label class="block min-w-0">
              <span class="sr-only">Combat side role</span>
              <input
                :value="details.actionCard.role"
                aria-label="Combat side role"
                :disabled="busy"
                autocomplete="off"
                class="w-full rounded border border-transparent bg-transparent px-1 !text-[2rem] font-black text-red-50 placeholder:text-red-200/70 hover:border-red-200/30 focus:border-red-200/60 focus:outline-none disabled:opacity-60"
                placeholder="New role"
                @input="updateRole"
              />
            </label>
            <p class="pl-8 text-xs font-bold uppercase tracking-wider text-red-200">Combat</p>
          </div>
          <input
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="3"
            pattern="[0-9]{1,3}"
            :value="formatOrderNumber(details.combatCard.defaultOrderNumber ?? details.movementCard.defaultOrderNumber)"
            aria-label="Combat order number"
            :disabled="busy"
            class="inline-flex min-h-12 w-30 shrink-0 items-center justify-center rounded-md border-4 border-red-200/80 bg-white/80 text-black px-3 py-1 text-center text-5xl! font-bold leading-none tabular-nums focus:border-red-50 focus:outline-none disabled:opacity-60"
            @click="selectOrderNumber"
            @input="markCombatOrderNumberDirty"
            @change="updateCombatOrderNumber"
          />
        </header>

        <div class="grid min-h-0 flex-1 grid-cols-2 gap-3">
          <FilterZone
            placeholder="Drag and drop combat filters here"
            label="Combat filter"
            :field="details.combatCard.id"
            :items="groupItems(details.combatCard.id)"
            :filters="filters"
            :selected-filter="selectedFilter?.type === 'combat' ? selectedFilter : null"
            :max-items="maxActionCardCombatFilters"
            @drop="dropFilter"
            @remove="removeFilter"
            @move="moveFilter"
            @add-selected="addSelectedFilter"
          />
        </div>

        <div class="mt-3 shrink-0 rounded-xl border border-red-200/25 bg-black/15 p-3">
          <InlineTextList
            label="Overheat"
            :items="details.combatCard.overheat"
            :segments="details.combatCard.overheatInlineText"
            :disabled="busy"
            :resolve-filter="resolveFilter"
            :max-items="maxActionCardOverheatEntries"
            @update="updateOverheat"
            @error="reportError"
          />
        </div>
      </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.movement-filter-card [data-filter-controls] {
  opacity: 0;
  pointer-events: none;
}

.movement-filter-card:hover [data-filter-controls],
.movement-filter-card:focus-within [data-filter-controls] {
  opacity: 1;
  pointer-events: auto;
}
</style>

