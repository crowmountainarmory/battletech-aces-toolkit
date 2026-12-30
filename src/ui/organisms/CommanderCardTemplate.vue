<script setup lang="ts">
import type { CommanderFilterField } from '../../application/commanderFilters'
import { maxCommanderGroupFilters } from '../../application/commanderFilters'
import { resolveInlineFilter } from '../../application/inlineText'
import blueIcon from '../../assets/aces_icons/blue.svg'
import redIcon from '../../assets/aces_icons/red.svg'
import yellowIcon from '../../assets/aces_icons/yellow.svg'
import type { CommanderCardDto, CommanderModeDto, InlineTextSegment, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import FilterZone from '../atoms/FilterZone.vue'
import InlineFilterText from '../atoms/InlineFilterText.vue'
import InlineTextList from '../atoms/InlineTextList.vue'
import PortraitImage from '../atoms/PortraitImage.vue'

const props = defineProps<{
  commander: CommanderCardDto
  mode: CommanderModeDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  photoSrc?: string
  printSide?: 'front' | 'back'
}>()
const emit = defineEmits<{
  updateCommander: [patch: Partial<CommanderCardDto>]
  updateMode: [patch: Partial<CommanderModeDto>]
  drop: [field: CommanderFilterField, index: number, data: string]
  remove: [field: CommanderFilterField, index: number]
  move: [field: CommanderFilterField, sourceIndex: number, targetIndex: number]
  addSelected: [field: CommanderFilterField]
  error: [message: string]
  choosePortrait: [aspect: number]
}>()

const sides: { name: string; fields: { label: string; field: CommanderFilterField; icon?: string }[] }[] = [
  { name: 'Front', fields: [
    { label: 'Red', field: 'redTargetFilters', icon: redIcon },
    { label: 'Yellow', field: 'yellowTargetFilters', icon: yellowIcon },
    { label: 'Blue', field: 'blueTargetFilters', icon: blueIcon },
  ] },
  { name: 'Back', fields: [
    { label: 'Emplacements', field: 'emplacementTargetFilters' },
    { label: 'Artillery', field: 'artilleryTargetFilters' },
    { label: 'BSP Cards', field: 'bspCardTargetFilters' },
  ] },
]

function inputValue(event: Event): string {
  if (!(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) throw new Error('Expected a card input.')
  return event.target.value
}

function updateOrders(field: 'orders' | 'supportOrders', text: string, segments: InlineTextSegment[]): void {
  emit('updateMode', {
    [field]: text ? [text] : [],
    inlineText: { ...props.mode.inlineText, [field]: segments },
  })
}

function resolveFilter(data: string): InlineTextSegment {
  return resolveInlineFilter(data, props.mode, props.filters)
}

function updateStrategyDecisions(items: string[], segments: (InlineTextSegment[] | null)[]): void {
  emit('updateMode', { strategyDecisions: items, inlineText: { ...props.mode.inlineText, strategyDecisions: segments } })
}

function choosePortrait(event: MouseEvent): void {
  if (!(event.currentTarget instanceof HTMLElement)) throw new Error('Expected the portrait button.')
  const bounds = event.currentTarget.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) {
    emit('error', 'The portrait area is not available.')
    return
  }
  event.currentTarget.focus()
  emit('choosePortrait', bounds.width / bounds.height)
}
</script>

<template>
  <article
    v-for="side in sides.filter(item => !printSide || item.name.toLowerCase() === printSide)"
    :key="side.name"
    :aria-label="`Commander card ${side.name.toLowerCase()}`"
    class="commander-card aspect-[5/7] min-h-0 min-w-0 rounded-2xl border border-violet-300/30 bg-gradient-to-b from-[#353557] to-[#696474] text-violet-50 shadow-lg"
    :class="{ 'overflow-y-auto': side.fields.some(group => mode[group.field].length > maxCommanderGroupFilters) || (side.name === 'Back' && mode.strategyDecisions.length > 4) }"
  >
    <div class="commander-card-content">
      <div class="flex gap-2">
        <div class="min-w-0 flex-1">
          <label class="block text-2xl font-bold">
            <span class="sr-only">Commander name</span>
            <input :value="commander.name" placeholder="Commander name" class="w-full rounded border border-transparent bg-transparent font-bold placeholder:text-slate-400 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { name: inputValue($event) })" />
          </label>
          <label class="mt-1 block text-[0.825rem] leading-4">
            <span class="sr-only">Commander faction</span>
            <input :value="commander.faction" placeholder="Faction" class="w-full rounded border border-transparent bg-transparent uppercase tracking-wider text-slate-300 placeholder:text-slate-400 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { faction: inputValue($event) })" />
          </label>
        </div>
        <label class="relative w-14 shrink-0 text-3xl font-bold">
          <span class="sr-only">Commander mode</span>
          <input :value="mode.mode" maxlength="1" class="absolute inset-0 h-full w-full rounded-md border-4 border-gray-400 bg-slate-200 text-black text-center font-bold focus:outline focus:outline-violet-300" @input="emit('updateMode', { mode: inputValue($event) })" />
        </label>
      </div>

      <div class="mt-4" :class="{ 'flex flex-1 gap-3': side.name === 'Front' }">
        <template v-if="side.name === 'Front'">
          <button type="button" class="relative w-1/2 shrink-0 overflow-hidden rounded border-0 bg-slate-500 p-0 text-left focus-visible:outline focus-visible:outline-violet-300 cursor-pointer" :aria-label="photoSrc ? 'Change commander portrait' : 'Add commander portrait'" @click="choosePortrait">
            <PortraitImage v-if="photoSrc" :src="photoSrc" :crop="commander.portrait?.crop" class="absolute inset-0" @error="emit('error', 'Unable to display the commander portrait.')" />
            <div v-else role="img" aria-label="No commander photo" class="absolute inset-0 grid place-items-center text-2xl text-slate-200">
              <span aria-hidden="true">+</span>
            </div>
          </button>
        </template>
        <label class="min-w-0 flex-1 gap-1" :class="side.name === 'Front' ? 'flex min-h-0 flex-col' : 'grid self-start'">
          <span class="text-[1rem] font-semibold uppercase tracking-wider text-violet-200">{{ side.name === 'Front' ? 'Orders' : 'Support orders' }}</span>
          <InlineFilterText
            v-if="side.name === 'Front'"
            label="Orders"
            placeholder="Type orders, or drag filters."
            :text="mode.orders.join(', ')"
            :segments="mode.inlineText?.orders"
            :resolve-filter="resolveFilter"
            multiline
            class="min-h-0 min-w-0 w-full flex-1 text-base font-semibold"
            @update="(text, segments) => updateOrders('orders', text, segments)"
            @error="emit('error', $event)"
          />
          <InlineFilterText
            v-else
            label="Support orders"
            placeholder="Type support orders, or drag filters."
            :text="mode.supportOrders.join(', ')"
            :segments="mode.inlineText?.supportOrders"
            :resolve-filter="resolveFilter"
            multiline
            class="h-16 min-w-0 w-full text-base font-semibold"
            @update="(text, segments) => updateOrders('supportOrders', text, segments)"
            @error="emit('error', $event)"
          />
        </label>
      </div>

      <div class="grid grid-cols-3 gap-1" :class="side.name === 'Front' ? 'mt-auto pt-4' : 'mt-4 flex-1'">
        <!-- Reserve the front header, six tiles, their gaps, and zone padding. -->
        <FilterZone
          v-for="group in side.fields"
          :key="group.field"
          :label="group.label"
          :field="group.field"
          :items="mode[group.field]"
          :filters="filters"
          :selected-filter="selectedFilter?.type === 'combat' ? selectedFilter : null"
          placeholder="Drag and drop combat filters here"
          :class="{ 'min-h-50.5': side.name === 'Front' }"
          @drop="(_, index, data) => emit('drop', group.field, index, data)"
          @remove="(_, index) => emit('remove', group.field, index)"
          @move="(_, source, target) => emit('move', group.field, source, target)"
          @add-selected="emit('addSelected', group.field)"
        >
          <template v-if="group.icon" #header>
            <img :src="group.icon" :alt="group.label" :title="group.label" class="mx-auto h-6 w-15 max-w-full" />
          </template>
        </FilterZone>
      </div>

      <div v-if="side.name === 'Back'" class="mt-4 font-semibold text-base">
        <InlineTextList label="Strategy decisions" :items="mode.strategyDecisions" :segments="mode.inlineText?.strategyDecisions" :resolve-filter="resolveFilter" :max-items="4" @update="updateStrategyDecisions" @error="emit('error', $event)" />
      </div>
    </div>
  </article>
</template>

<style scoped>
.commander-card {
  container-type: inline-size;
}

.commander-card-content {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  padding: 1rem;
}

@supports (zoom: calc(100cqw / 400px)) {
  .commander-card-content {
    width: 400px;
    min-height: 560px;
    zoom: calc(100cqw / 400px);
  }
}

@supports not (zoom: calc(100cqw / 400px)) {
  .commander-card {
    overflow-y: auto;
  }
}
</style>
