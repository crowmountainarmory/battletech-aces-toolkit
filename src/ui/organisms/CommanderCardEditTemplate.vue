<script setup lang="ts">
import EditableListTray from '../atoms/EditableListTray.vue'
import CardView from './CardView.vue'

defineProps<{
  initialFlipped?: boolean
}>()

const emit = defineEmits<{
  save: []
}>()

const commander = defineModel<any>('commander', { required: true })
const mode = defineModel<any>('mode', { required: true })
</script>

<template>
  <CardView orientation="portrait" :initial-flipped="initialFlipped ?? false">
    <template #front>
      <div class="relative flex h-full w-full flex-col overflow-y-auto rounded-[18px] bg-gradient-to-b from-[#11111c]/95 to-[#2a2437]/95 p-3.5 text-violet-50 before:absolute before:inset-2 before:rounded-xl before:border before:border-violet-300/30">
        <button
          class="absolute right-3 top-3 z-20 grid h-7 w-7 place-items-center rounded-full border border-violet-300/40 bg-white/5 text-violet-200 transition hover:border-violet-200 hover:text-violet-50"
          type="button"
          aria-label="Save commander card"
          @click="emit('save')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="h-3.5 w-3.5 fill-current">
            <path d="M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM15 9H6V5h9v4z" />
          </svg>
        </button>

        <div class="relative z-10 flex items-start justify-between gap-2.5">
          <input
            v-model="commander.name"
            class="m-0 min-w-0 flex-1 border-none bg-transparent text-[1.2rem] leading-[1.1] text-violet-50 outline-none focus:border-b focus:border-violet-300/50"
            type="text"
          />
          <input
            v-model="mode.mode"
            class="h-9 w-9 rounded-full border-none bg-gradient-to-br from-violet-500 to-violet-300 text-center text-sm font-extrabold text-white outline-none"
            type="text"
            maxlength="1"
          />
        </div>

        <input
          v-model="commander.faction"
          class="relative z-10 mb-3 mt-1 border-none bg-transparent text-[0.7rem] uppercase tracking-[0.08em] text-slate-300 outline-none focus:border-b focus:border-violet-300/50"
          type="text"
        />

        <div class="relative z-10 mt-3">
          <EditableListTray label="Orders" v-model:items="mode.orders" add-label="Add order" />
        </div>

        <div class="relative z-10 mt-3 grid grid-cols-3 gap-2.5">
          <EditableListTray label="Red" v-model:items="mode.redTargetFilters" add-label="Add filter" reorderable rule-filters />
          <EditableListTray label="Yellow" v-model:items="mode.yellowTargetFilters" add-label="Add filter" reorderable rule-filters />
          <EditableListTray label="Blue" v-model:items="mode.blueTargetFilters" add-label="Add filter" reorderable rule-filters />
        </div>
      </div>
    </template>

    <template #back>
      <div class="relative flex h-full w-full flex-col overflow-y-auto rounded-[18px] bg-gradient-to-b from-[#11111c]/95 to-[#2a2437]/95 p-3.5 text-violet-50 before:absolute before:inset-2 before:rounded-xl before:border before:border-violet-300/30">
        <div class="relative z-10 flex items-start justify-between gap-2.5">
          <h3 class="m-0 text-[1.2rem] leading-[1.1]">{{ commander.name }}</h3>
          <span class="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-violet-300 text-sm font-extrabold text-white">{{ mode.mode }}</span>
        </div>

        <p class="relative z-10 mb-3 mt-1 text-[0.7rem] uppercase tracking-[0.08em] text-slate-300">
          {{ commander.faction }}
        </p>

        <div class="relative z-10 mt-3">
          <EditableListTray label="Support Orders" v-model:items="mode.supportOrders" add-label="Add order" />
        </div>

        <div class="relative z-10 mt-3 grid grid-cols-3 gap-2.5">
          <EditableListTray label="Emplacements" v-model:items="mode.emplacementTargetFilters" add-label="Add filter" reorderable rule-filters />
          <EditableListTray label="Artillery" v-model:items="mode.artilleryTargetFilters" add-label="Add filter" reorderable rule-filters />
          <EditableListTray label="BSP Cards" v-model:items="mode.bspCardTargetFilters" add-label="Add filter" reorderable rule-filters />
        </div>

        <div class="relative z-10 mt-3">
          <EditableListTray label="Strategy Decisions" v-model:items="mode.strategyDecisions" add-label="Add decision" />
        </div>
      </div>
    </template>
  </CardView>
</template>
