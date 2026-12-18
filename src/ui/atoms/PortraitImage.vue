<script setup lang="ts">
import type { PortraitCrop } from '../../infrastructure/indexeddb/dto/card'

defineProps<{ src: string; crop?: PortraitCrop; label?: string }>()
const emit = defineEmits<{ error: [] }>()
</script>

<template>
  <svg
    v-if="crop"
    :viewBox="`${crop.x} ${crop.y} ${crop.width} ${crop.height}`"
    preserveAspectRatio="xMidYMid slice"
    role="img"
    :aria-label="label ?? 'Commander portrait'"
    class="h-full w-full"
  >
    <image :href="src" :width="crop.imageWidth" :height="crop.imageHeight" preserveAspectRatio="none" @error="emit('error')" />
  </svg>
  <img v-else :src="src" :alt="label ?? 'Commander portrait'" class="h-full w-full object-cover" @error="emit('error')" />
</template>
