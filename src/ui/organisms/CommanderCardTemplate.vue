<script setup lang="ts">
import type { CommanderFilterField } from '../../application/commanderFilters'
import { maxCommanderGroupFilters } from '../../application/commanderFilters'
import type { CommanderCardDto, CommanderModeDto, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import CommanderFilterZone from '../atoms/CommanderFilterZone.vue'
import InlineTextList from '../atoms/InlineTextList.vue'

defineProps<{
  commander: CommanderCardDto
  mode: CommanderModeDto
  filters: RuleFilterDto[]
  selectedFilter: RuleFilterDto | null
}>()
const emit = defineEmits<{
  updateCommander: [patch: Partial<CommanderCardDto>]
  updateMode: [patch: Partial<CommanderModeDto>]
  drop: [field: CommanderFilterField, index: number, data: string]
  remove: [field: CommanderFilterField, index: number]
  move: [field: CommanderFilterField, sourceIndex: number, targetIndex: number]
  addSelected: [field: CommanderFilterField]
}>()

const sides: { name: string; fields: { label: string; field: CommanderFilterField }[] }[] = [
  { name: 'Front', fields: [
    { label: 'Red', field: 'redTargetFilters' },
    { label: 'Yellow', field: 'yellowTargetFilters' },
    { label: 'Blue', field: 'blueTargetFilters' },
  ] },
  { name: 'Back', fields: [
    { label: 'Emplacements', field: 'emplacementTargetFilters' },
    { label: 'Artillery', field: 'artilleryTargetFilters' },
    { label: 'BSP Cards', field: 'bspCardTargetFilters' },
  ] },
]

function inputValue(event: Event): string {
  if (!(event.target instanceof HTMLInputElement)) throw new Error('Expected a card input.')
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
      <h3 class="m-0 mb-3 text-xs font-bold uppercase tracking-wider text-violet-300">{{ side.name }}</h3>
      <div class="flex items-start gap-2">
        <label class="min-w-0 flex-1">
          <span class="sr-only">Commander name</span>
          <input :value="commander.name" class="w-full rounded border border-transparent bg-transparent text-lg font-bold hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { name: inputValue($event) })" />
        </label>
        <label>
          <span class="sr-only">Commander mode</span>
          <input :value="mode.mode" maxlength="1" class="h-9 w-9 rounded-full border border-violet-300/30 bg-violet-500/80 text-center font-bold focus:outline focus:outline-violet-300" @input="emit('updateMode', { mode: inputValue($event) })" />
        </label>
      </div>
      <label class="mt-1 block">
        <span class="sr-only">Commander faction</span>
        <input :value="commander.faction" class="w-full rounded border border-transparent bg-transparent text-xs uppercase tracking-wider text-slate-300 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" @input="emit('updateCommander', { faction: inputValue($event) })" />
      </label>

      <div class="mt-4">
        <label class="grid gap-1">
          <span class="text-[0.65rem] font-semibold uppercase tracking-wider text-violet-200">{{ side.name === 'Front' ? 'Orders' : 'Support orders' }}</span>
          <input
            :aria-label="side.name === 'Front' ? 'Orders' : 'Support orders'"
            :value="(side.name === 'Front' ? mode.orders : mode.supportOrders).join(', ')"
            class="min-w-0 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-violet-50 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
            @input="updateOrders(side.name, $event)"
          />
        </label>
      </div>

      <div class="mt-4 grid grid-cols-3 gap-1">
        <CommanderFilterZone
          v-for="group in side.fields"
          :key="group.field"
          :label="group.label"
          :field="group.field"
          :items="mode[group.field]"
          :filters="filters"
          :selected-filter="selectedFilter"
          @drop="(field, index, data) => emit('drop', field, index, data)"
          @remove="(field, index) => emit('remove', field, index)"
          @move="(field, source, target) => emit('move', field, source, target)"
          @add-selected="emit('addSelected', $event)"
        />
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
  padding: 1rem;
}

@supports (zoom: calc(100cqw / 400px)) {
  .commander-card-content {
    width: 400px;
    zoom: calc(100cqw / 400px);
  }
}

@supports not (zoom: calc(100cqw / 400px)) {
  .commander-card {
    overflow-y: auto;
  }
}
</style>
