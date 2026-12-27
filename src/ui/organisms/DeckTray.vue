<script setup lang="ts" generic="T extends { id: string; label: string }">
import { ref } from 'vue'

defineProps<{
  label: string
  title: string
  controlsId: string
  groups: { id: string; label?: string; ariaLabel?: string; items: T[] }[]
  count: number
  emptyText: string
  draftText?: string
  currentSaved: boolean
  busy: boolean
  canPrint?: boolean
  tone: 'violet' | 'amber' | 'sky'
  stacked?: boolean
}>()
const emit = defineEmits<{
  move: [id: string, direction: -1 | 1]
  remove: [id: string]
  printDeck: []
}>()
defineSlots<{ card(props: { item: T }): unknown }>()
const expanded = ref(false)

const colors = {
  violet: { border: 'border-violet-300/30', button: 'text-violet-50 hover:bg-violet-500/10', badge: 'bg-violet-500/30', hint: 'text-violet-200', divider: 'border-violet-300/20', control: 'border-violet-300/30 text-violet-50 hover:bg-violet-500/20' },
  amber: { border: 'border-amber-300/30', button: 'text-amber-50 hover:bg-amber-500/10', badge: 'bg-amber-700/60', hint: 'text-amber-200', divider: 'border-amber-300/20', control: 'border-amber-300/30 text-amber-50 hover:bg-amber-500/20' },
  sky: { border: 'border-sky-300/30', button: 'text-sky-50 hover:bg-sky-500/10', badge: 'bg-sky-700/60', hint: 'text-sky-200', divider: 'border-sky-300/20', control: 'border-sky-300/30 text-sky-50 hover:bg-sky-500/20' },
}
</script>

<template>
  <section :aria-label="label" class="mb-5 overflow-hidden rounded-xl border bg-slate-950/60" :class="colors[tone].border">
    <div class="flex items-center">
      <button type="button" class="flex min-w-0 flex-1 items-center justify-between gap-4 px-4 py-3 text-left" :class="colors[tone].button" :aria-expanded="expanded" :aria-controls="controlsId" @click="expanded = !expanded">
        <span class="font-bold">{{ title }} <span class="ml-1 rounded-full px-2 py-0.5 text-sm" :class="colors[tone].badge">{{ count }}</span></span>
        <span class="text-sm" :class="colors[tone].hint">{{ expanded ? 'Hide cards' : 'Show cards' }}</span>
      </button>
      <button type="button" class="mr-3 shrink-0 rounded-lg border px-3 py-1.5 text-sm disabled:opacity-50" :class="colors[tone].control" :disabled="busy || !canPrint" @click="emit('printDeck')">Print deck / Save PDF</button>
    </div>
    <div v-if="expanded" :id="controlsId" class="border-t p-4" :class="colors[tone].divider">
      <p v-if="!count" class="m-0 text-sm text-slate-300">{{ emptyText }}</p>
      <template v-else>
        <p v-if="!currentSaved && draftText" class="mb-3 text-sm text-amber-200">{{ draftText }}</p>
        <div class="flex items-start gap-4 overflow-x-auto pb-2">
          <section v-for="group in groups" :key="group.id" :aria-label="group.ariaLabel ?? group.label" :class="stacked ? 'w-48 shrink-0' : 'flex gap-3'">
            <h3 v-if="group.label" class="mb-2 truncate text-sm font-bold" :class="colors[tone].hint">{{ group.label }}</h3>
            <div v-for="(item, index) in group.items" :key="item.id" class="group" :class="stacked ? ['relative hover:z-10 focus-within:z-10', index ? '-mt-[5.5rem]' : ''] : 'w-36 shrink-0'">
              <slot name="card" :item="item" />
              <div class="flex items-center gap-1" :class="stacked ? 'pointer-events-none absolute right-1 bottom-1 left-1 rounded bg-slate-950/90 p-1 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100' : 'mt-2'">
                <button type="button" class="rounded border px-2 py-1 text-sm disabled:opacity-40" :class="colors[tone].control" :disabled="busy || index === 0" :aria-label="`Move ${item.label} ${stacked ? 'up' : 'left'}`" @click="emit('move', item.id, -1)">{{ stacked ? '↑' : '←' }}</button>
                <button type="button" class="rounded border px-2 py-1 text-sm disabled:opacity-40" :class="colors[tone].control" :disabled="busy || index === group.items.length - 1" :aria-label="`Move ${item.label} ${stacked ? 'down' : 'right'}`" @click="emit('move', item.id, 1)">{{ stacked ? '↓' : '→' }}</button>
                <button type="button" class="ml-auto rounded border border-red-400/40 px-2 py-1 text-xs text-red-200 hover:bg-red-500/20 disabled:opacity-40" :disabled="busy" :aria-label="`Remove ${item.label} from deck`" @click="emit('remove', item.id)">Remove</button>
              </div>
            </div>
          </section>
        </div>
      </template>
    </div>
  </section>
</template>
