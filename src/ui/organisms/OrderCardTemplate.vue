<script setup lang="ts">
import { computed } from 'vue'
import { effectiveInlineText, snapshotInlineSegments } from '../../application/inlineText'
import { insertRuleFilter, moveRuleFilter, parseFilterDrag } from '../../application/commanderFilters'
import { maxOrderCardFilters, maxOrderCardMovementFilters } from '../../application/orderCards'
import type { OrderCardDto, OrderCardFilterDto, OrderCardRangeBracket, RuleFilterDto, RuleFilterType, CustomMovementFilterPart, InlineTextSegment } from '../../infrastructure/indexeddb/dto/card'
import type { FilterDrag } from '../../application/commanderFilters'
import CommanderFilterZone from '../atoms/CommanderFilterZone.vue'
import InlineFilterText from '../atoms/InlineFilterText.vue'
import TabbedFilterPalette from './TabbedFilterPalette.vue'

const props = defineProps<{
  card: OrderCardDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  printSide?: 'front' | 'back'
  busy?: boolean
  saveCustom?: (type: RuleFilterType, name: string, parts: CustomMovementFilterPart[]) => Promise<void>
}>()
const emit = defineEmits<{
  update: [card: OrderCardDto]
  error: [message: string]
  selectFilter: [id: string | null]
}>()

const rangeBrackets: OrderCardRangeBracket[] = ['short', 'medium', 'long', 'extreme']
const fields = computed(() => props.card.filters.map((filter) => fieldFor(filter.id)))
const editorFlavorText = computed(() => effectiveInlineText(props.card.flavorText, props.card.flavorTextInlineText))

