<script setup lang="ts">
import { computed } from 'vue'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import type { DeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import PortraitImage from '../atoms/PortraitImage.vue'
import DeckTray from './DeckTray.vue'

const props = defineProps<{
  cards: DeckCommander[]
  filters: RuleFilterDto[]
  currentId: string
  currentSaved: boolean
  busy: boolean
  portraits: Record<string, string>
  canPrint?: boolean
}>()
const emit = defineEmits<{
  select: [id: string]
  move: [id: string, direction: -1 | 1]
  remove: [id: string]
  portraitError: []
  printDeck: []
}>()
const groups = computed(() => [{
  id: 'commanders',
  items: props.cards.map((card) => ({
    id: card.commander.id,
    label: card.commander.name || 'unnamed commander',
    card,
  })),
}])

function filterLabel(value: string, filters: RuleFilterDto[]): string {
  return filters.find((filter) => filter.id === value)?.label ?? value
}
</script>

<template>
  <DeckTray
    label="Commander deck tray" title="Commander cards" controls-id="commander-deck-cards"
    :groups="groups" :count="cards.length" empty-text="No commander cards saved to this deck yet."
    draft-text="Save the workspace commander to the deck before switching cards."
    :current-saved="currentSaved" :busy="busy" :can-print="canPrint" tone="violet"
    @move="(id, direction) => emit('move', id, direction)" @remove="emit('remove', $event)" @print-deck="emit('printDeck')"
  >
    <template #card="{ item }">
            <button
              type="button"
              :disabled="busy || !currentSaved"
              :aria-label="`Open ${item.label} in workspace`"
              :aria-pressed="item.id === currentId"
              class="w-full rounded-lg border border-violet-300/30 bg-gradient-to-b from-[#353557] to-[#696474] p-2 text-left text-violet-50 hover:border-violet-300 focus-visible:outline focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-60"
              @click="emit('select', item.id)"
            >
              <div class="flex items-start justify-between gap-1">
                <span class="min-w-0 truncate text-xs font-bold">{{ item.card.commander.name || 'Unnamed commander' }}</span>
                <span class="rounded-full bg-violet-500 px-1.5 text-xs font-bold">{{ item.card.mode.mode || '–' }}</span>
              </div>
              <p class="mt-1 truncate text-[0.6rem] uppercase text-slate-300">{{ item.card.commander.faction || 'No faction' }}</p>
              <div class="mt-2 flex h-20 gap-1">
                <div class="relative w-1/2 overflow-hidden rounded bg-slate-600">
                  <PortraitImage v-if="portraits[item.id]" :src="portraits[item.id]!" :crop="item.card.commander.portrait?.crop" label="Commander portrait preview" @error="emit('portraitError')" />
                </div>
                <div class="min-w-0 flex-1 overflow-hidden text-[0.55rem] leading-tight">
                  <span class="font-bold uppercase text-violet-200">Orders</span>
                  <p class="mt-1 break-words">{{ item.card.mode.orders.join(', ') || 'No orders' }}</p>
                </div>
              </div>
              <div class="mt-2 grid grid-cols-3 gap-1 text-[0.5rem] leading-tight">
                <div v-for="group in [{ color: 'bg-red-800', items: item.card.mode.redTargetFilters }, { color: 'bg-yellow-700', items: item.card.mode.yellowTargetFilters }, { color: 'bg-blue-800', items: item.card.mode.blueTargetFilters }]" :key="group.color" class="min-w-0 overflow-hidden rounded bg-slate-800 p-1">
                  <div :class="group.color" class="mb-1 h-1 rounded"></div>
                  <p v-for="(item, index) in group.items.slice(0, 3)" :key="index" class="truncate">{{ filterLabel(item, filters) }}</p>
                </div>
              </div>
            </button>
    </template>
  </DeckTray>
</template>
