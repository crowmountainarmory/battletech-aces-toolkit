<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { insertCommanderFilter, moveCommanderFilter, parseFilterDrag } from '../../application/commanderFilters'
import type { CommanderFilterField } from '../../application/commanderFilters'
import { createDebouncedSave } from '../../application/debouncedSave'
import { createCustomFilter } from '../../application/customMovementFilters'
import type { RuleFilterGroup } from '../../application/ruleFilterGroups'
import { snapshotCommanderMode, snapshotInlineSegments } from '../../application/inlineText'
import { buildDeckPrintPages } from '../../application/deckPrint'
import type { DeckPrintPage } from '../../application/deckPrint'
import { bundledPortraits } from '../../application/portraits'
import type { ActionCardDetailsDto, CommanderCardDto, CommanderModeDto, CommanderPortrait, CustomMovementFilterPart, OrderCardDto, RuleFilterDto, RuleFilterType } from '../../infrastructure/indexeddb/dto/card'
import type { DeckDto } from '../../infrastructure/indexeddb/dto/deck'
import type { UploadedPortrait } from '../../infrastructure/indexeddb/dto/portrait'
import { addWorkspaceCommanderToDeck, changeWorkspaceCommander, getOrCreateDeckCommander, listDeckCommanders, moveDeckCommander, removeDeckCommander, saveDeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import type { DeckCommander } from '../../infrastructure/indexeddb/repositories/commanderRepository'
import { openDeck, updateDeckName } from '../../infrastructure/indexeddb/repositories/deckRepository'
import { addWorkspaceActionCardToDeck, createActionCard, getWorkspaceActionCard, listActionCards, moveDeckActionCard, removeDeckActionCard, saveActionCard, selectWorkspaceActionCard } from '../../infrastructure/indexeddb/repositories/actionCardRepository'
import { listAllRuleFilters, saveCustomFilter } from '../../infrastructure/indexeddb/repositories/ruleFilterRepository'
import { createOrderCard, getWorkspaceOrderCard, listOrderCards, moveDeckOrderCard, removeDeckOrderCard, saveOrderCard, selectWorkspaceOrderCard } from '../../infrastructure/indexeddb/repositories/orderCardRepository'
import { getUploadedPortrait, listUploadedPortraits } from '../../infrastructure/indexeddb/repositories/portraitRepository'
import CommanderCardTemplate from '../organisms/CommanderCardTemplate.vue'
import CommanderDeckTray from '../organisms/CommanderDeckTray.vue'
import ActionCardTemplate from '../organisms/ActionCardTemplate.vue'
import ActionCardDeckTray from '../organisms/ActionCardDeckTray.vue'
import DeckPrint from '../organisms/DeckPrint.vue'
import TabbedFilterPalette from '../organisms/TabbedFilterPalette.vue'
import PortraitDialog from '../organisms/PortraitDialog.vue'
import { overflowingPrintArea } from '../printOverflow'
import DeckWorkspaceMode from '../organisms/DeckWorkspaceMode.vue'
import OrderCardTemplate from '../organisms/OrderCardTemplate.vue'
import OrderCardDeckTray from '../organisms/OrderCardDeckTray.vue'

const route = useRoute()
const deck = ref<DeckDto | null>(null)
const deckName = ref('')
const commander = ref<CommanderCardDto | null>(null)
const mode = ref<CommanderModeDto | null>(null)
const savedCommanders = ref<DeckCommander[]>([])
const actionCard = ref<ActionCardDetailsDto | null>(null)
const savedActionCards = ref<ActionCardDetailsDto[]>([])
const orderCard = ref<OrderCardDto | null>(null)
const savedOrderCards = ref<OrderCardDto[]>([])
const trayPortraits = ref<Record<string, string>>({})
const cardActionPending = ref(false)
const actionCardPending = ref(false)
const orderCardPending = ref(false)
const printPending = ref(false)
const printPages = ref<DeckPrintPage[]>([])
const printPortraits = ref<Record<string, string>>({})
const printUrls: string[] = []
const filters = ref<RuleFilterDto[]>([])
const selectedFilterId = ref<string | null>(null)
const isLoading = ref(true)
const loadError = ref('')
const deckNameSaveError = ref('')
const saveError = ref('')
const actionCardSaveError = ref('')
const orderCardSaveError = ref('')
const actionError = ref('')
let saveRevision = 0
let deckNameRevision = 0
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
const orderCardSaves = createDebouncedSave(
  async (card: OrderCardDto) => {
    const saved = await saveOrderCard(card)
    if (orderCard.value?.id === saved.id) orderCard.value = snapshotOrderCard(saved)
    const index = savedOrderCards.value.findIndex((item) => item.id === saved.id)
    if (index !== -1) savedOrderCards.value.splice(index, 1, snapshotOrderCard(saved))
    else savedOrderCards.value.push(snapshotOrderCard(saved))
    if (!deck.value?.orderCardIds) savedOrderCards.value.sort((left, right) => left.orderNumber - right.orderNumber)
    orderCardSaveError.value = ''
  },
  (error) => {
    orderCardSaveError.value = error instanceof Error ? error.message : 'Unable to save the Order Card.'
  },
)
const actionCardSaves = createDebouncedSave(
  async (details: ActionCardDetailsDto) => {
    await saveActionCard(details)
    actionCardSaveError.value = ''
  },
  (error) => {
    actionCardSaveError.value = error instanceof Error ? error.message : 'Unable to save the Action Card.'
  },
)
const deckNameSaves = createDebouncedSave(
  async ({ id, name, revision }: { id: string; name: string; revision: number }) => {
    await updateDeckName(id, name)
    if (revision === deckNameRevision) deckNameSaveError.value = ''
  },
  (error) => {
    deckNameSaveError.value = error instanceof Error ? error.message : 'Unable to save the deck name.'
  },
)

function saveDeckName(): void {
  if (!deck.value) return
  deckNameSaves.schedule({ id: deck.value.id, name: deckName.value, revision: ++deckNameRevision })
}

const deckId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const selectedFilter = computed(() =>
  filters.value.find((filter) => filter.id === selectedFilterId.value) ?? null,
)
const currentSaved = computed(() => savedCommanders.value.some((card) => card.commander.id === commander.value?.id))
const currentActionSaved = computed(() => !actionCard.value || savedActionCards.value.some((card) => card.actionCard.id === actionCard.value?.actionCard.id))
const canPrint = computed(() => savedCommanders.value.length + savedActionCards.value.length + savedOrderCards.value.length > 0)

async function createCustomFilterRecord(type: RuleFilterType, name: string, parts: CustomMovementFilterPart[], group?: RuleFilterGroup): Promise<void> {
  const filter = createCustomFilter(type, name, parts, undefined, undefined, group)
  await saveCustomFilter(filter)
  filters.value = [...filters.value, filter].sort((left, right) => left.label.localeCompare(right.label))
  selectedFilterId.value = filter.id
}

function snapshotOrderCard(card: OrderCardDto): OrderCardDto {
  const copySegments = (segments: OrderCardDto['flavorTextInlineText']) => segments?.map((segment) => ({
    ...segment,
    ...(segment.type === 'filter' && segment.customParts
      ? { customParts: segment.customParts.map((part) => ({ ...part })) }
      : {}),
  }))
  return {
    ...card,
    flavorTextInlineText: copySegments(card.flavorTextInlineText),
    filters: card.filters.map((filter) => ({
      ...filter,
      targetFilterIds: [...(filter.targetFilterIds ?? [])],
      movementFilterIds: [...filter.movementFilterIds],
      conditionInlineText: copySegments(filter.conditionInlineText),
    })),
  }
}

function updateOrderCard(card: OrderCardDto): void {
  const snapshot = snapshotOrderCard(card)
  orderCard.value = snapshot
  const index = savedOrderCards.value.findIndex((item) => item.id === card.id)
  if (index !== -1) savedOrderCards.value.splice(index, 1, snapshotOrderCard(snapshot))
  if (!deck.value?.orderCardIds) savedOrderCards.value.sort((left, right) => left.orderNumber - right.orderNumber)
  orderCardSaves.schedule(snapshot)
}

async function createDeckOrderCard(): Promise<void> {
  if (!deckId.value || orderCardPending.value) return
  orderCardPending.value = true
  try {
    await orderCardSaves.flush()
    if (orderCardSaveError.value) return
    orderCard.value = await createOrderCard(deckId.value)
    savedOrderCards.value = await listOrderCards(deckId.value)
    if (deck.value?.orderCardIds) deck.value = { ...deck.value, orderCardIds: savedOrderCards.value.map((card) => card.id) }
    selectedFilterId.value = null
    orderCardSaveError.value = ''
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to create the Order Card.'
  } finally {
    orderCardPending.value = false
  }
}

async function switchOrderCard(id: string): Promise<void> {
  if (!orderCard.value || orderCardPending.value || id === orderCard.value.id) return
  orderCardPending.value = true
  try {
    await orderCardSaves.flush()
    if (orderCardSaveError.value) return
    orderCard.value = await selectWorkspaceOrderCard(deckId.value, id)
    selectedFilterId.value = null
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to switch Order Cards.'
  } finally {
    orderCardPending.value = false
  }
}

async function moveOrderCard(id: string, direction: -1 | 1): Promise<void> {
  if (orderCardPending.value) return
  orderCardPending.value = true
  try {
    await orderCardSaves.flush()
    if (orderCardSaveError.value) return
    savedOrderCards.value = await moveDeckOrderCard(deckId.value, id, direction)
    if (deck.value) deck.value = { ...deck.value, orderCardIds: savedOrderCards.value.map((card) => card.id) }
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to reorder the Order Cards.'
  } finally {
    orderCardPending.value = false
  }
}

async function removeOrderCard(id: string): Promise<void> {
  if (orderCardPending.value) return
  const card = savedOrderCards.value.find((item) => item.id === id)
  if (!card) {
    actionError.value = 'That Order Card is no longer in this deck.'
    return
  }
  if (!window.confirm(`Remove ${card.name || 'this unnamed Order Card'} from this deck? This cannot be undone.`)) return
  orderCardPending.value = true
  try {
    await orderCardSaves.flush()
    if (orderCardSaveError.value) return
    await removeDeckOrderCard(deckId.value, id)
    savedOrderCards.value = await listOrderCards(deckId.value)
    if (deck.value?.orderCardIds) deck.value = { ...deck.value, orderCardIds: savedOrderCards.value.map((item) => item.id) }
    if (orderCard.value?.id === id) {
      orderCard.value = await getWorkspaceOrderCard(deckId.value)
      selectedFilterId.value = null
    }
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to remove the Order Card from the deck.'
  } finally {
    orderCardPending.value = false
  }
}

function finishPrinting(): void {
  window.removeEventListener('afterprint', finishPrinting)
  printPages.value = []
  printPortraits.value = {}
  for (const url of printUrls.splice(0)) URL.revokeObjectURL(url)
  printPending.value = false
}

async function printDeck(): Promise<void> {
  if (!deckId.value || !canPrint.value || cardActionPending.value || actionCardPending.value || orderCardPending.value || printPending.value) return
  printPending.value = true
  actionError.value = ''
  try {
    await Promise.all([saves.flush(), actionCardSaves.flush(), orderCardSaves.flush()])
    if (saveError.value || actionCardSaveError.value || orderCardSaveError.value) {
      finishPrinting()
      return
    }
    const [commanders, actions, orders] = await Promise.all([
      listDeckCommanders(deckId.value), listActionCards(deckId.value), listOrderCards(deckId.value),
    ])
    const pages = buildDeckPrintPages(commanders, actions, orders)
    if (!pages.length) throw new Error('There are no saved cards in this deck to print.')
    const portraits: Record<string, string> = {}
    for (const { commander: card } of commanders) {
      const portrait = card.portrait
      if (!portrait) continue
      if (portrait.source === 'bundled') {
        const bundled = bundledPortraits.find((item) => item.id === portrait.id)
        if (!bundled) throw new Error('A saved commander’s bundled portrait is unavailable.')
        portraits[card.id] = bundled.url
      } else {
        const upload = await getUploadedPortrait(portrait.id)
        if (!upload) throw new Error('A saved commander’s uploaded portrait is missing from this browser.')
        const url = URL.createObjectURL(upload.image)
        printUrls.push(url)
        portraits[card.id] = url
      }
    }
    printPortraits.value = portraits
    printPages.value = pages
    await nextTick()
    await document.fonts.ready
    const root = document.querySelector('.deck-print-root')
    if (!root) throw new Error('The printable deck could not be prepared.')
    await Promise.all([
      ...[...root.querySelectorAll('img')].map((image) => image.decode()),
      ...Object.values(portraits).map((src) => {
        const image = new Image()
        image.src = src
        return image.decode()
      }),
    ])
    const overflow = overflowingPrintArea(root)
    if (overflow) throw new Error(`${overflow} contains more content than fits on a printed card. Shorten the text or reduce the filters before printing.`)
    window.addEventListener('afterprint', finishPrinting, { once: true })
    window.print()
  } catch (error) {
    finishPrinting()
    actionError.value = error instanceof Error ? error.message : 'Unable to print this deck.'
  }
}

async function loadDeck(id: string): Promise<void> {
  const revision = ++loadRevision
  isLoading.value = true
  loadError.value = ''
  actionError.value = ''
  selectedFilterId.value = null
  portraitDialog.value = false
  try {
    await Promise.all([saves.flush(), actionCardSaves.flush(), deckNameSaves.flush(), orderCardSaves.flush()])
    const loadedDeck = id ? await openDeck(id) : null
    if (!loadedDeck) throw new Error('Deck not found.')
    const [card, availableFilters, cards, loadedActionCards, workspaceActionCard, loadedOrderCards, workspaceOrderCard] = await Promise.all([
      getOrCreateDeckCommander(id),
      listAllRuleFilters(),
      listDeckCommanders(id),
      listActionCards(id),
      getWorkspaceActionCard(id),
      listOrderCards(id),
      getWorkspaceOrderCard(id),
    ])
    if (revision !== loadRevision) return
    deck.value = loadedDeck
    deckName.value = loadedDeck.name
    commander.value = card.commander
    mode.value = card.mode
    savedCommanders.value = cards
    savedActionCards.value = loadedActionCards
    actionCard.value = workspaceActionCard
    savedOrderCards.value = loadedOrderCards
    orderCard.value = workspaceOrderCard
    filters.value = availableFilters.sort((left, right) => left.label.localeCompare(right.label))
    saveError.value = ''
  } catch (error) {
    if (revision !== loadRevision) return
    deck.value = null
    commander.value = null
    mode.value = null
    savedCommanders.value = []
    actionCard.value = null
    savedActionCards.value = []
    savedOrderCards.value = []
    orderCard.value = null
    loadError.value = error instanceof Error ? error.message : 'Unable to load this deck.'
  } finally {
    if (revision === loadRevision) isLoading.value = false
  }
}

function snapshotActionCard(details: ActionCardDetailsDto): ActionCardDetailsDto {
  return {
    ...details,
    actionCard: { ...details.actionCard },
    combatFilterIds: [...details.combatFilterIds],
    movementCard: { ...details.movementCard },
    combatCard: {
      ...details.combatCard,
      overheat: [...details.combatCard.overheat],
      overheatInlineText: details.combatCard.overheatInlineText?.map((segments) =>
        segments ? snapshotInlineSegments(segments) : null),
    },
    movementFilters: details.movementFilters.map((filter) => ({
      ...filter,
      targetFilterIds: [...filter.targetFilterIds],
      conditionInlineText: filter.conditionInlineText && snapshotInlineSegments(filter.conditionInlineText),
    })),
    movementFilterActions: Object.fromEntries(Object.entries(details.movementFilterActions)
      .map(([id, filters]) => [id, [...filters]])),
  }
}

function updateActionCard(details: ActionCardDetailsDto): void {
  actionCard.value = details
  const index = savedActionCards.value.findIndex((card) => card.actionCard.id === details.actionCard.id)
  if (index !== -1) savedActionCards.value.splice(index, 1, snapshotActionCard(details))
  actionCardSaves.schedule(snapshotActionCard(details))
}

async function createDeckActionCard(): Promise<void> {
  if (!deckId.value || actionCardPending.value || !currentActionSaved.value) return
  actionCardPending.value = true
  try {
    await actionCardSaves.flush()
    if (actionCardSaveError.value) return
    const created = await createActionCard(deckId.value, 'New Role')
    actionCard.value = created
    selectedFilterId.value = null
    actionCardSaveError.value = ''
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to create the Action Card.'
  } finally {
    actionCardPending.value = false
  }
}

async function saveActionCardToDeck(): Promise<void> {
  if (!actionCard.value || currentActionSaved.value || actionCardPending.value) return
  actionCardPending.value = true
  try {
    await actionCardSaves.flush()
    if (actionCardSaveError.value) return
    await addWorkspaceActionCardToDeck(deckId.value, actionCard.value.actionCard.id)
    savedActionCards.value = await listActionCards(deckId.value)
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to save the Action Card to the deck.'
  } finally {
    actionCardPending.value = false
  }
}

async function switchActionCard(id: string): Promise<void> {
  if (actionCardPending.value || !currentActionSaved.value || id === actionCard.value?.actionCard.id) return
  actionCardPending.value = true
  try {
    await actionCardSaves.flush()
    if (actionCardSaveError.value) return
    actionCard.value = await selectWorkspaceActionCard(deckId.value, id)
    selectedFilterId.value = null
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to switch Action Cards.'
  } finally {
    actionCardPending.value = false
  }
}

async function moveActionCard(id: string, direction: -1 | 1): Promise<void> {
  if (actionCardPending.value) return
  actionCardPending.value = true
  try {
    await actionCardSaves.flush()
    if (actionCardSaveError.value) return
    await moveDeckActionCard(deckId.value, id, direction)
    savedActionCards.value = await listActionCards(deckId.value)
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to reorder the Action Cards.'
  } finally {
    actionCardPending.value = false
  }
}

async function removeActionCard(id: string): Promise<void> {
  if (actionCardPending.value) return
  const card = savedActionCards.value.find((item) => item.actionCard.id === id)
  if (!card) {
    actionError.value = 'That Action Card is no longer in this deck.'
    return
  }
  const label = `${card.actionCard.role || 'this unnamed role'} Movement ${String(card.movementCard.defaultOrderNumber).padStart(3, '0')}`
  if (!window.confirm(`Remove ${label} from this deck? This cannot be undone.`)) return
  actionCardPending.value = true
  try {
    await actionCardSaves.flush()
    if (actionCardSaveError.value) return
    await removeDeckActionCard(deckId.value, id)
    savedActionCards.value = await listActionCards(deckId.value)
    if (actionCard.value?.actionCard.id === id) {
      actionCard.value = await getWorkspaceActionCard(deckId.value)
      selectedFilterId.value = null
    }
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to remove the Action Card from the deck.'
  } finally {
    actionCardPending.value = false
  }
}

function saveChanges(): void {
  if (!commander.value || !mode.value) return
  const snapshot = {
    commander: {
      ...commander.value,
      portrait: commander.value.portrait && {
        ...commander.value.portrait,
        crop: commander.value.portrait.crop && { ...commander.value.portrait.crop },
      },
    },
    mode: snapshotCommanderMode(mode.value),
  }
  const revision = ++saveRevision
  const index = savedCommanders.value.findIndex((card) => card.commander.id === snapshot.commander.id)
  if (index !== -1) savedCommanders.value.splice(index, 1, snapshot)
  saves.schedule({ snapshot, revision, portraits: [...pendingPortraits.values()] })
}

async function saveToDeck(): Promise<void> {
  if (!commander.value || currentSaved.value || cardActionPending.value) return
  cardActionPending.value = true
  try {
    await saves.flush()
    if (saveError.value) return
    await addWorkspaceCommanderToDeck(deckId.value, commander.value.id)
    savedCommanders.value = await listDeckCommanders(deckId.value)
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to save the commander to the deck.'
  } finally {
    cardActionPending.value = false
  }
}

async function switchCommander(id?: string): Promise<void> {
  if (cardActionPending.value || !currentSaved.value || id === commander.value?.id) return
  cardActionPending.value = true
  loadRevision++
  portraitDialog.value = false
  try {
    await saves.flush()
    if (saveError.value) return
    const card = await changeWorkspaceCommander(deckId.value, id)
    commander.value = card.commander
    mode.value = card.mode
    selectedFilterId.value = null
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to switch commander cards.'
  } finally {
    cardActionPending.value = false
  }
}

async function moveCommander(id: string, direction: -1 | 1): Promise<void> {
  if (cardActionPending.value) return
  cardActionPending.value = true
  try {
    await saves.flush()
    if (saveError.value) return
    savedCommanders.value = await moveDeckCommander(deckId.value, id, direction)
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to reorder the commander cards.'
  } finally {
    cardActionPending.value = false
  }
}

async function removeCommander(id: string): Promise<void> {
  if (cardActionPending.value || !commander.value) return
  const card = savedCommanders.value.find((item) => item.commander.id === id)
  if (!card) {
    actionError.value = 'That commander is no longer in this deck.'
    return
  }
  if (!window.confirm(`Remove ${card.commander.name || 'this unnamed commander'} from this deck? This cannot be undone.`)) return
  cardActionPending.value = true
  loadRevision++
  portraitDialog.value = false
  try {
    await saves.flush()
    if (saveError.value) return
    const result = await removeDeckCommander(deckId.value, id, commander.value.id)
    savedCommanders.value = result.cards
    if (result.workspace) {
      commander.value = result.workspace.commander
      mode.value = result.workspace.mode
      selectedFilterId.value = null
    }
    actionError.value = ''
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : 'Unable to remove the commander from the deck.'
  } finally {
    cardActionPending.value = false
  }
}

watch(
  () => savedCommanders.value.map(({ commander: card }) => `${card.id}:${card.portrait?.source ?? ''}:${card.portrait?.id ?? ''}`).join('|'),
  async (_, __, onCleanup) => {
    let active = true
    const urls: string[] = []
    onCleanup(() => {
      active = false
      for (const url of urls) URL.revokeObjectURL(url)
    })
    trayPortraits.value = {}
    try {
      const entries = await Promise.all(savedCommanders.value.map(async ({ commander: card }) => {
        const portrait = card.portrait
        if (!portrait) return null
        if (portrait.source === 'bundled') {
          const item = bundledPortraits.find((candidate) => candidate.id === portrait.id)
          if (!item) throw new Error('A saved commander’s bundled portrait is unavailable.')
          return [card.id, item.url] as const
        }
        const upload = pendingPortraits.get(portrait.id) ?? await getUploadedPortrait(portrait.id)
        if (!upload) throw new Error('A saved commander’s uploaded portrait is missing from this browser.')
        if (!active) return null
        const url = URL.createObjectURL(upload.image)
        urls.push(url)
        return [card.id, url] as const
      }))
      if (active) trayPortraits.value = Object.fromEntries(entries.filter((entry) => entry !== null))
    } catch (error) {
      if (active) actionError.value = error instanceof Error ? error.message : 'Unable to load deck portraits.'
    }
  },
  { immediate: true },
)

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
    actionError.value = 'Only combat filters can be added here.'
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
  if (cardActionPending.value || actionCardPending.value || orderCardPending.value || printPending.value) return false
  await Promise.all([saves.flush(), actionCardSaves.flush(), deckNameSaves.flush(), orderCardSaves.flush()])
  return !saveError.value && !actionCardSaveError.value && !orderCardSaveError.value && !deckNameSaveError.value
}

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (cardActionPending.value || actionCardPending.value || orderCardPending.value || saves.hasPending() || actionCardSaves.hasPending() || deckNameSaves.hasPending() || orderCardSaves.hasPending() || saveError.value || actionCardSaveError.value || deckNameSaveError.value || orderCardSaveError.value) event.preventDefault()
}

