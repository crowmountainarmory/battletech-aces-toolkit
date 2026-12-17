<script setup lang="ts">
const props = defineProps<{ label: string; items: string[]; maxItems?: number }>()
const emit = defineEmits<{ update: [items: string[]] }>()

function updateItem(index: number, event: Event): void {
  const target = event.target
  if (!(target instanceof HTMLInputElement)) return
  const items = [...props.items]
  items[index] = target.value
  emit('update', items)
}
</script>

<template>
  <section class="grid gap-1">
    <div class="flex items-center justify-between gap-2">
      <h4 class="m-0 font-semibold uppercase tracking-wider text-violet-200">{{ label }}</h4>
      <button
        type="button"
        class="rounded px-1 text-violet-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300"
        :aria-label="`Add ${label} item`"
        :disabled="maxItems !== undefined && items.length >= maxItems"
        :title="maxItems !== undefined && items.length >= maxItems ? `Maximum of ${maxItems} items` : undefined"
        @click="emit('update', [...items, ''])"
      >+</button>
    </div>
    <div v-for="(item, index) in items" :key="index" class="group flex items-center gap-1">
      <input
        :value="item"
        :aria-label="`${label} ${index + 1}`"
        class="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-violet-50 hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none"
        @input="updateItem(index, $event)"
      />
      <button
        type="button"
        class="rounded px-1 text-violet-200 opacity-0 focus:opacity-100 group-hover:opacity-100"
        :aria-label="`Remove ${label} ${index + 1}`"
        @click="emit('update', items.filter((_, itemIndex) => itemIndex !== index))"
      >×</button>
    </div>
  </section>
</template>

<style scoped>
h4,
input {
  font-size: 0.65rem;
}
</style>