function fieldFor(id: string): string {
  return `order-filter:${id}`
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

function addFilter(): void {
  if (props.card.filters.length >= maxOrderCardFilters) {
    emit('error', `An Order Card can contain at most ${maxOrderCardFilters} filters.`)
    return
  }
  update({
    filters: [...props.card.filters, {
      id: crypto.randomUUID(),
      name: `Filter ${props.card.filters.length + 1}`,
      condition: null,
      rangeBracket: 'short',
      movementFilterIds: [],
    }],
  })
  emit('error', '')
}

function removeFilter(index: number): void {
  if (props.card.filters.length <= 1) {
    emit('error', 'An Order Card must keep at least one filter.')
    return
  }
  update({ filters: props.card.filters.filter((_, filterIndex) => filterIndex !== index) })
  emit('error', '')
}

function groupItems(field: string): string[] {
  return props.card.filters.find((filter) => fieldFor(filter.id) === field)?.movementFilterIds ?? []
}

function updateGroups(groups: Record<string, string[]>): void {
  update({
    filters: props.card.filters.map((filter) => ({
      ...filter,
      movementFilterIds: [...(groups[fieldFor(filter.id)] ?? filter.movementFilterIds)],
    })),
  })
}

function dropFilter(field: string, index: number, data: string): void {
  const drag = parseFilterDrag(data, fields.value) as FilterDrag<string> | null
  if (!drag) {
    emit('error', 'The dragged filter could not be recognized.')
    return
  }
  const target = props.card.filters.find((filter) => fieldFor(filter.id) === field)
  if (!target) return
  if (drag.kind === 'library') {
    const filter = props.filters.find((item) => item.id === drag.filterId)
    if (!filter || filter.type !== 'movement') {
      emit('error', 'Only movement filters can be added to an Order Card filter.')
      return
    }
    try {
      updateFilter(props.card.filters.indexOf(target), {
        movementFilterIds: insertRuleFilter(target.movementFilterIds, index, filter.id, maxOrderCardMovementFilters),
      })
      emit('error', '')
    } catch (error) {
      emit('error', error instanceof Error ? error.message : 'Unable to add the movement filter.')
    }
    return
  }
  const source = props.card.filters.find((filter) => fieldFor(filter.id) === drag.field)
  if (!source || source.movementFilterIds[drag.index] !== drag.value) {
    emit('error', 'The dragged filter changed. Try again.')
    return
  }
  try {
    const groups = Object.fromEntries(props.card.filters.map((filter) => [fieldFor(filter.id), filter.movementFilterIds]))
    updateGroups(moveRuleFilter(groups, drag.field, drag.index, field, index, maxOrderCardMovementFilters))
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the movement filter.')
  }
}

function removeMovementFilter(field: string, index: number): void {
  const filter = props.card.filters.find((item) => fieldFor(item.id) === field)
  if (!filter || index < 0 || index >= filter.movementFilterIds.length) return
  updateFilter(props.card.filters.indexOf(filter), {
    movementFilterIds: filter.movementFilterIds.filter((_, itemIndex) => itemIndex !== index),
  })
}

function moveMovementFilter(field: string, sourceIndex: number, targetIndex: number): void {
  const groups = Object.fromEntries(props.card.filters.map((filter) => [fieldFor(filter.id), filter.movementFilterIds]))
  try {
    updateGroups(moveRuleFilter(groups, field, sourceIndex, field, targetIndex, maxOrderCardMovementFilters))
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to move the movement filter.')
  }
}

function addSelectedFilter(field: string): void {
  if (props.selectedFilter?.type !== 'movement') {
    emit('error', 'Select a movement filter to add it here.')
    return
  }
  const target = props.card.filters.find((filter) => fieldFor(filter.id) === field)
  if (!target) return
  try {
    updateFilter(props.card.filters.indexOf(target), {
      movementFilterIds: insertRuleFilter(
        target.movementFilterIds,
        target.movementFilterIds.length,
        props.selectedFilter.id,
        maxOrderCardMovementFilters,
      ),
    })
    emit('error', '')
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Unable to add the movement filter.')
  }
}
</script>

<template>
  <div v-if="printSide !== 'back'" :class="printSide ? '' : 'grid items-start gap-4 xl:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.3fr)]'">
    <TabbedFilterPalette
      v-if="!printSide"
      label="Order Card filter type"
      :filters="filters"
      :selected-id="selectedFilter?.id ?? null"
      :allowed-types="['movement', 'combat']"
      default-type="movement"
      allow-custom
      :save-custom="saveCustom"
      description="Drag movement filters into an Order Card filter or movement and combat filters into flavor text."
      @select="emit('selectFilter', $event)"
      @drop="emit('error', '')"
    />
    <article
      aria-label="Order Card front"
      class="order-card-face mx-auto flex aspect-[5/7] w-full max-w-[25rem] flex-col overflow-hidden rounded-2xl border border-sky-800/30 bg-[#e8f4f4] p-3 text-slate-900 shadow-lg sm:p-4"
    >
      <header class="mb-2 flex shrink-0 items-center justify-between gap-2 border-b border-sky-900/20 pb-2">
        <div class="min-w-0 flex-1">
          <label class="sr-only" for="order-card-name">Order Card name</label>
          <input
            id="order-card-name"
            :value="card.name"
            aria-label="Order Card name"
            :disabled="busy || !!printSide"
            maxlength="100"
            autocomplete="off"
            class="w-full rounded border border-transparent bg-transparent px-1 text-2xl font-black text-slate-900 hover:border-sky-800/20 focus:border-sky-800/40 focus:outline-none disabled:opacity-70"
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
            class="w-16 rounded border-2 border-sky-900/25 bg-white/80 px-1 py-2 text-center text-2xl font-black tabular-nums"
            @change="orderNumber"
          />
        </label>
      </header>
      <div class="grid min-h-0 flex-1 grid-cols-[2fr_1fr] gap-2">
        <section aria-label="Order Card flavor text" class="flex min-h-0 flex-col rounded-lg border border-sky-900/20 bg-white/70 p-2">
          <h3 class="m-0 mb-1 text-xs font-extrabold uppercase tracking-wide text-sky-950">Order</h3>
          <InlineFilterText
            label="Order Card flavor text"
            placeholder="Describe this order and its conditions"
            :text="card.flavorText"
            :segments="editorFlavorText"
            :disabled="busy || !!printSide"
            :resolve-filter="resolveInlineFilter"
            multiline
            class="min-h-0 flex-1 overflow-y-auto rounded border border-sky-900/15 bg-white/80 p-2 text-sm leading-relaxed"
            @update="updateFlavorText"
            @error="emit('error', $event)"
          />
        </section>
        <section aria-label="Order Card filters" class="flex min-h-0 flex-col gap-1 overflow-y-auto rounded-lg border border-sky-900/20 bg-sky-900/5 p-1.5">
          <h3 class="m-0 text-center text-[0.65rem] font-extrabold uppercase tracking-wide text-sky-950">Filters</h3>
          <fieldset v-for="(filter, index) in card.filters" :key="filter.id" class="min-w-0 rounded border border-sky-900/20 bg-white/75 p-1.5">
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
              :resolve-filter="resolveInlineFilter"
              class="mb-1 min-h-6 rounded border border-sky-900/10 bg-white px-1 py-0.5 text-[0.6rem]"
              @update="(text, segments) => updateFilter(index, { condition: text || null, conditionInlineText: segments })"
              @error="emit('error', $event)"
            />
            <label class="mb-1 flex items-center justify-between gap-1 text-[0.6rem] font-bold">
              Range
              <select
                :value="filter.rangeBracket"
                :aria-label="`Order Card filter ${index + 1} range bracket`"
                :disabled="busy || !!printSide"
                class="min-w-0 rounded border border-sky-900/15 bg-white px-1 py-0.5 text-[0.6rem]"
                @change="updateFilter(index, { rangeBracket: inputValue($event) as OrderCardRangeBracket })"
              >
                <option v-for="bracket in rangeBrackets" :key="bracket" :value="bracket">{{ bracket }}</option>
              </select>
            </label>
            <CommanderFilterZone
              :label="`${filter.name || `Filter ${index + 1}`} movement`"
              :field="fieldFor(filter.id)"
              :items="filter.movementFilterIds"
              :filters="filters"
              :selected-filter="selectedFilter?.type === 'movement' ? selectedFilter : null"
              :max-items="maxOrderCardMovementFilters"
              hide-heading
              appearance="light"
              @drop="dropFilter"
              @remove="removeMovementFilter"
              @move="moveMovementFilter"
              @add-selected="addSelectedFilter"
            />
            <button
              v-if="!printSide && card.filters.length > 1"
              type="button"
              :disabled="busy"
              :aria-label="`Remove Order Card filter ${index + 1}`"
              class="mt-1 text-[0.6rem] font-bold text-red-800 underline disabled:opacity-50"
              @click="removeFilter(index)"
            >Remove filter</button>
          </fieldset>
          <button
            v-if="!printSide"
            type="button"
            :disabled="busy || card.filters.length >= maxOrderCardFilters"
            aria-label="Add Order Card filter"
            class="rounded border border-dashed border-sky-900/30 px-1 py-1 text-[0.6rem] font-bold hover:bg-white/70 disabled:opacity-50"
            @click="addFilter"
          >+ Add filter</button>
        </section>
      </div>
    </article>
  </div>
  <article
    v-else
    aria-label="Order Card back"
    class="flex aspect-[5/7] w-full max-w-[25rem] items-center justify-center rounded-2xl border border-sky-800/30 bg-[#e8f4f4] text-4xl font-black uppercase tracking-widest text-sky-950"
  >Action Card</article>
</template>
