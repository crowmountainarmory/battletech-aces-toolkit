<script setup lang="ts">
import { computed } from 'vue'
import type { OrderCardDto } from '../../infrastructure/indexeddb/dto/card'
import DeckTray from './DeckTray.vue'

const props = defineProps<{
  cards: OrderCardDto[]
  currentId: string
  busy: boolean
  canPrint?: boolean
}>()
const emit = defineEmits<{ select: [id: string]; move: [id: string, direction: -1 | 1]; remove: [id: string]; printDeck: [] }>()
const groups = computed(() => [{
  id: 'orders',
  items: props.cards.map((card) => ({
    id: card.id,
    label: `${String(card.orderNumber).padStart(3, '0')} ${card.name || 'Unnamed Order'}`,
  })),
}])
</script>

<template>
  <DeckTray
    label="Order Card deck tray" title="Order Cards" controls-id="order-deck-cards"
    :groups="groups" :count="cards.length" empty-text="No Order Cards in this deck yet."
    :current-saved="true" :busy="busy" :can-print="canPrint" tone="sky"
    @move="(id, direction) => emit('move', id, direction)" @remove="emit('remove', $event)" @print-deck="emit('printDeck')"
  >
    <template #card="{ item }">
      <button type="button" :disabled="busy" :aria-label="`Open ${item.label} in workspace`" :aria-pressed="item.id === currentId" class="w-full rounded-lg border border-sky-300/40 bg-[#e8f4f4] px-3 py-2 text-left text-slate-900 hover:bg-white disabled:opacity-50" @click="emit('select', item.id)">{{ item.label }}</button>
    </template>
  </DeckTray>
</template>
