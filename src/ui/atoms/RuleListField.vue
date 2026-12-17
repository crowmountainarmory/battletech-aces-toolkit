<script setup lang="ts">
import RuleFilterItem from './RuleFilterItem.vue'
import type { RuleListItem } from './ruleFilterIcons'

defineProps<{
  label?: string
  items?: RuleListItem[]
  ruleFilters?: boolean
}>()

</script>

<template>
  <div class="grid min-w-0 gap-1.5">
    <p v-if="label" class="m-0 text-[0.56rem] uppercase tracking-[0.1em] text-violet-200">
      {{ label }}
    </p>
    <div class="break-words text-[0.68rem] leading-[1.45] text-violet-50">
      <template v-if="items?.length">
        <template v-for="(item, index) in items" :key="index">
          <RuleFilterItem :item="item" :rule-filters="ruleFilters" />
        </template>
      </template>
      <template v-else>—</template>
    </div>
  </div>
</template>
