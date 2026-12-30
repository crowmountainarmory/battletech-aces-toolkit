<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { displayCustomPart, displayRuleListItem } from './ruleFilterIcons'
import type { DisplayRuleListItem, RuleListItem } from './ruleFilterIcons'
import { defaultRuleFilterSeeds } from '../../infrastructure/indexeddb/seeds/ruleFilters'

const props = defineProps<{
  item: RuleListItem
  ruleFilters?: boolean
}>()

const displayItem = ref<DisplayRuleListItem>()
const customParts = computed(() => typeof props.item === 'string'
  ? props.ruleFilters ? defaultRuleFilterSeeds.find((seed) => seed.label === props.item)?.customParts : undefined
  : props.item.customParts)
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

function handleCustomIconError(event: Event, iconName: string): void {
  console.warn(`Unable to render Aces icon "${iconName}" for a custom movement filter.`)
  if (event.currentTarget instanceof HTMLImageElement) {
    event.currentTarget.replaceWith(document.createTextNode(iconName))
  }
}
</script>

<template>
  <span
    v-if="customParts"
    class="whitespace-pre-wrap"
    :role="customParts.some((part) => part.iconName) ? 'img' : undefined"
    :aria-label="customParts.some((part) => part.iconName) ? (typeof item === 'string' ? item : item.label) : undefined"
    :title="typeof item === 'string' ? item : item.label"
  >
    <template v-for="(part, index) in customParts" :key="index">
      <span>{{ part.prefix }}</span>
      <template v-if="part.iconName">
        <img v-if="displayCustomPart(part).iconUrl" :src="displayCustomPart(part).iconUrl" :alt="part.iconName" class="inline-block h-4 w-4 align-middle" :class="{ '!w-10': ['red', 'yellow', 'blue'].includes(part.iconName) }" @error="handleCustomIconError($event, part.iconName)" />
        <span v-else>{{ part.iconName }}</span>
      </template>
      <span>{{ part.postfix }}</span>
    </template>
  </span>
  <span
    v-else-if="displayItem"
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
