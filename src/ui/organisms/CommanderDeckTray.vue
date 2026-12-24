<script setup lang="ts">
import { ref } from 'vue'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import type { DeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import PortraitImage from '../atoms/PortraitImage.vue'

defineProps<{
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
const expanded = ref(false)

function filterLabel(value: string, filters: RuleFilterDto[]): string {
  return filters.find((filter) => filter.id === value)?.label ?? value
}
</script>

<template>
  <section aria-label="Commander deck tray" class="mb-5 overflow-hidden rounded-xl border border-violet-300/30 bg-slate-950/60">
    <div class="flex items-center">
    <button
      type="button"
      class="flex min-w-0 flex-1 items-center justify-between gap-4 px-4 py-3 text-left text-violet-50 hover:bg-violet-500/10"
      :aria-expanded="expanded"
      aria-controls="commander-deck-cards"
      @click="expanded = !expanded"
    >
      <span class="font-bold">Commander cards <span class="ml-1 rounded-full bg-violet-500/30 px-2 py-0.5 text-sm">{{ cards.length }}</span></span>
      <span class="text-sm text-violet-200">{{ expanded ? 'Hide cards' : 'Show cards' }}</span>
    </button>
    <button type="button" class="mr-3 shrink-0 rounded-lg border border-violet-300/40 px-3 py-1.5 text-sm text-violet-50 hover:bg-violet-500/20 disabled:opacity-50" :disabled="busy || !canPrint" @click="emit('printDeck')">Print deck / Save PDF</button>
    </div>
    <div v-if="expanded" id="commander-deck-cards" class="border-t border-violet-300/20 p-4">
      <p v-if="!cards.length" class="m-0 text-sm text-slate-300">No commander cards saved to this deck yet.</p>
      <template v-else>
        <p v-if="!currentSaved" class="mb-3 text-sm text-amber-200">Save the workspace commander to the deck before switching cards.</p>
        <div class="flex gap-3 overflow-x-auto pb-2">
          <div v-for="(card, index) in cards" :key="card.commander.id" class="w-36 shrink-0">
            <button
              type="button"
              :disabled="busy || !currentSaved"
              :aria-label="`Open ${card.commander.name || 'unnamed commander'} in workspace`"
              :aria-pressed="card.commander.id === currentId"
              class="w-full rounded-lg border border-violet-300/30 bg-gradient-to-b from-[#353557] to-[#696474] p-2 text-left text-violet-50 hover:border-violet-300 focus-visible:outline focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-60"
              @click="emit('select', card.commander.id)"
            >
              <div class="flex items-start justify-between gap-1">
                <span class="min-w-0 truncate text-xs font-bold">{{ card.commander.name || 'Unnamed commander' }}</span>
                <span class="rounded-full bg-violet-500 px-1.5 text-xs font-bold">{{ card.mode.mode || '–' }}</span>
              </div>
              <p class="mt-1 truncate text-[0.6rem] uppercase text-slate-300">{{ card.commander.faction || 'No faction' }}</p>
              <div class="mt-2 flex h-20 gap-1">
                <div class="relative w-1/2 overflow-hidden rounded bg-slate-600">
                  <PortraitImage v-if="portraits[card.commander.id]" :src="portraits[card.commander.id]!" :crop="card.commander.portrait?.crop" label="Commander portrait preview" @error="emit('portraitError')" />
                </div>
                <div class="min-w-0 flex-1 overflow-hidden text-[0.55rem] leading-tight">
                  <span class="font-bold uppercase text-violet-200">Orders</span>
                  <p class="mt-1 break-words">{{ card.mode.orders.join(', ') || 'No orders' }}</p>
                </div>
              </div>
              <div class="mt-2 grid grid-cols-3 gap-1 text-[0.5rem] leading-tight">
                <div v-for="group in [{ color: 'bg-red-800', items: card.mode.redTargetFilters }, { color: 'bg-yellow-700', items: card.mode.yellowTargetFilters }, { color: 'bg-blue-800', items: card.mode.blueTargetFilters }]" :key="group.color" class="min-w-0 overflow-hidden rounded bg-slate-800 p-1">
                  <div :class="group.color" class="mb-1 h-1 rounded"></div>
                  <p v-for="(item, index) in group.items.slice(0, 3)" :key="index" class="truncate">{{ filterLabel(item, filters) }}</p>
                </div>
              </div>
            </button>
            <div class="mt-2 flex items-center gap-1">
              <button type="button" class="rounded border border-violet-300/30 px-2 py-1 text-sm text-violet-50 hover:bg-violet-500/20 disabled:opacity-40" :disabled="busy || index === 0" :aria-label="`Move ${card.commander.name || 'unnamed commander'} left`" @click="emit('move', card.commander.id, -1)">←</button>
              <button type="button" class="rounded border border-violet-300/30 px-2 py-1 text-sm text-violet-50 hover:bg-violet-500/20 disabled:opacity-40" :disabled="busy || index === cards.length - 1" :aria-label="`Move ${card.commander.name || 'unnamed commander'} right`" @click="emit('move', card.commander.id, 1)">→</button>
              <button type="button" class="ml-auto rounded border border-red-400/40 px-2 py-1 text-xs text-red-200 hover:bg-red-500/20 disabled:opacity-40" :disabled="busy" :aria-label="`Remove ${card.commander.name || 'unnamed commander'} from deck`" @click="emit('remove', card.commander.id)">Remove</button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>
