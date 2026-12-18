<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { insertCommanderFilter, moveCommanderFilter, parseFilterDrag } from '../../application/commanderFilters'
import type { CommanderFilterField } from '../../application/commanderFilters'
import { createDebouncedSave } from '../../application/debouncedSave'
import { bundledPortraits } from '../../application/portraits'
import type { CommanderCardDto, CommanderModeDto, CommanderPortrait, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import type { DeckDto } from '../../infrastructure/indexeddb/dto/deck'
import type { UploadedPortrait } from '../../infrastructure/indexeddb/dto/portrait'
import { getOrCreateDeckCommander, saveDeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import type { DeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import { openDeck } from '../../infrastructure/indexeddb/repositories/deckRepository'
import { listAllRuleFilters } from '../../infrastructure/indexeddb/repositories/ruleFilterRepository'
import { getUploadedPortrait, listUploadedPortraits } from '../../infrastructure/indexeddb/repositories/portraitRepository'
import CommanderCardTemplate from '../organisms/CommanderCardTemplate.vue'
import FilterPalette from '../organisms/FilterPalette.vue'
import PortraitDialog from '../organisms/PortraitDialog.vue'

const route = useRoute()
const deck = ref<DeckDto | null>(null)
const commander = ref<CommanderCardDto | null>(null)
const mode = ref<CommanderModeDto | null>(null)
const filters = ref<RuleFilterDto[]>([])
const selectedFilterId = ref<string | null>(null)
const isLoading = ref(true)
const loadError = ref('')
const saveError = ref('')
const actionError = ref('')
let saveRevision = 0
let loadRevision = 0
const pendingPortraits = new Map<string, UploadedPortrait>()
const portraitSrc = ref('')
const portraitDialog = ref(false)
const portraitDialogLoading = ref(false)
const portraitAspect = ref(1)
const portraitUploads = ref<UploadedPortrait[]>([])

const saves = createDebouncedSave(
  async ({ snapshot, revision, portraits }: { snapshot: DeckCommander; revision: number; portraits: UploadedPortrait[] }) => {
    console.log('Saving changes...')
    await saveDeckCommander(snapshot, portraits)
    for (const portrait of portraits) pendingPortraits.delete(portrait.id)
    if (revision === saveRevision) saveError.value = ''
  },
  (error) => {
    saveError.value = error instanceof Error ? error.message : 'Unable to save the commander card.'
  },
)

const deckId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const selectedFilter = computed(() =>
  filters.value.find((filter) => filter.id === selectedFilterId.value) ?? null,
)

async function loadDeck(id: string): Promise<void> {
  const revision = ++loadRevision
  isLoading.value = true
  loadError.value = ''
  actionError.value = ''
  selectedFilterId.value = null
  portraitDialog.value = false
  try {
    await saves.flush()
    const loadedDeck = id ? await openDeck(id) : null
    if (!loadedDeck) throw new Error('Deck not found.')
    const [card, availableFilters] = await Promise.all([
      getOrCreateDeckCommander(id),
      listAllRuleFilters(),
    ])
    if (revision !== loadRevision) return
    deck.value = loadedDeck
    commander.value = card.commander
    mode.value = card.mode
    filters.value = availableFilters.sort((left, right) => left.label.localeCompare(right.label))
    saveError.value = ''
  } catch (error) {
    if (revision !== loadRevision) return
    deck.value = null
    commander.value = null
    mode.value = null
    loadError.value = error instanceof Error ? error.message : 'Unable to load this deck.'
  } finally {
    if (revision === loadRevision) isLoading.value = false
  }
}

function saveChanges(): void {
  if (!commander.value || !mode.value) return
  const currentMode = mode.value
  const snapshot = {
    commander: {
      ...commander.value,
      portrait: commander.value.portrait && {
        ...commander.value.portrait,
        crop: commander.value.portrait.crop && { ...commander.value.portrait.crop },
      },
    },
    mode: {
      ...currentMode,
      orders: [...currentMode.orders],
      redTargetFilters: [...currentMode.redTargetFilters],
      yellowTargetFilters: [...currentMode.yellowTargetFilters],
      blueTargetFilters: [...currentMode.blueTargetFilters],
      supportOrders: [...currentMode.supportOrders],
      emplacementTargetFilters: [...currentMode.emplacementTargetFilters],
      artilleryTargetFilters: [...currentMode.artilleryTargetFilters],
      bspCardTargetFilters: [...currentMode.bspCardTargetFilters],
      strategyDecisions: [...currentMode.strategyDecisions],
      inlineText: currentMode.inlineText && {
        orders: currentMode.inlineText.orders?.map((segment) => ({ ...segment })),
        supportOrders: currentMode.inlineText.supportOrders?.map((segment) => ({ ...segment })),
        strategyDecisions: currentMode.inlineText.strategyDecisions?.map(
          (segments) => segments?.map((segment) => ({ ...segment })) ?? null,
        ),
      },
    },
  }
  const revision = ++saveRevision
  saves.schedule({ snapshot, revision, portraits: [...pendingPortraits.values()] })
}

function updateCommander(patch: Partial<CommanderCardDto>): void {
  if (!commander.value) return
  commander.value = { ...commander.value, ...patch }
  saveChanges()
}

watch(
  [() => commander.value?.portrait?.source, () => commander.value?.portrait?.id],
  async ([source, id], _, onCleanup) => {
    let active = true
    let objectUrl = ''
    onCleanup(() => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    })
    portraitSrc.value = ''
    if (!source || !id) return
    try {
      if (source === 'bundled') {
        const portrait = bundledPortraits.find((item) => item.id === id)
        if (!portrait) throw new Error('The selected bundled portrait is unavailable.')
        portraitSrc.value = portrait.url
      } else {
        const portrait = pendingPortraits.get(id) ?? await getUploadedPortrait(id)
        if (!active) return
        if (!portrait) throw new Error('The selected uploaded portrait is missing from this browser.')
        objectUrl = URL.createObjectURL(portrait.image)
        portraitSrc.value = objectUrl
      }
    } catch (error) {
      if (active) actionError.value = error instanceof Error ? error.message : 'Unable to load the portrait.'
    }
  },
  { immediate: true },
)

async function openPortraitDialog(aspect: number): Promise<void> {
  if (portraitDialogLoading.value) return
  const revision = loadRevision
  portraitDialogLoading.value = true
  try {
    const uploads = await listUploadedPortraits()
    if (revision !== loadRevision) return
    portraitUploads.value = [...new Map([...uploads, ...pendingPortraits.values()].map((item) => [item.id, item])).values()]
    portraitAspect.value = aspect
    actionError.value = ''
    portraitDialog.value = true
  } catch (error) {
    if (revision === loadRevision) actionError.value = error instanceof Error ? error.message : 'Unable to load portraits.'
  } finally {
    portraitDialogLoading.value = false
  }
}

function selectPortrait(portrait: CommanderPortrait, upload?: UploadedPortrait): void {
  if (upload) pendingPortraits.set(upload.id, upload)
  updateCommander({ portrait })
  portraitDialog.value = false
  actionError.value = ''
}

function updateMode(patch: Partial<CommanderModeDto>): void {
  if (!mode.value) return
  mode.value = { ...mode.value, ...patch }
  saveChanges()
}

function addFilter(field: CommanderFilterField, filter: RuleFilterDto, index?: number): void {
  if (!mode.value) return
  if (filter.type !== 'combat') {
    actionError.value = 'Only combat filters can be added to commander cards.'
    return
  }
  try {
    mode.value = insertCommanderFilter(mode.value, field, index ?? mode.value[field].length, filter.id)
    actionError.value = ''
    saveChanges()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to add the filter.'
  }
}

function dropFilter(field: CommanderFilterField, index: number, data: string): void {
  if (!mode.value) return
  const drag = parseFilterDrag(data)
  if (!drag) {
    actionError.value = 'The dragged filter could not be recognized.'
    return
  }
  if (drag.kind === 'library') {
    const filter = filters.value.find((item) => item.id === drag.filterId)
    if (!filter) {
      actionError.value = 'The dragged filter is no longer available.'
      return
    }
    addFilter(field, filter, index)
    return
  }
  if (mode.value[drag.field][drag.index] !== drag.value) {
    actionError.value = 'The dragged filter changed. Try again.'
    return
  }
  moveFilter(drag.field, drag.index, field, index)
}

function dropFilterOnPalette(data: string): void {
  if (!mode.value) return
  const drag = parseFilterDrag(data)
  if (!drag) {
    actionError.value = 'The dragged filter could not be recognized.'
    return
  }
  if (drag.kind === 'library') return
  if (mode.value[drag.field][drag.index] !== drag.value) {
    actionError.value = 'The dragged filter changed. Try again.'
    return
  }
  removeFilter(drag.field, drag.index)
}

function moveFilter(source: CommanderFilterField, sourceIndex: number, target: CommanderFilterField, targetIndex: number): void {
  if (!mode.value) return
  try {
    mode.value = moveCommanderFilter(mode.value, source, sourceIndex, target, targetIndex)
    actionError.value = ''
    saveChanges()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to move the filter.'
  }
}

function removeFilter(field: CommanderFilterField, index: number): void {
  if (!mode.value) return
  if (!Number.isInteger(index) || index < 0 || index >= mode.value[field].length) {
    actionError.value = 'The filter position changed. Try again.'
    return
  }
  updateMode({ [field]: mode.value[field].filter((_, itemIndex) => itemIndex !== index) })
  actionError.value = ''
}

watch(deckId, (id) => { void loadDeck(id) }, { immediate: true })

async function allowNavigation(): Promise<boolean> {
  await saves.flush()
  return !saveError.value
}

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (saves.hasPending() || saveError.value) event.preventDefault()
}

onBeforeRouteLeave(allowNavigation)
onBeforeRouteUpdate(allowNavigation)
onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
</script>

<template>
  <main class="min-h-screen px-4 py-8 md:px-8">
    <section class="mx-auto w-full max-w-7xl">
      <header class="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="m-0 text-xs font-bold uppercase tracking-wider text-violet-300">Deck workspace</p>
          <h1 class="my-1 text-3xl font-black text-violet-50">{{ deck?.name ?? 'Deck' }}</h1>
          <p v-if="deck" class="m-0 text-sm text-slate-300">Commander card · changes save locally</p>
        </div>
        <RouterLink class="rounded-xl border border-violet-300/40 px-4 py-2 text-sm text-violet-50 no-underline hover:bg-violet-500/10" to="/">Back to Landing</RouterLink>
      </header>

      <p v-if="isLoading" class="text-slate-300">Loading deck...</p>
      <p v-else-if="loadError" role="alert" class="text-red-300">{{ loadError }}</p>
      <template v-else-if="commander && mode">
        <div v-if="saveError || actionError" class="fixed right-4 bottom-4 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto">
          <div v-if="saveError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">
            Could not save changes: {{ saveError }}
            <button type="button" class="ml-2 underline" @click="saveChanges">Retry saving</button>
          </div>
          <p v-if="actionError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">{{ actionError }}</p>
        </div>

        <div class="grid items-start gap-4 lg:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <FilterPalette :filters="filters" :selected-id="selectedFilterId" @select="selectedFilterId = selectedFilterId === $event ? null : $event" @drop="dropFilterOnPalette" />
          <CommanderCardTemplate
            :commander="commander"
            :mode="mode"
            :filters="filters"
            :selected-filter="selectedFilter"
            :photo-src="portraitSrc || undefined"
            @update-commander="updateCommander"
            @update-mode="updateMode"
            @drop="dropFilter"
            @remove="removeFilter"
            @move="(field, source, target) => moveFilter(field, source, field, target)"
            @add-selected="selectedFilter && addFilter($event, selectedFilter)"
            @error="actionError = $event"
            @choose-portrait="openPortraitDialog"
          />
        </div>
        <PortraitDialog v-if="portraitDialog" :aspect="portraitAspect" :uploads="portraitUploads" @close="portraitDialog = false" @select="selectPortrait" />
      </template>
    </section>
  </main>
</template>
