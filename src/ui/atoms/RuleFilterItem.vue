<script setup lang="ts">
import { ref, watch } from 'vue'
import { displayRuleListItem } from './ruleFilterIcons'
import type { DisplayRuleListItem, RuleListItem } from './ruleFilterIcons'

const props = defineProps<{
  item: RuleListItem
  ruleFilters?: boolean
}>()

const displayItem = ref<DisplayRuleListItem>()
watch(
  () => [props.item, props.ruleFilters] as const,
  ([item, ruleFilters]) => {
    displayItem.value = displayRuleListItem(item, ruleFilters ?? false)
  },
  { immediate: true, deep: true },
)

function handleIconError(): void {
  if (!displayItem.value) return
  console.warn(`Unable to render Aces icon "${displayItem.value.iconName}" for rule filter "${displayItem.value.originalLabel}".`)
  displayItem.value.label = displayItem.value.originalLabel
  displayItem.value.iconUrl = undefined
}
</script>

<template>
  <span
    v-if="displayItem"
    class="inline"
    :role="displayItem.iconUrl ? 'img' : undefined"
    :aria-label="displayItem.iconUrl ? displayItem.originalLabel : undefined"
    :title="displayItem.iconUrl ? displayItem.originalLabel : undefined"
  >
    <img
      v-if="displayItem.iconUrl"
      :src="displayItem.iconUrl"
      alt=""
      class="mr-1 inline-block h-4 align-middle"
      :class="['red', 'yellow', 'blue'].includes(displayItem.iconName ?? '') ? 'w-10' : 'w-4'"
      @error="handleIconError"
    />
    <span>{{ displayItem.label }}</span>
  </span>
</template>
