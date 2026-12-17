<script setup lang="ts">
import type { CommanderFilterField } from '../../application/commanderFilters'
import { maxCommanderGroupFilters } from '../../application/commanderFilters'
import blueIcon from '../../assets/aces_icons/blue.svg'
import redIcon from '../../assets/aces_icons/red.svg'
import yellowIcon from '../../assets/aces_icons/yellow.svg'
import type { CommanderCardDto, CommanderModeDto, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import CommanderFilterZone from '../atoms/CommanderFilterZone.vue'
import InlineTextList from '../atoms/InlineTextList.vue'

defineProps<{
  commander: CommanderCardDto
  mode: CommanderModeDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
  photoSrc?: string
}>()
const emit = defineEmits<{
  updateCommander: [patch: Partial<CommanderCardDto>]
  updateMode: [patch: Partial<CommanderModeDto>]
  drop: [field: CommanderFilterField, index: number, data: string]
  remove: [field: CommanderFilterField, index: number]
  move: [field: CommanderFilterField, sourceIndex: number, targetIndex: number]
  addSelected: [field: CommanderFilterField]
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

function updateOrders(side: string, event: Event): void {
  const value = inputValue(event)
  const orders = value ? [value] : []
  emit('updateMode', side === 'Front' ? { orders } : { supportOrders: orders })
}
</script>

<template>
  <article
    v-for="side in sides"
    :key="side.name"
    :aria-label="`Commander card ${side.name.toLowerCase()}`"
    class="commander-card aspect-[5/7] min-h-0 min-w-0 rounded-2xl border border-violet-300/30 bg-gradient-to-b from-[#11111c] to-[#2a2437] text-violet-50 shadow-lg"
    :class="{ 'overflow-y-auto': side.fields.some(group => mode[group.field].length > maxCommanderGroupFilters) || (side.name === 'Back' && mode.strategyDecisions.length > 4) }"
  >
    <div class="commander-card-content">
      <div class="flex gap-2">
        <div class="min-w-0 flex-1">
          <label class="block">
            <span class="sr-only">Commander name</span>
            <input :value="commander.name" class="w-full rounded border border-transparent bg-transparent text-lg font-bold hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { name: inputValue($event) })" />
          </label>
          <label class="mt-1 block">
            <span class="sr-only">Commander faction</span>
            <input :value="commander.faction" class="w-full rounded border border-transparent bg-transparent text-xs uppercase tracking-wider text-slate-300 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { faction: inputValue($event) })" />
          </label>
        </div>
        <label class="relative w-14 shrink-0">
          <span class="sr-only">Commander mode</span>
          <input :value="mode.mode" maxlength="1" class="absolute inset-0 h-full w-full rounded-full border border-violet-300/30 bg-violet-500/80 text-center font-bold focus:outline focus:outline-violet-300" @input="emit('updateMode', { mode: inputValue($event) })" />
        </label>
      </div>

      <div class="mt-4" :class="{ 'flex flex-1 gap-3': side.name === 'Front' }">
        <template v-if="side.name === 'Front'">
          <div class="relative w-1/2 shrink-0 overflow-hidden rounded bg-slate-500">
            <img v-if="photoSrc" :src="photoSrc" alt="Commander portrait" class="absolute inset-0 h-full w-full object-cover" />
            <div v-else role="img" aria-label="No commander photo" class="absolute inset-0 grid place-items-center text-2xl text-slate-200">
              <span aria-hidden="true">+</span>
            </div>
          </div>
        </template>
        <label class="min-w-0 flex-1 gap-1" :class="side.name === 'Front' ? 'flex min-h-0 flex-col' : 'grid self-start'">
          <span class="text-[1rem] font-semibold uppercase tracking-wider text-violet-200">{{ side.name === 'Front' ? 'Orders' : 'Support orders' }}</span>
          <textarea
            v-if="side.name === 'Front'"
            aria-label="Orders"
            :value="mode.orders.join(', ')"
            rows="1"
            class="min-h-0 min-w-0 w-full flex-1 resize-none rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-violet-50 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
            @input="updateOrders(side.name, $event)"
          />
          <input
            v-else
            aria-label="Support orders"
            :value="mode.supportOrders.join(', ')"
            class="min-w-0 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-violet-50 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
            @input="updateOrders(side.name, $event)"
          />
        </label>
      </div>

      <div class="grid grid-cols-3 gap-1" :class="side.name === 'Front' ? 'mt-auto pt-4' : 'mt-4 flex-1'">
        <!-- Reserve the front header, five tiles, their gaps, and zone padding. -->
        <CommanderFilterZone
          v-for="group in side.fields"
          :key="group.field"
          :label="group.label"
          :field="group.field"
          :items="mode[group.field]"
          :filters="filters"
          :selected-filter="selectedFilter"
          :class="{ 'min-h-[10.875rem]': side.name === 'Front' }"
          @drop="(field, index, data) => emit('drop', field, index, data)"
          @remove="(field, index) => emit('remove', field, index)"
          @move="(field, source, target) => emit('move', field, source, target)"
          @add-selected="emit('addSelected', $event)"
        >
          <template v-if="group.icon" #header>
            <img :src="group.icon" :alt="group.label" :title="group.label" class="mx-auto h-6 w-[3.75rem] max-w-full" />
          </template>
        </CommanderFilterZone>
      </div>

      <div v-if="side.name === 'Back'" class="mt-4">
        <InlineTextList label="Strategy decisions" :items="mode.strategyDecisions" :max-items="4" @update="emit('updateMode', { strategyDecisions: $event })" />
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
