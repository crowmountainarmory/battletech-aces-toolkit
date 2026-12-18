<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { bundledPortraits, calculatePortraitCrop, panPortraitCrop, validatePortraitFile, zoomPortraitCrop } from '../../application/portraits'
import type { CommanderPortrait } from '../../infrastructure/indexeddb/dto/card'
import type { UploadedPortrait } from '../../infrastructure/indexeddb/dto/portrait'
import PortraitImage from '../atoms/PortraitImage.vue'

const props = defineProps<{ aspect: number; uploads: UploadedPortrait[] }>()
const emit = defineEmits<{ close: []; select: [portrait: CommanderPortrait, upload?: UploadedPortrait] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const view = ref<'choose' | 'gallery' | 'upload'>('choose')
const error = ref('')
const file = ref<File | null>(null)
const preview = ref('')
const dimensions = ref({ width: 0, height: 0 })
const zoom = ref(1)
const horizontal = ref(0.5)
const vertical = ref(0.5)
const uploadUrls = props.uploads.map((upload) => ({ upload, url: URL.createObjectURL(upload.image) }))
let selectionRevision = 0
let drag: { pointerId: number; x: number; y: number } | null = null

const crop = computed(() => dimensions.value.width && dimensions.value.height
  ? calculatePortraitCrop(dimensions.value.width, dimensions.value.height, props.aspect, zoom.value, horizontal.value, vertical.value)
  : undefined)

function pan(deltaX: number, deltaY: number): void {
  if (!crop.value) return
  const position = panPortraitCrop(crop.value, deltaX, deltaY)
  horizontal.value = position.horizontal
  vertical.value = position.vertical
}

function changeZoom(factor: number): void {
  if (!crop.value) return
  const nextZoom = Math.max(1, Math.min(4, zoom.value * factor))
  const position = zoomPortraitCrop(crop.value, props.aspect, nextZoom)
  horizontal.value = position.horizontal
  vertical.value = position.vertical
  zoom.value = nextZoom
}

function startDrag(event: PointerEvent): void {
  if (drag || event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
  drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveDrag(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId || !crop.value || !(event.currentTarget instanceof HTMLElement)) return
  const bounds = event.currentTarget.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  pan((event.clientX - drag.x) * crop.value.width / bounds.width, (event.clientY - drag.y) * crop.value.height / bounds.height)
  drag.x = event.clientX
  drag.y = event.clientY
}

function endDrag(event: PointerEvent): void {
  if (drag?.pointerId === event.pointerId) drag = null
}

function wheelZoom(event: WheelEvent): void {
  event.preventDefault()
  const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 800 : 1
  changeZoom(Math.exp(-Math.max(-100, Math.min(100, event.deltaY * units)) * 0.002))
}

function cropKeydown(event: KeyboardEvent): void {
  if (view.value !== 'upload' || !preview.value || !crop.value || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))) return
  const { width, height } = crop.value
  switch (event.key) {
    case 'ArrowLeft': pan(-width * 0.05, 0); break
    case 'ArrowRight': pan(width * 0.05, 0); break
    case 'ArrowUp': pan(0, -height * 0.05); break
    case 'ArrowDown': pan(0, height * 0.05); break
    case '+': case '=': case 'Add': changeZoom(1.1); break
    case '-': case '_': case 'Subtract': changeZoom(1 / 1.1); break
    default: return
  }
  event.preventDefault()
}

async function chooseFile(event: Event): Promise<void> {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  if (!selected) return
  const revision = ++selectionRevision
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  file.value = null
  dimensions.value = { width: 0, height: 0 }
  error.value = ''
  let url = ''
  try {
    validatePortraitFile(selected)
    url = URL.createObjectURL(selected)
    const image = new Image()
    image.src = url
    await image.decode()
    if (revision !== selectionRevision) {
      URL.revokeObjectURL(url)
      return
    }
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
      throw new Error('Image dimensions are too large. Choose an image under 40 megapixels.')
    }
    file.value = selected
    preview.value = url
    dimensions.value = { width: image.naturalWidth, height: image.naturalHeight }
    zoom.value = 1
    horizontal.value = 0.5
    vertical.value = 0.5
  } catch (reason) {
    if (url) URL.revokeObjectURL(url)
    if (revision === selectionRevision) {
      error.value = reason instanceof Error ? reason.message : 'Unable to open the image.'
    }
  }
  input.value = ''
}

function useUpload(): void {
  if (!file.value || !crop.value) return
  const upload: UploadedPortrait = {
    id: crypto.randomUUID(),
    name: file.value.name,
    image: file.value,
    createdAt: new Date().toISOString(),
  }
  emit('select', { source: 'uploaded', id: upload.id, crop: crop.value }, upload)
}

