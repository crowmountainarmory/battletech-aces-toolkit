<script setup lang="ts">
import { ref } from 'vue'
import { customPartsFromFilter, customPartsToInlineText, inlineTextToCustomParts } from '../../application/customMovementFilters'
import { filterDragType, parseFilterDrag } from '../../application/commanderFilters'
import { acesIconNames } from '../../infrastructure/indexeddb/dto/acesIcon'
import type { AcesIconName } from '../../infrastructure/indexeddb/dto/acesIcon'
import type { CustomMovementFilterPart, InlineTextSegment, RuleFilterDto, RuleFilterType } from '../../infrastructure/indexeddb/dto/card'
import { ruleFilterGroups } from '../../application/ruleFilterGroups'
import type { RuleFilterGroup } from '../../application/ruleFilterGroups'
import RuleFilterItem from '../atoms/RuleFilterItem.vue'
import InlineFilterText from '../atoms/InlineFilterText.vue'

const props = defineProps<{
  type: RuleFilterType
  filters: RuleFilterDto[]
  save: (name: string, parts: CustomMovementFilterPart[], group?: RuleFilterGroup) => Promise<void>
}>()
const emit = defineEmits<{ close: [] }>()
const name = ref('')
const group = ref<RuleFilterGroup | ''>('')
const editor = ref<InstanceType<typeof InlineFilterText> | null>(null)
const text = ref('')
const segments = ref<InlineTextSegment[]>([])
const error = ref('')
const saving = ref(false)

function iconData(icon: AcesIconName): string {
  return JSON.stringify({ kind: 'library', filterId: `aces-icon:${icon}` })
}

function startDragging(event: DragEvent, icon: AcesIconName): void {
  if (saving.value) return
  event.dataTransfer?.setData(filterDragType, iconData(icon))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
}

function resolveFilter(data: string): InlineTextSegment[] {
  const drag = parseFilterDrag(data)
  if (!drag || drag.kind !== 'library') throw new Error(`Drag an icon or an available ${props.type} filter into the text.`)
  const icon = acesIconNames.find((item) => drag.filterId === `aces-icon:${item}`)
  if (icon) return customPartsToInlineText([{ prefix: '', iconName: icon, postfix: '' }])
  const filter = props.filters.find((item) => item.id === drag.filterId && item.type === props.type)
  if (!filter) throw new Error(`The selected ${props.type} filter is no longer available.`)
  return customPartsToInlineText(customPartsFromFilter(filter, props.type))
}

function updateText(value: string, updated: InlineTextSegment[]): void {
  text.value = value
  segments.value = updated
}

async function submit(): Promise<void> {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await props.save(name.value, inlineTextToCustomParts(segments.value), group.value || undefined)
    emit('close')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : `Unable to save the custom ${props.type} filter.`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="mt-3 grid gap-3 rounded-xl border border-amber-300/30 bg-slate-950/60 p-3 text-sm text-violet-50" :aria-label="`Custom ${type} filter editor`" @submit.prevent="submit">
    <h4 class="m-0 font-bold text-amber-100">Custom {{ type }} filter</h4>
    <label class="grid gap-1">Name
      <input v-model="name" :disabled="saving" class="min-w-0 rounded border border-violet-300/30 bg-slate-900 px-2 py-1" autocomplete="off" />
    </label>
    <label class="grid gap-1">Group
      <select v-model="group" :disabled="saving" class="min-w-0 rounded border border-violet-300/30 bg-slate-900 px-2 py-1">
        <option value="">Ungrouped</option>
        <option v-for="option in ruleFilterGroups[type]" :key="option" :value="option">{{ option }}</option>
      </select>
    </label>
    <p class="m-0 text-xs text-slate-300">Type text, optionally dragging icons or {{ type }} filters into it. Click an icon to insert it at the cursor.</p>
    <InlineFilterText
      ref="editor"
      label="Custom filter text"
      placeholder="Type text or drop an icon"
      :text="text"
      :segments="segments"
      :disabled="saving"
      :resolve-filter="resolveFilter"
      multiline
      class="min-h-12 rounded border border-violet-300/40 bg-slate-900 p-2"
      @update="updateText"
      @error="error = $event"
    />
    <div aria-label="Filter icons" class="flex max-h-40 flex-wrap gap-1 overflow-y-auto rounded border border-violet-300/25 p-2">
      <button
        v-for="icon in acesIconNames"
        :key="icon"
        type="button"
        :disabled="saving"
        :draggable="!saving"
        :aria-label="`Insert ${icon.replaceAll('_', ' ')} icon`"
        :title="icon.replaceAll('_', ' ')"
        class="cursor-grab rounded border border-violet-300/25 bg-white/5 p-1.5 hover:bg-violet-400/20 focus-visible:outline focus-visible:outline-violet-300 disabled:opacity-50"
        @dragstart="startDragging($event, icon)"
        @click="editor?.insertFilter(iconData(icon))"
      ><RuleFilterItem :item="{ label: icon.replaceAll('_', ' '), iconName: icon, customParts: [{ prefix: '', iconName: icon, postfix: '' }] }" /></button>
    </div>
    <p v-if="error" role="alert" class="m-0 text-red-300">{{ error }}</p>
    <div class="flex flex-wrap gap-2">
      <button type="submit" :disabled="saving" class="rounded bg-amber-700 px-3 py-1 font-bold disabled:opacity-50">Save filter</button>
      <button type="button" :disabled="saving" class="rounded border border-violet-300/40 px-3 py-1 disabled:opacity-50" @click="emit('close')">Cancel</button>
    </div>
  </form>
</template>
