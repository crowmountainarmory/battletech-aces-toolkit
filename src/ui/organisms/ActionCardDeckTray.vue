<script setup lang="ts">
import { computed, ref } from 'vue'
import { groupActionCards } from '../../application/actionCards'
import type { ActionCardDetailsDto, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'

const props = defineProps<{
  cards: ActionCardDetailsDto[]
  filters: RuleFilterDto[]
  currentId: string
  currentSaved: boolean
  busy: boolean
  canPrint?: boolean
}>()
const emit = defineEmits<{ select: [id: string]; printDeck: [] }>()
const expanded = ref(false)
const groups = computed(() => groupActionCards(props.cards))

function filterLabel(id: string): string {
  return props.filters.find((filter) => filter.id === id)?.label ?? id
}

function orderNumber(card: ActionCardDetailsDto): string {
  return String(card.movementCard.defaultOrderNumber).padStart(3, '0')
}
</script>

<template>
  <section aria-label="Action Card deck tray" class="mb-5 overflow-hidden rounded-xl border border-amber-300/30 bg-slate-950/60">
    <div class="flex items-center">
    <button type="button" class="flex min-w-0 flex-1 items-center justify-between gap-4 px-4 py-3 text-left text-amber-50 hover:bg-amber-500/10" :aria-expanded="expanded" aria-controls="action-deck-cards" @click="expanded = !expanded">
      <span class="font-bold">Action cards <span class="ml-1 rounded-full bg-amber-700/60 px-2 py-0.5 text-sm">{{ cards.length }}</span></span>
      <span class="text-sm text-amber-200">{{ expanded ? 'Hide cards' : 'Show cards' }}</span>
    </button>
    <button type="button" class="mr-3 shrink-0 rounded-lg border border-amber-300/40 px-3 py-1.5 text-sm text-amber-50 hover:bg-amber-500/20 disabled:opacity-50" :disabled="busy || !canPrint" @click="emit('printDeck')">Print deck / Save PDF</button>
    </div>
    <div v-if="expanded" id="action-deck-cards" class="border-t border-amber-300/20 p-4">
      <p v-if="!cards.length" class="m-0 text-sm text-slate-300">No Action Cards saved to this deck yet.</p>
      <template v-else>
        <p v-if="!currentSaved" class="mb-3 text-sm text-amber-200">Save the workspace Action Card to the deck before switching cards.</p>
        <div class="flex items-start gap-4 overflow-x-auto pb-2">
          <section v-for="group in groups" :key="group.role" class="w-48 shrink-0" :aria-label="`${group.role} Action Cards`">
            <h3 class="mb-2 truncate text-sm font-bold text-amber-100">{{ group.role }}</h3>
            <div class="flex flex-col">
              <button
                v-for="card in group.cards"
                :key="card.actionCard.id"
                type="button"
                :disabled="busy || !currentSaved"
                :aria-label="`Open ${card.actionCard.role || 'unnamed role'} Movement ${orderNumber(card)} in workspace`"
                :aria-pressed="card.actionCard.id === currentId"
                class="relative -mt-[5.5rem] aspect-[7/5] w-full overflow-hidden rounded-lg border border-amber-200/60 bg-gradient-to-b from-[#8b5e3c] to-[#49301f] p-2 text-left text-amber-50 shadow-lg first:mt-0 hover:border-amber-100 focus-visible:outline focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                @click="emit('select', card.actionCard.id)"
              >
                <div class="flex items-start justify-between gap-1">
                  <div class="min-w-0"><p class="truncate text-xs font-bold">{{ card.actionCard.role }}</p><p class="pl-2 text-[0.55rem] uppercase">Movement</p></div>
                  <span class="text-base font-black">{{ orderNumber(card) }}</span>
                </div>
                <div class="mt-1 flex h-[calc(100%-2.5rem)] gap-1 overflow-hidden">
                  <div v-for="filter in card.movementFilters" :key="filter.id" class="min-w-0 flex-1 overflow-hidden rounded bg-[#e6c9a5] p-1 text-[0.5rem] leading-tight text-black">
                    <p class="truncate font-bold">{{ filter.profile }}</p>
                    <p v-if="filter.condition" class="truncate">{{ filter.condition }}</p>
                    <p v-for="(id, index) in filter.targetFilterIds" :key="`target-${index}`" class="truncate">{{ filterLabel(id) }}</p>
                    <p v-for="(id, index) in card.movementFilterActions[filter.id] ?? []" :key="`movement-${index}`" class="truncate">{{ filterLabel(id) }}</p>
                  </div>
                </div>
              </button>
            </div>
          </section>
        </div>
      </template>
    </div>
  </section>
</template>
