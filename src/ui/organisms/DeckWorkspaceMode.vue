<script setup lang="ts">
import { ref } from 'vue'

const DeckMode = {
  Commander: 'commander',
  Action: 'action',
  Order: 'order'
} as const

type DeckMode = typeof DeckMode[keyof typeof DeckMode]

const props = defineProps<{
    initialMode?: DeckMode
}>()
const emit = defineEmits<{
  editMode: [mode: DeckMode]
}>()

let currentMode = ref<DeckMode>(DeckMode.Commander)

function setMode(mode: DeckMode):void {
    console.log(`Setting mode to ${mode}`)
    currentMode.value = mode
    emit('editMode', mode)
}

if(props.initialMode) {
    setMode(props.initialMode)
}

</script>
<template>
    <div class="flex flex-col gap-4">
        <div class="flex content-between justify-stretch border-b-2 border-violet-300/20">
            <button type="button" @click="setMode(DeckMode.Commander)" class="p-4" :class="{ 'font-bold bg-violet-500/20 border-b-2 border-amber-300': currentMode === DeckMode.Commander }">Edit Commander Cards</button>
            <button type="button" @click="setMode(DeckMode.Action)" class="p-4" :class="{ 'font-bold bg-violet-500/20 border-b-2 border-amber-300': currentMode === DeckMode.Action }">Edit Action Cards</button>
            <button type="button" @click="setMode(DeckMode.Order)" class="p-4" :class="{ 'font-bold bg-violet-500/20 border-b-2 border-amber-300': currentMode === DeckMode.Order }">Edit Order Cards</button>
        </div>
        <slot v-if="currentMode === DeckMode.Commander" name="commander">
            Commander Mode
        </slot>
        <slot v-if="currentMode === DeckMode.Action" name="action">
            Action Mode
        </slot>
        <slot v-if="currentMode === DeckMode.Order" name="order">
            Order Mode
        </slot>
    </div>
</template>