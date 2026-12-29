<script setup lang="ts">
import { computed } from 'vue'
import type { RuleFilterGroup } from '../../application/ruleFilterGroups'
import { effectiveInlineText, snapshotInlineSegments } from '../../application/inlineText'
import { insertRuleFilter, moveRuleFilter, parseFilterDrag } from '../../application/commanderFilters'
import { resolveActionCardConditionFilter } from '../../application/actionCards'
import { maxOrderCardMovementFilters, maxOrderCardTargetFilters } from '../../application/orderCards'
import type { OrderCardDto, OrderCardFilterDto, RuleFilterDto, RuleFilterType, CustomMovementFilterPart, InlineTextSegment } from '../../infrastructure/indexeddb/dto/card'
import CommanderFilterZone from '../atoms/CommanderFilterZone.vue'
import InlineFilterText from '../atoms/InlineFilterText.vue'
import TabbedFilterPalette from './TabbedFilterPalette.vue'

const props = defineProps<{
  card: OrderCardDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  printSide?: 'front' | 'back'
  busy?: boolean
  saveCustom?: (type: RuleFilterType, name: string, parts: CustomMovementFilterPart[], group?: RuleFilterGroup) => Promise<void>
}>()
const emit = defineEmits<{
  update: [card: OrderCardDto]
  error: [message: string]
  selectFilter: [id: string | null]
}>()

const fields = computed(() => props.card.filters.flatMap((filter) => [filter.id, targetField(filter.id)]))
const editorFlavorText = computed(() => effectiveInlineText(props.card.flavorText, props.card.flavorTextInlineText))

function fieldFor(id: string): string {
  return id
}

function targetField(id: string): string {
  return `target:${id}`
}

function update(patch: Partial<OrderCardDto>): void {
  emit('update', { ...props.card, ...patch })
}

function updateFilter(index: number, patch: Partial<OrderCardFilterDto>): void {
  update({
    filters: props.card.filters.map((filter, filterIndex) =>
      filterIndex === index ? { ...filter, ...patch } : filter),
  })
}

function inputValue(event: Event): string {
  const target = event.target
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) {
    throw new Error('Expected an Order Card input.')
  }
  return target.value
}

function orderNumber(event: Event): void {
  const value = inputValue(event)
  if (!/^\d{1,3}$/.test(value)) {
    emit('error', 'Order number must contain one to three digits.')
    if (event.target instanceof HTMLInputElement) event.target.value = String(props.card.orderNumber).padStart(3, '0')
    return
  }
  update({ orderNumber: Number(value) })
  emit('error', '')
}

function updateFlavorText(text: string, segments: InlineTextSegment[]): void {
  update({ flavorText: text, flavorTextInlineText: snapshotInlineSegments(segments) })
}

function resolveInlineFilter(data: string): InlineTextSegment {
  const drag = parseFilterDrag(data)
  if (!drag || drag.kind !== 'library') {
    throw new Error('Drag a movement or combat filter from the palette into the flavor text.')
  }
  const filter = props.filters.find((item) => item.id === drag.filterId)
  if (!filter) throw new Error('The dragged filter is no longer available.')
  return {
    type: 'filter',
    filterId: filter.id,
    label: filter.label,
    iconName: filter.iconName,
    ...(filter.customParts ? { customParts: filter.customParts.map((part) => ({ ...part })) } : {}),
  }
}

function resolveConditionFilter(data: string): InlineTextSegment {
  const groups = Object.fromEntries(fields.value.map((field) => [field, groupItems(field)]))
  return resolveActionCardConditionFilter(data, groups, props.filters)
}

function removeFilter(index: number): void {
  if (props.card.filters.length <= 1) {
    emit('error', 'An Order Card must keep at least one filter.')
    return
  }
  update({ filters: props.card.filters.filter((_, filterIndex) => filterIndex !== index) })
  emit('error', '')
}

