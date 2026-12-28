<script setup lang="ts">
import type { DeckPrintPage } from '../../application/deckPrint'
import type { RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import ActionCardTemplate from './ActionCardTemplate.vue'
import CommanderCardTemplate from './CommanderCardTemplate.vue'
import OrderCardTemplate from './OrderCardTemplate.vue'

defineProps<{
  pages: DeckPrintPage[]
  filters: RuleFilterDto[]
  portraits: Record<string, string>
}>()
</script>

<template>
  <div class="deck-print-root">
    <section v-for="(page, pageIndex) in pages" :key="pageIndex" class="deck-print-page" :aria-label="page.kind === 'commander' ? 'Commander cards print page' : page.kind === 'order' ? 'Order Cards print page' : `${page.role} Action Cards print page`">
      <div v-if="page.kind === 'commander'" class="deck-print-commanders">
        <template v-for="side in (['front', 'back'] as const)" :key="side">
          <div v-for="(card, index) in page.cards" :key="card.commander.id" class="deck-print-commander" :style="{ gridColumn: index + 1, gridRow: side === 'front' ? 1 : 2 }">
            <CommanderCardTemplate :commander="card.commander" :mode="card.mode" :filters="filters" :selected-filter="null" :photo-src="portraits[card.commander.id]" :print-side="side" />
          </div>
        </template>
      </div>
      <div v-else-if="page.kind === 'action'" class="deck-print-actions">
        <template v-for="card in page.cards" :key="card.actionCard.id">
          <div v-for="side in (['movement', 'combat'] as const)" :key="side" class="deck-print-action">
            <ActionCardTemplate :details="card" :filters="filters" :selected-filter="null" :print-side="side" />
          </div>
        </template>
      </div>
      <div v-else class="deck-print-orders">
        <template v-for="(card, index) in page.cards" :key="card.id">
          <div v-for="side in (['front', 'back'] as const)" :key="side" class="deck-print-order" :style="{ gridColumn: side === 'front' ? 1 : 2, gridRow: index + 1 }">
            <OrderCardTemplate :card="card" :filters="filters" :selected-filter="null" :print-side="side" />
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<style>
.deck-print-root {
  position: fixed;
  top: 0;
  left: -100000px;
  visibility: hidden;
  pointer-events: none;
  color: black;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

@page {
  size: letter portrait;
  margin: 0.25in;
}

.deck-print-page {
  width: 8in;
  height: 10.5in;
  break-after: page;
}

.deck-print-page:last-child {
  break-after: auto;
}

.deck-print-commanders {
  display: grid;
  grid-template-columns: repeat(3, 2.5in);
  grid-template-rows: repeat(2, 3.5in);
  gap: 0.125in;
}

.deck-print-actions {
  display: grid;
  grid-template-columns: repeat(2, 3.5in);
  grid-auto-rows: 2.5in;
  gap: 0.125in;
}

.deck-print-orders {
  display: grid;
  grid-template-columns: repeat(2, 3.5in);
  grid-template-rows: repeat(4, 2.5in);
  gap: 0.125in;
}

.deck-print-order {
  width: 672px;
  height: 480px;
  zoom: 0.5;
}

.deck-print-commander {
  width: 400px;
  zoom: 0.6;
}

.deck-print-action {
  width: 672px;
  height: 480px;
  zoom: 0.5;
}

.deck-print-root .action-print-template > div {
  display: block;
}

.deck-print-root article {
  box-shadow: none;
  overflow: hidden;
}

.deck-print-root button:not([aria-label="Change commander portrait"]) {
  display: none !important;
}

.deck-print-root [data-filter-controls],
.deck-print-root section[aria-label$="filters"] > p,
.deck-print-root [data-placeholder]::before {
  display: none !important;
}

.deck-print-root input::placeholder {
  color: transparent;
}

.deck-print-root section[aria-label$="filters"] li {
  height: auto;
  min-height: 1.5rem;
}

.deck-print-root section[aria-label$="filters"] li > span {
  overflow: visible;
  white-space: normal;
  overflow-wrap: anywhere;
  text-overflow: clip;
}

@media print {
  body:has(.deck-print-root) #app {
    display: none !important;
  }

  body:has(.deck-print-root) {
    min-height: 0;
    background: white;
  }

  .deck-print-root {
    position: static;
    visibility: visible;
  }

  .deck-print-root .action-card-face.bg-gradient-to-b {
    position: relative;
    isolation: isolate;
    background-image: none;
  }

  /* Printing the gradient directly on the card can misplace it across PDF pages. */
  .deck-print-root .action-card-face.bg-gradient-to-b::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0;
    --tw-gradient-stops: inherit;
    background-image: linear-gradient(var(--tw-gradient-stops));
  }
}
</style>