onBeforeRouteLeave(allowNavigation)
onBeforeRouteUpdate(allowNavigation)
onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload)
  finishPrinting()
})
</script>

<template>
  <main class="min-h-screen px-4 py-8 md:px-8" :inert="printPending || undefined">
    <section class="mx-auto w-full max-w-7xl">
      <header class="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="m-0 text-xs font-bold uppercase tracking-wider text-violet-300">Deck workspace</p>
          <h1 class="my-1 text-3xl font-black text-violet-50">
            <input v-if="deck && !isLoading" v-model="deckName" aria-label="Deck name" class="w-full rounded border border-transparent bg-transparent font-inherit hover:border-violet-300/30 focus:border-violet-300/60 focus:outline-none" type="text" autocomplete="off" @input="saveDeckName" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
            <template v-else>Deck</template>
          </h1>
        </div>
        <RouterLink class="rounded-xl border border-violet-300/40 px-4 py-2 text-sm text-violet-50 no-underline hover:bg-violet-500/10" to="/">Back to Landing</RouterLink>
      </header>

      <p v-if="isLoading" class="text-slate-300">Loading deck...</p>
      <p v-else-if="loadError" role="alert" class="text-red-300">{{ loadError }}</p>
      <template v-else-if="commander && mode">
        <div v-if="deckNameSaveError || saveError || actionCardSaveError || orderCardSaveError || actionError" class="fixed right-4 bottom-4 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto">
          <div v-if="deckNameSaveError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">
            Could not save the deck name: {{ deckNameSaveError }}
            <button type="button" class="ml-2 underline" @click="saveDeckName">Retry saving</button>
          </div>
          <div v-if="saveError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">
            Could not save changes: {{ saveError }}
            <button type="button" class="ml-2 underline" @click="saveChanges">Retry saving</button>
          </div>
          <div v-if="actionCardSaveError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">
            Could not save the Action Card: {{ actionCardSaveError }}
            <button type="button" class="ml-2 underline" @click="actionCard && updateActionCard(actionCard)">Retry saving</button>
          </div>
          <div v-if="orderCardSaveError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">
            Could not save the Order Card: {{ orderCardSaveError }}
            <button type="button" class="ml-2 underline" @click="orderCard && updateOrderCard(orderCard)">Retry saving</button>
          </div>
          <p v-if="actionError" role="alert" class="rounded-lg border border-red-400/40 bg-red-950 p-3 text-sm text-red-200 shadow-lg">{{ actionError }}</p>
        </div>

        <CommanderDeckTray :cards="savedCommanders" :filters="filters" :current-id="commander.id" :current-saved="currentSaved" :busy="cardActionPending || actionCardPending || orderCardPending || printPending" :can-print="canPrint" :portraits="trayPortraits" @select="switchCommander" @move="moveCommander" @remove="removeCommander" @print-deck="printDeck" @portrait-error="actionError = 'Unable to display a deck portrait.'" />
        <ActionCardDeckTray :cards="savedActionCards" :filters="filters" :current-id="actionCard?.actionCard.id ?? ''" :current-saved="currentActionSaved" :busy="cardActionPending || actionCardPending || orderCardPending || printPending" :can-print="canPrint" @select="switchActionCard" @move="moveActionCard" @remove="removeActionCard" @print-deck="printDeck" />
        <OrderCardDeckTray :cards="savedOrderCards" :current-id="orderCard?.id ?? ''" :busy="cardActionPending || actionCardPending || orderCardPending || printPending" :can-print="canPrint" @select="switchOrderCard" @move="moveOrderCard" @remove="removeOrderCard" @print-deck="printDeck" />
        <p v-if="cardActionPending" class="text-sm text-slate-300">Updating workspace...</p>
        <DeckWorkspaceMode v-else>
          <template #commander>
            <section aria-label="Commander Card Workspace">
              <div class="flex gap-4 mb-2">
                <button type="button" class="rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50" :disabled="currentSaved || cardActionPending" @click="saveToDeck">{{ currentSaved ? 'Saved to deck' : 'Save commander to deck' }}</button>
                <button type="button" class="rounded-lg bg-violet-600 px-4 py-2 text-sm text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50" :disabled="!currentSaved || cardActionPending" @click="switchCommander()">Create New commander</button>
              </div>
              <div class="grid items-start gap-4 lg:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <TabbedFilterPalette
                  label="Commander filter type"
                  :filters="filters"
                  :selected-id="selectedFilterId"
                  :allowed-types="['movement', 'combat']"
                  default-type="combat"
                  allow-custom
                  :save-custom="createCustomFilterRecord"
                  @select="selectedFilterId = selectedFilterId === $event ? null : $event"
                  @drop="dropFilterOnPalette"
                />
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
            </section>
          </template>
          <template #action>
            <section class="" aria-label="Action Card Workspace">
              <div class="flex gap-4 mb-2">
                <button type="button" class="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50" :disabled="currentActionSaved || actionCardPending" @click="saveActionCardToDeck">{{ currentActionSaved ? 'Saved to deck' : 'Save action card to deck' }}</button>
                <button type="button" class="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50" :disabled="actionCardPending || !deck || !currentActionSaved" @click="createDeckActionCard">Create new action card</button>
              </div>
              <p v-if="actionCardPending" class="text-sm text-slate-300">Updating Action Card...</p>
              <ActionCardTemplate
                v-else-if="actionCard"
                :details="actionCard"
                :filters="filters"
                :selected-filter="selectedFilter"
                :save-custom="createCustomFilterRecord"
                @update="updateActionCard"
                @error="actionError = $event"
                @select-filter="selectedFilterId = $event"
              />
              <p v-else class="text-sm text-slate-300">Create an Action Card to begin authoring its two sides.</p>
            </section>
          </template>
          <template #order>
            <section aria-label="Order Card Workspace">
              <div class="mb-2 flex gap-3">
                <button
                  type="button"
                  class="rounded-lg bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="orderCardPending || !deck"
                  @click="createDeckOrderCard"
                >Create new Order Card</button>
                <span v-if="orderCard" class="self-center text-sm text-sky-100">Order Cards save automatically to this deck.</span>
              </div>
              <p v-if="orderCardPending" class="text-sm text-slate-300">Updating Order Card...</p>
              <OrderCardTemplate
                v-else-if="orderCard"
                :card="orderCard"
                :filters="filters"
                :selected-filter="selectedFilter"
                :save-custom="createCustomFilterRecord"
                @update="updateOrderCard"
                @error="actionError = $event"
                @select-filter="selectedFilterId = $event"
              />
              <p v-else class="text-sm text-slate-300">Create an Order Card to begin authoring orders.</p>
            </section>
          </template>
        </DeckWorkspaceMode>
        <div class="mb-4 flex flex-wrap items-center gap-3">
          
          <span v-if="!currentSaved" class="text-sm text-slate-300">Workspace draft saves locally. Add it to the deck before switching cards.</span>
        </div>
        
        
        
        <PortraitDialog v-if="portraitDialog" :aspect="portraitAspect" :uploads="portraitUploads" @close="portraitDialog = false" @select="selectPortrait" />
      </template>
    </section>
  </main>
  <Teleport to="body">
    <DeckPrint v-if="printPages.length" :pages="printPages" :filters="filters" :portraits="printPortraits" />
  </Teleport>
</template>