function updateGroups(groups: Record<string, string[]>): void {
  update({
    filters: props.card.filters.map((filter) => ({
      ...filter,
      targetFilterIds: [...(groups[targetField(filter.id)] ?? filter.targetFilterIds ?? [])],
      movementFilterIds: [...(groups[fieldFor(filter.id)] ?? filter.movementFilterIds)],
    })),
  })
}

function groupItems(field: string): string[] {
  const filter = props.card.filters.find((item) => fieldFor(item.id) === field || targetField(item.id) === field)
  if (!filter) return []
  return field.startsWith('target:') ? filter.targetFilterIds ?? [] : filter.movementFilterIds
}

function groupLimit(field: string): number {
  return field.startsWith('target:') ? maxOrderCardTargetFilters : maxOrderCardMovementFilters
}

function dropFilter(field: string, index: number, data: string): void {
  const drag = parseFilterDrag(data, fields.value)
  if (!drag) {
    emit('error', 'The dragged filter could not be recognized.')
    return
  }
  const target = props.card.filters.find((filter) => fieldFor(filter.id) === field || targetField(filter.id) === field)
  if (!target) {
    emit('error', 'The filter target is unavailable.')
    return
  }
  if (drag.kind === 'library') {
    const filter = props.filters.find((item) => item.id === drag.filterId)
    if (!filter) {
      emit('error', 'The dragged filter is no longer available.')
      return
    }
    if (!field.startsWith('target:') && filter.type !== 'movement') {
      emit('error', 'Only movement filters can be added to an Order Card movement group.')
      return
    }
    try {
      const groups = Object.fromEntries(fields.value.map((id) => [id, groupItems(id)]))
      updateGroups({
        ...groups,
        [field]: insertRuleFilter(groups[field] ?? [], index, filter.id, groupLimit(field)),
      })
      emit('error', '')
    } catch (error) {
      emit('error', error instanceof Error ? error.message : 'Unable to add the movement filter.')
    }
    return
  }
  const sourceItems = groupItems(drag.field)
  if (sourceItems[drag.index] !== drag.value) {
    emit('error', 'The dragged filter changed. Try again.')
    return
  }
  if (drag.field !== field) {
    const filter = props.filters.find((item) => item.id === drag.value)
    if (!filter) {
      emit('error', 'The dragged filter is no longer available.')
      return
    }
    if (!field.startsWith('target:') && filter.type !== 'movement') {
      emit('error', 'Only movement filters can be moved to an Order Card movement group.')
      return
    }
  }
  try {
    const groups = Object.fromEntries(fields.value.map((id) => [id, groupItems(id)]))
    updateGroups(moveRuleFilter(groups, drag.field, drag.index, field, index, groupLimit(field)))
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the movement filter.')
  }
}

function removeMovementFilter(field: string, index: number): void {
  const items = groupItems(field)
  if (index < 0 || index >= items.length) return
  const groups = Object.fromEntries(fields.value.map((id) => [id, groupItems(id)]))
  updateGroups({ ...groups, [field]: items.filter((_, itemIndex) => itemIndex !== index) })
}

function moveMovementFilter(field: string, sourceIndex: number, targetIndex: number): void {
  const groups = Object.fromEntries(fields.value.map((id) => [id, groupItems(id)]))
  try {
    updateGroups(moveRuleFilter(groups, field, sourceIndex, field, targetIndex, groupLimit(field)))
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the movement filter.')
  }
}

function addSelectedFilter(field: string): void {
  if (!fields.value.includes(field)) {
    emit('error', 'The filter target is unavailable.')
    return
  }
  if (!props.selectedFilter || (!field.startsWith('target:') && props.selectedFilter.type !== 'movement')) {
    emit('error', field.startsWith('target:') ? 'Select an available filter first.' : 'Select an available movement filter first.')
    return
  }
  try {
    const groups = Object.fromEntries(fields.value.map((id) => [id, groupItems(id)]))
    updateGroups({
      ...groups,
      [field]: insertRuleFilter(
        groups[field] ?? [],
        (groups[field] ?? []).length,
        props.selectedFilter.id,
        groupLimit(field),
      ),
    })
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to add the movement filter.')
  }
}

