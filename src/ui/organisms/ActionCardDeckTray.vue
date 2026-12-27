<script setup lang="ts">
import { computed } from 'vue'
import { groupActionCards } from '../../application/actionCards'
import type { ActionCardDetailsDto, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import DeckTray from './DeckTray.vue'

const props = defineProps<{
  cards: ActionCardDetailsDto[]
  filters: RuleFilterDto[]
  currentId: string
  currentSaved: boolean
  busy: boolean
  canPrint?: boolean
}>()
const emit = defineEmits<{ select: [id: string]; move: [id: string, direction: -1 | 1]; remove: [id: string]; printDeck: [] }>()
const groups = computed(() => groupActionCards(props.cards))
const trayGroups = computed(() => groups.value.map((group) => ({
  id: group.role,
  label: group.role,
  ariaLabel: `${group.role} Action Cards`,
  items: group.cards.map((card) => ({
    id: card.actionCard.id,
    label: `${card.actionCard.role || 'unnamed role'} Movement ${orderNumber(card)}`,
    card,
  })),
})))

function filterLabel(id: string): string {
  return props.filters.find((filter) => filter.id === id)?.label ?? id
}

function orderNumber(card: ActionCardDetailsDto): string {
  return String(card.movementCard.defaultOrderNumber).padStart(3, '0')
}
</script>

<template>
  <DeckTray
    label="Action Card deck tray" title="Action cards" controls-id="action-deck-cards"
    :groups="trayGroups" :count="cards.length" empty-text="No Action Cards saved to this deck yet."
    draft-text="Save the workspace Action Card to the deck before switching cards."
    :current-saved="currentSaved" :busy="busy" :can-print="canPrint" tone="amber" stacked
    @move="(id, direction) => emit('move', id, direction)" @remove="emit('remove', $event)" @print-deck="emit('printDeck')"
  >
    <template #card="{ item }">
              <button
                type="button"
                :disabled="busy || !currentSaved"
                :aria-label="`Open ${item.label} in workspace`"
                :aria-pressed="item.id === currentId"
                class="relative aspect-[7/5] w-full overflow-hidden rounded-lg border border-amber-200/60 bg-gradient-to-b from-[#8b5e3c] to-[#49301f] p-2 text-left text-amber-50 shadow-lg hover:border-amber-100 focus-visible:outline focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                @click="emit('select', item.id)"
              >
                <div class="flex items-start justify-between gap-1">
                  <div class="min-w-0"><p class="truncate text-xs font-bold">{{ item.card.actionCard.role }}</p><p class="pl-2 text-[0.55rem] uppercase">Movement</p></div>
                  <span class="text-base font-black">{{ orderNumber(item.card) }}</span>
                </div>
                <div class="mt-1 flex h-[calc(100%-2.5rem)] gap-1 overflow-hidden">
                  <div v-for="filter in item.card.movementFilters" :key="filter.id" class="min-w-0 flex-1 overflow-hidden rounded bg-[#e6c9a5] p-1 text-[0.5rem] leading-tight text-black">
                    <p class="truncate font-bold">{{ filter.profile }}</p>
                    <p v-if="filter.condition" class="truncate">{{ filter.condition }}</p>
                    <p v-for="(id, index) in filter.targetFilterIds" :key="`target-${index}`" class="truncate">{{ filterLabel(id) }}</p>
                    <p v-for="(id, index) in item.card.movementFilterActions[filter.id] ?? []" :key="`movement-${index}`" class="truncate">{{ filterLabel(id) }}</p>
                  </div>
                </div>
              </button>
    </template>
  </DeckTray>
</template>