onMounted(async () => {
  await nextTick()
  dialog.value?.showModal()
})
onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
  selectionRevision++
  if (preview.value) URL.revokeObjectURL(preview.value)
  for (const item of uploadUrls) URL.revokeObjectURL(item.url)
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="portrait-dialog-title" class="fixed inset-0 m-auto max-h-[90dvh] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-violet-300/30 bg-[#1a1824] p-5 text-violet-50 shadow-xl backdrop:bg-black/70" @cancel.prevent="emit('close')" @keydown="cropKeydown">
      <header class="mb-4 flex items-center justify-between gap-4">
        <h2 id="portrait-dialog-title" class="m-0 text-xl font-bold">Commander portrait</h2>
        <button type="button" class="rounded px-2 py-1 hover:bg-white/10 focus-visible:outline focus-visible:outline-violet-300" aria-label="Close portrait dialog" @click="emit('close')">×</button>
      </header>
      <p class="text-sm text-slate-300">Uploaded images stay in this browser.</p>
      <div v-if="view === 'choose'" class="flex flex-wrap gap-3">
        <button type="button" class="rounded-lg border border-violet-300/40 px-4 py-2 hover:bg-violet-400/10" @click="view = 'gallery'">Choose existing</button>
        <button type="button" class="rounded-lg border border-violet-300/40 px-4 py-2 hover:bg-violet-400/10" @click="view = 'upload'">Upload</button>
      </div>
      <template v-else>
        <button type="button" class="mb-3 rounded px-2 py-1 text-sm text-violet-200 hover:bg-white/10" @click="view = 'choose'; error = ''">← Back</button>
        <div v-if="view === 'gallery'">
          <section v-for="group in ['Female', 'Male'] as const" :key="group" :aria-label="`${group} portraits`" class="mb-5">
            <h3 class="mb-2 font-semibold">{{ group }}</h3>
            <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button v-for="portrait in bundledPortraits.filter(item => item.group === group)" :key="portrait.id" type="button" :aria-label="`Select ${portrait.label}`" class="overflow-hidden rounded-lg border border-violet-300/20 text-left hover:border-violet-300 focus-visible:outline focus-visible:outline-violet-300" @click="emit('select', { source: 'bundled', id: portrait.id })">
                <img :src="portrait.url" alt="" loading="lazy" class="aspect-square w-full object-cover" />
                <span class="block truncate px-1 text-xs">{{ portrait.label }}</span>
              </button>
            </div>
          </section>
          <section aria-label="My uploads">
            <h3 class="mb-2 font-semibold">My uploads</h3>
            <p v-if="uploadUrls.length === 0" class="text-sm text-slate-300">No uploaded portraits yet.</p>
            <div v-else class="grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button v-for="item in uploadUrls" :key="item.upload.id" type="button" :aria-label="`Select uploaded ${item.upload.name}`" class="overflow-hidden rounded-lg border border-violet-300/20 text-left hover:border-violet-300 focus-visible:outline focus-visible:outline-violet-300" @click="emit('select', { source: 'uploaded', id: item.upload.id })">
                <img :src="item.url" alt="" loading="lazy" class="aspect-square w-full object-cover" />
                <span class="block truncate px-1 text-xs">{{ item.upload.name }}</span>
              </button>
            </div>
          </section>
        </div>
        <div v-else>
          <label class="block text-sm font-semibold">Choose an image
            <input type="file" accept="image/jpeg,image/png,image/webp" class="mt-2 block w-full text-sm" @change="chooseFile" />
          </label>
          <p class="text-xs text-slate-300">JPEG, PNG, or WebP; maximum 20 MB and 40 megapixels.</p>
          <p v-if="error" role="alert" class="text-sm text-red-300">{{ error }}</p>
          <div v-if="preview && crop" class="mt-4 flex flex-col items-center gap-3">
            <p id="portrait-crop-help" class="sr-only">Drag to pan and scroll to zoom. Use arrow keys to pan and + or - to zoom.</p>
            <div role="group" tabindex="0" aria-label="Adjust portrait crop" aria-describedby="portrait-crop-help" class="w-40 max-w-full touch-none cursor-grab select-none overflow-hidden rounded bg-slate-500 focus-visible:outline focus-visible:outline-violet-300 active:cursor-grabbing" :style="{ aspectRatio: String(aspect) }" @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag" @wheel="wheelZoom">
              <PortraitImage :src="preview" :crop="crop" label="Crop preview" @error="error = 'Unable to display the image preview.'" />
            </div>
            <button type="button" class="rounded-lg border border-violet-300/40 px-4 py-2 hover:bg-violet-400/10" @click="useUpload">Use portrait</button>
          </div>
        </div>
      </template>
    </dialog>
  </Teleport>
</template>