function dropFilterOnPalette(data: string): void {
  const drag = parseFilterDrag(data, fields.value)
  if (!drag || drag.kind === 'library') return
  const items = groupItems(drag.field)
  if (items[drag.index] !== drag.value) {
    emit('error', 'The dragged filter changed. Try again.')
    return
  }
  removeMovementFilter(drag.field, drag.index)
}

function moveFilter(index: number, direction: -1 | 1): void {
  const filters = [...props.card.filters]
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= filters.length) return
  ;[filters[index], filters[targetIndex]] = [filters[targetIndex]!, filters[index]!]
  update({ filters })
}
</script>

<template>
  <div v-if="printSide !== 'back'" :class="printSide ? '' : 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(12rem,0.75fr)_minmax(0,1.75fr)]'">
    <TabbedFilterPalette
      v-if="!printSide"
      label="Order Card filter type"
      :filters="filters"
      :selected-id="selectedFilter?.id ?? null"
      :allowed-types="['movement', 'combat']"
      default-type="movement"
      allow-custom
      :save-custom="saveCustom"
      description="Drag movement or combat filters into a target or flavor text, and movement filters into the movement group."
      @select="emit('selectFilter', $event)"
      @drop="dropFilterOnPalette"
    />
    <article
      aria-label="Order Card front"
      class="order-card-face flex aspect-[7/5] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-sky-800/30 bg-[#e8f4f4] p-3 text-slate-900 shadow-lg sm:p-4"
    >
      <header class="mb-2 flex shrink-0 items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <label class="sr-only" for="order-card-name">Order Card name</label>
          <input
            id="order-card-name"
            :value="card.name"
            aria-label="Order Card name"
            :disabled="busy || !!printSide"
            maxlength="100"
            autocomplete="off"
            class="w-full rounded border border-transparent bg-transparent px-1 text-4xl! font-black text-slate-900 hover:border-sky-800/20 focus:border-sky-800/40 focus:outline-none disabled:opacity-70"
            placeholder="Order name"
            @input="update({ name: inputValue($event) })"
          />
          <label class="sr-only" for="order-card-phase">Order Card phase</label>
          <select
            id="order-card-phase"
            :value="card.phase"
            aria-label="Order Card phase"
            :disabled="busy || !!printSide"
            class="mt-1 rounded border border-sky-900/20 bg-white/70 px-2 py-1 text-xs font-bold uppercase"
            @change="update({ phase: inputValue($event) as OrderCardDto['phase'] })"
          >
            <option value="movement">Movement</option>
            <option value="combat">Combat</option>
            <option value="both">Movement &amp; Combat</option>
          </select>
        </div>
        <label class="shrink-0">
          <span class="sr-only">Order number</span>
          <input
            :value="String(card.orderNumber).padStart(3, '0')"
            aria-label="Order number"
            type="text"
            inputmode="numeric"
            maxlength="3"
            pattern="[0-9]{1,3}"
            :disabled="busy || !!printSide"
            class="inline-flex min-h-12 w-30 shrink-0 items-center justify-center rounded-md border-4 border-sky-900/25 bg-white/80 px-3 py-1 text-center text-5xl! font-bold leading-none tabular-nums"
            @change="orderNumber"
          />
        </label>
      </header>
      <div
        class="grid min-h-0 flex-1 auto-rows-fr grid-cols-[2fr_1fr] gap-2"
        :style="{ gridTemplateRows: `repeat(${card.filters.length}, minmax(0, 1fr))` }"
      >
        <section aria-label="Order Card flavor text" class="row-span-full flex min-h-0 min-w-0 flex-col rounded-lg border border-sky-900/20 bg-white/70 p-2">
          <InlineFilterText
            label="Order Card flavor text"
            placeholder="Describe this order and its conditions"
            :text="card.flavorText"
            :segments="editorFlavorText"
            :disabled="busy || !!printSide"
            :resolve-filter="resolveInlineFilter"
            multiline
            class="min-h-0 flex-1 overflow-y-auto rounded border border-sky-900/15 bg-white/80 p-2 text-lg leading-relaxed"
            @update="updateFlavorText"
            @error="emit('error', $event)"
          />
        </section>
          <fieldset v-for="(filter, index) in card.filters" :key="filter.id" class="group relative flex min-h-0 min-w-0 flex-col overflow-y-auto rounded border border-sky-900/20 bg-white/75 p-1.5">
            <div v-if="!printSide && card.filters.length > 1" data-filter-controls class="pointer-events-none absolute top-0 right-0 z-10 flex rounded bg-sky-950 text-xs text-white opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
              <button type="button" class="min-h-5 min-w-6 rounded px-1 hover:bg-white/20 disabled:opacity-40" :disabled="busy || index === 0" :aria-label="`Move ${filter.name || `Filter ${index + 1}`} filter left`" title="Move left" @click="moveFilter(index, -1)">←</button>
              <button type="button" class="min-h-5 min-w-6 rounded px-1 hover:bg-white/20 disabled:opacity-40" :disabled="busy || index === card.filters.length - 1" :aria-label="`Move ${filter.name || `Filter ${index + 1}`} filter right`" title="Move right" @click="moveFilter(index, 1)">→</button>
              <button type="button" class="min-h-5 min-w-6 rounded px-1 hover:bg-white/20 disabled:opacity-40" :disabled="busy || card.filters.length <= 1" :aria-label="`Remove ${filter.name || `Filter ${index + 1}`} filter`" title="Remove filter" @click="removeFilter(index)">×</button>
            </div>
            <legend class="max-w-full px-1">
              <input
                :value="filter.name"
                :aria-label="`Order Card filter ${index + 1} name`"
                :disabled="busy || !!printSide"
                maxlength="60"
                class="w-full min-w-0 rounded border border-sky-900/15 bg-white px-1 py-0.5 text-center text-[0.65rem] font-bold"
                placeholder="Filter name"
                @input="updateFilter(index, { name: inputValue($event) })"
              />
            </legend>
            <InlineFilterText
              :label="`Order Card filter ${index + 1} condition`"
              placeholder="Optional condition"
              :text="filter.condition ?? ''"
              :segments="filter.conditionInlineText"
              :disabled="busy || !!printSide"
              :resolve-filter="resolveConditionFilter"
              multiline
              class="mb-1 min-h-6 rounded border border-sky-900/10 bg-white px-1 py-0.5 text-sm"
              @update="(text, segments) => updateFilter(index, { condition: text || null, conditionInlineText: segments })"
              @error="emit('error', $event)"
            />
            <CommanderFilterZone
              :label="`${filter.name || `Filter ${index + 1}`} target`"
              :field="targetField(filter.id)"
              :items="filter.targetFilterIds ?? []"
              :filters="filters"
              :selected-filter="selectedFilter"
              :max-items="maxOrderCardTargetFilters"
              hide-heading
              appearance="light"
              help-text="Drop up to two target filters here"
              @drop="dropFilter"
              @remove="removeMovementFilter"
              @move="moveMovementFilter"
              @add-selected="addSelectedFilter"
            />
            <CommanderFilterZone
              :label="filter.name || `Filter ${index + 1}`"
              class="flex-1 text-base"
              :field="fieldFor(filter.id)"
              :items="filter.movementFilterIds"
              :filters="filters"
              :selected-filter="selectedFilter?.type === 'movement' ? selectedFilter : null"
              :max-items="maxOrderCardMovementFilters"
              hide-heading
              appearance="light"
              help-text="Drop movement filters here"
              @drop="dropFilter"
              @remove="removeMovementFilter"
              @move="moveMovementFilter"
              @add-selected="addSelectedFilter"
            />
          </fieldset>
      </div>
    </article>
  </div>
  <article
    v-else
    aria-label="Order Card back"
    class="flex aspect-[7/5] w-full max-w-2xl items-center justify-center rounded-2xl border border-sky-800/30 bg-[#e8f4f4] text-4xl font-black uppercase tracking-widest text-sky-950"
  >Action Card</article>
</template>
