<script setup lang="ts">
import RuleListField from '../atoms/RuleListField.vue'
import CardView from './CardView.vue'

defineProps<{
  commander: any
  mode: any
  initialFlipped?: boolean
}>()

const emit = defineEmits<{
  edit: []
}>()
</script>

<template>
  <CardView orientation="portrait" :initial-flipped="initialFlipped ?? false">
    <template #front>
      <div class="relative flex h-full w-full flex-col overflow-hidden rounded-[18px] bg-gradient-to-b from-[#11111c]/95 to-[#2a2437]/95 p-3.5 text-violet-50 before:absolute before:inset-2 before:rounded-xl before:border before:border-violet-300/30">
        <button
          class="absolute right-3 top-3 z-20 grid h-7 w-7 place-items-center rounded-full border border-violet-300/40 bg-white/5 text-violet-200 transition hover:border-violet-200 hover:text-violet-50"
          type="button"
          aria-label="Edit commander card"
          @click="emit('edit')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="h-3.5 w-3.5 fill-current">
            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
          </svg>
        </button>

        <div class="relative z-10 flex items-start justify-between gap-2.5">
          <div>
            <h3 class="m-0 text-[1.2rem] leading-[1.1]">{{ commander.name }}</h3>
          </div>
          <span class="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-violet-300 text-sm font-extrabold text-white">{{ mode.mode }}</span>
        </div>

        <p class="relative z-10 mb-3 mt-1 text-[0.7rem] uppercase tracking-[0.08em] text-slate-300">
          {{ commander.faction }}
        </p>

        <div class="relative z-10 mt-3">
          <RuleListField label="Orders" :items="mode.orders" />
        </div>

        <div class="relative z-10 mt-3 grid grid-cols-3 gap-2.5">
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="Red" :items="mode.redTargetFilters" rule-filters />
          </div>
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="Yellow" :items="mode.yellowTargetFilters" rule-filters />
          </div>
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="Blue" :items="mode.blueTargetFilters" rule-filters />
          </div>
        </div>
      </div>
    </template>

    <template #back>
      <div class="relative flex h-full w-full flex-col overflow-hidden rounded-[18px] bg-gradient-to-b from-[#11111c]/95 to-[#2a2437]/95 p-3.5 text-violet-50 before:absolute before:inset-2 before:rounded-xl before:border before:border-violet-300/30">
        <div class="relative z-10 flex items-start justify-between gap-2.5">
          <div>
            <h3 class="m-0 text-[1.2rem] leading-[1.1]">{{ commander.name }}</h3>
          </div>
          <span class="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-violet-300 text-sm font-extrabold text-white">{{ mode.mode }}</span>
        </div>

        <p class="relative z-10 mb-3 mt-1 text-[0.7rem] uppercase tracking-[0.08em] text-slate-300">
          {{ commander.faction }}
        </p>

        <div class="relative z-10 mt-3">
          <RuleListField label="Support Orders" :items="mode.supportOrders" />
        </div>

        <div class="relative z-10 mt-3 grid grid-cols-3 gap-2.5">
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="Emplacements" :items="mode.emplacementTargetFilters" rule-filters />
          </div>
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="Artillery" :items="mode.artilleryTargetFilters" rule-filters />
          </div>
          <div class="grid min-w-0 gap-1.5">
            <RuleListField label="BSP Cards" :items="mode.bspCardTargetFilters" rule-filters />
          </div>
        </div>

        <div class="relative z-10 mt-3">
          <RuleListField label="Strategy Decisions" :items="mode.strategyDecisions" />
        </div>
      </div>
    </template>
  </CardView>
</template>
