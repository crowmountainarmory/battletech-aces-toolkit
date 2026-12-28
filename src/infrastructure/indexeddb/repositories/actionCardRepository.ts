import { createActionCardDraft, normalizeActionCardRole, validateActionCardDetails } from '../../../application/actionCards'
import type {
  ActionCardDetailsDto,
  ActionCardDto,
  CombatCardDto,
  CombatCardRuleFilterLinkDto,
  MovementCardDto,
  MovementFilterActionDto,
  MovementFilterDto,
  RuleFilterDto,
} from '../dto/card'
import type { DeckCardLinkDto, DeckDto } from '../dto/deck'
import { objectStoreNames, openToolkitDatabase } from '../database'

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function transactionToPromise(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
  })
}

function normalizeMovementFilter(filter: MovementFilterDto): MovementFilterDto {
  // Retain legacy movementType data; it cannot be converted into a target filter.
  const normalized = { ...filter } as MovementFilterDto & { label?: unknown; targetFilterId?: string | null }
  delete normalized.label
  if (!Object.hasOwn(normalized, 'targetFilterIds')) {
    if (normalized.targetFilterId != null && (typeof normalized.targetFilterId !== 'string' || !normalized.targetFilterId.trim())) {
      throw new Error('A saved movement target filter has an invalid ID.')
    }
    normalized.targetFilterIds = normalized.targetFilterId ? [normalized.targetFilterId] : []
  }
  if (!Array.isArray(normalized.targetFilterIds)) throw new Error('Saved movement target filters are invalid.')
  delete normalized.targetFilterId
  return normalized
}

async function withTransaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(stores, mode)
    const finished = transactionToPromise(transaction).then(() => null, (error: unknown) => error)
    try {
      const result = await operation(transaction)
      const error = await finished
      if (error) throw error
      return result
    } catch (error) {
      try {
        transaction.abort()
      } catch (abortError) {
        if (!(abortError instanceof DOMException) || abortError.name !== 'InvalidStateError') throw abortError
      }
      await finished
      throw error
    }
  } finally {
    database.close()
  }
}

async function readActionCard(
  transaction: IDBTransaction,
  actionCard: ActionCardDto,
): Promise<ActionCardDetailsDto> {
  const movementCard = await requestToPromise(
    transaction.objectStore(objectStoreNames.movementCards).get(actionCard.movementCardId) as IDBRequest<MovementCardDto | undefined>,
  )
  const combatCard = await requestToPromise(
    transaction.objectStore(objectStoreNames.combatCards).get(actionCard.combatCardId) as IDBRequest<CombatCardDto | undefined>,
  )
  if (!movementCard || !combatCard) {
    throw new Error('An Action Card side could not be found in local storage.')
  }
  const movementFilters = await requestToPromise(
    transaction.objectStore(objectStoreNames.movementFilters)
      .index('movementCardId')
      .getAll(movementCard.id) as IDBRequest<MovementFilterDto[]>,
  ).then((filters) => filters.map(normalizeMovementFilter))
  movementFilters.sort((left, right) => left.sortOrder - right.sortOrder)
  const movementFilterActions: Record<string, string[]> = {}
  for (const movementFilter of movementFilters) {
    for (const targetFilterId of movementFilter.targetFilterIds) {
      const target = await requestToPromise(
        transaction.objectStore(objectStoreNames.ruleFilters)
          .get(targetFilterId) as IDBRequest<RuleFilterDto | undefined>,
      )
      if (!target || (target.type !== 'movement' && target.type !== 'combat')) {
        throw new Error('A saved movement target filter is unavailable or has the wrong type.')
      }
    }
    const actions = await requestToPromise(
      transaction.objectStore(objectStoreNames.movementFilterActions)
        .index('movementFilterId')
        .getAll(movementFilter.id) as IDBRequest<MovementFilterActionDto[]>,
    )
    actions.sort((left, right) => left.sortOrder - right.sortOrder)
    for (const action of actions) {
      const ruleFilter = await requestToPromise(
        transaction.objectStore(objectStoreNames.ruleFilters)
          .get(action.ruleFilterId) as IDBRequest<RuleFilterDto | undefined>,
      )
      if (!ruleFilter || ruleFilter.type !== 'movement') {
        throw new Error('A saved movement filter is unavailable or has the wrong type.')
      }
    }
    movementFilterActions[movementFilter.id] = actions.map((action) => action.ruleFilterId)
  }
  const combatFilterLinks = await requestToPromise(
    transaction.objectStore(objectStoreNames.combatCardRuleFilterLinks)
      .index('combatCardId')
      .getAll(combatCard.id) as IDBRequest<CombatCardRuleFilterLinkDto[]>,
  )
  combatFilterLinks.sort((left, right) => left.sortOrder - right.sortOrder)
  for (const link of combatFilterLinks) {
    const ruleFilter = await requestToPromise(
      transaction.objectStore(objectStoreNames.ruleFilters)
        .get(link.ruleFilterId) as IDBRequest<RuleFilterDto | undefined>,
    )
    if (!ruleFilter || ruleFilter.type !== 'combat') {
      throw new Error('A saved combat filter is unavailable or has the wrong type.')
    }
  }
  return validateActionCardDetails({
    actionCard,
    movementCard,
    combatCard,
    combatFilterIds: combatFilterLinks.map((link) => link.ruleFilterId),
    movementFilters,
    movementFilterActions,
  })
}

export async function listActionCards(deckId: string): Promise<ActionCardDetailsDto[]> {
  return withTransaction(
    [
      objectStoreNames.deckCardLinks,
      objectStoreNames.actionCards,
      objectStoreNames.movementCards,
      objectStoreNames.combatCards,
      objectStoreNames.movementFilters,
      objectStoreNames.movementFilterActions,
      objectStoreNames.combatCardRuleFilterLinks,
      objectStoreNames.ruleFilters,
    ],
    'readonly',
    async (transaction) => {
      const links = await requestToPromise(
        transaction.objectStore(objectStoreNames.deckCardLinks)
          .index('deckId')
          .getAll(deckId) as IDBRequest<DeckCardLinkDto[]>,
      )
      links.sort((left, right) => left.sortOrder - right.sortOrder)
      const details: ActionCardDetailsDto[] = []
      for (const link of links) {
        const actionCard = await requestToPromise(
          transaction.objectStore(objectStoreNames.actionCards)
            .get(link.cardId) as IDBRequest<ActionCardDto | undefined>,
        )
        if (!actionCard) throw new Error('A deck Action Card link points to a missing card.')
        details.push(await readActionCard(transaction, actionCard))
      }
      return details
    },
  )
}

export async function getWorkspaceActionCard(deckId: string): Promise<ActionCardDetailsDto | null> {
  return withTransaction(
    [objectStoreNames.decks, objectStoreNames.deckCardLinks, objectStoreNames.actionCards,
      objectStoreNames.movementCards, objectStoreNames.combatCards, objectStoreNames.movementFilters,
      objectStoreNames.movementFilterActions, objectStoreNames.combatCardRuleFilterLinks, objectStoreNames.ruleFilters],
    'readonly',
    async (transaction) => {
      const deck = await requestToPromise(transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>)
      if (!deck) throw new Error('The deck no longer exists.')
      const links = await requestToPromise(transaction.objectStore(objectStoreNames.deckCardLinks).index('deckId').getAll(deckId) as IDBRequest<DeckCardLinkDto[]>)
      links.sort((left, right) => left.sortOrder - right.sortOrder)
      const cardId = deck.workspaceActionCardId ?? links[0]?.cardId
      if (!cardId) return null
      const card = await requestToPromise(transaction.objectStore(objectStoreNames.actionCards).get(cardId) as IDBRequest<ActionCardDto | undefined>)
      if (!card) throw new Error('The workspace Action Card could not be found in local storage.')
      return readActionCard(transaction, card)
    },
  )
}

export async function addWorkspaceActionCardToDeck(deckId: string, cardId: string): Promise<void> {
  await withTransaction([objectStoreNames.decks, objectStoreNames.deckCardLinks, objectStoreNames.actionCards], 'readwrite', async (transaction) => {
    const deck = await requestToPromise(transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    if (deck.workspaceActionCardId !== cardId) throw new Error('The workspace Action Card changed. Reload the deck and try again.')
    const card = await requestToPromise(transaction.objectStore(objectStoreNames.actionCards).get(cardId) as IDBRequest<ActionCardDto | undefined>)
    if (!card) throw new Error('The workspace Action Card no longer exists.')
    const links = await requestToPromise(transaction.objectStore(objectStoreNames.deckCardLinks).index('deckId').getAll(deckId) as IDBRequest<DeckCardLinkDto[]>)
    if (links.some((link) => link.cardId === cardId)) return
    const now = new Date().toISOString()
    await Promise.all([
      requestToPromise(transaction.objectStore(objectStoreNames.deckCardLinks).add({
        id: crypto.randomUUID(), deckId, cardId,
        sortOrder: links.reduce((highest, current) => Math.max(highest, current.sortOrder), -1) + 1,
        createdAt: now, updatedAt: now,
      } satisfies DeckCardLinkDto)),
      requestToPromise(transaction.objectStore(objectStoreNames.decks).put({ ...deck, updatedAt: now, lastUsedAt: now })),
    ])
  })
}

export async function moveDeckActionCard(deckId: string, cardId: string, direction: -1 | 1): Promise<void> {
  await withTransaction([objectStoreNames.decks, objectStoreNames.deckCardLinks, objectStoreNames.actionCards], 'readwrite', async (transaction) => {
    const deck = await requestToPromise(transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    const linksStore = transaction.objectStore(objectStoreNames.deckCardLinks)
    const links = await requestToPromise(linksStore.index('deckId').getAll(deckId) as IDBRequest<DeckCardLinkDto[]>)
    links.sort((left, right) => left.sortOrder - right.sortOrder)
    const cards = transaction.objectStore(objectStoreNames.actionCards)
    const selected = await requestToPromise(cards.get(cardId) as IDBRequest<ActionCardDto | undefined>)
    if (!selected || !links.some((link) => link.cardId === cardId)) throw new Error('That Action Card is no longer in this deck.')
    const role = normalizeActionCardRole(selected.role).toLocaleLowerCase()
    const group: DeckCardLinkDto[] = []
    for (const link of links) {
      const card = await requestToPromise(cards.get(link.cardId) as IDBRequest<ActionCardDto | undefined>)
      if (!card) throw new Error('A deck Action Card link points to a missing card.')
      if (normalizeActionCardRole(card.role).toLocaleLowerCase() === role) group.push(link)
    }
    const index = group.findIndex((link) => link.cardId === cardId)
    const current = group[index]
    const target = group[index + direction]
    if (!current || !target) throw new Error('The Action Card’s position changed. Try again.')
    const now = new Date().toISOString()
    const temporaryOrder = links.reduce((highest, link) => Math.max(highest, link.sortOrder), -1) + 1
    await requestToPromise(linksStore.put({ ...current, sortOrder: temporaryOrder, updatedAt: now }))
    await requestToPromise(linksStore.put({ ...target, sortOrder: current.sortOrder, updatedAt: now }))
    await requestToPromise(linksStore.put({ ...current, sortOrder: target.sortOrder, updatedAt: now }))
    await requestToPromise(transaction.objectStore(objectStoreNames.decks).put({ ...deck, updatedAt: now }))
  })
}

export async function removeDeckActionCard(deckId: string, cardId: string): Promise<void> {
  await withTransaction([objectStoreNames.decks, objectStoreNames.deckCardLinks], 'readwrite', async (transaction) => {
    const decks = transaction.objectStore(objectStoreNames.decks)
    const deck = await requestToPromise(decks.get(deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    const store = transaction.objectStore(objectStoreNames.deckCardLinks)
    const links = await requestToPromise(store.index('deckId').getAll(deckId) as IDBRequest<DeckCardLinkDto[]>)
    links.sort((left, right) => left.sortOrder - right.sortOrder)
    const index = links.findIndex((link) => link.cardId === cardId)
    if (index < 0) throw new Error('That Action Card is no longer in this deck.')
    const removed = links.splice(index, 1)[0]!
    const workspaceActionCardId = deck.workspaceActionCardId === cardId
      ? links[Math.min(index, links.length - 1)]?.cardId
      : deck.workspaceActionCardId
    await Promise.all([
      requestToPromise(store.delete(removed.id)),
      requestToPromise(decks.put({ ...deck, workspaceActionCardId, updatedAt: new Date().toISOString() })),
    ])
  })
}

export async function selectWorkspaceActionCard(deckId: string, cardId: string): Promise<ActionCardDetailsDto> {
  return withTransaction(
    [objectStoreNames.decks, objectStoreNames.deckCardLinks, objectStoreNames.actionCards,
      objectStoreNames.movementCards, objectStoreNames.combatCards, objectStoreNames.movementFilters,
      objectStoreNames.movementFilterActions, objectStoreNames.combatCardRuleFilterLinks, objectStoreNames.ruleFilters],
    'readwrite',
    async (transaction) => {
      const deck = await requestToPromise(transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>)
      if (!deck) throw new Error('The deck no longer exists.')
      const links = await requestToPromise(transaction.objectStore(objectStoreNames.deckCardLinks).index('deckId').getAll(deckId) as IDBRequest<DeckCardLinkDto[]>)
      if (deck.workspaceActionCardId && !links.some((link) => link.cardId === deck.workspaceActionCardId)) {
        throw new Error('Save the current Action Card to the deck before switching cards.')
      }
      if (!links.some((link) => link.cardId === cardId)) throw new Error('That Action Card is not in this deck.')
      const card = await requestToPromise(transaction.objectStore(objectStoreNames.actionCards).get(cardId) as IDBRequest<ActionCardDto | undefined>)
      if (!card) throw new Error('The selected Action Card could not be found in local storage.')
      const details = await readActionCard(transaction, card)
      await requestToPromise(transaction.objectStore(objectStoreNames.decks).put({ ...deck, workspaceActionCardId: cardId }))
      return details
    },
  )
}

export async function createActionCard(deckId: string, role: string): Promise<ActionCardDetailsDto> {
  const normalizedRole = normalizeActionCardRole(role)
  if (!normalizedRole) throw new Error('Action Card role is required.')
  const details = createActionCardDraft(normalizedRole)

  await withTransaction(
    [
      objectStoreNames.decks,
      objectStoreNames.deckCardLinks,
      objectStoreNames.actionCards,
      objectStoreNames.movementCards,
      objectStoreNames.combatCards,
      objectStoreNames.movementFilters,
    ],
    'readwrite',
    async (transaction) => {
      const deck = await requestToPromise(
        transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>,
      )
      if (!deck) throw new Error('The deck no longer exists.')
      const links = await requestToPromise(
        transaction.objectStore(objectStoreNames.deckCardLinks)
          .index('deckId')
          .getAll(deckId) as IDBRequest<DeckCardLinkDto[]>,
      )
      if (deck.workspaceActionCardId && !links.some((link) => link.cardId === deck.workspaceActionCardId)) {
        throw new Error('Save the current Action Card to the deck before creating another.')
      }
      const now = new Date().toISOString()
      await Promise.all([
        requestToPromise(transaction.objectStore(objectStoreNames.decks).put({
          ...deck,
          workspaceActionCardId: details.actionCard.id,
          updatedAt: now,
          lastUsedAt: now,
        })),
        requestToPromise(transaction.objectStore(objectStoreNames.actionCards).add(details.actionCard)),
        requestToPromise(transaction.objectStore(objectStoreNames.movementCards).add(details.movementCard)),
        requestToPromise(transaction.objectStore(objectStoreNames.combatCards).add(details.combatCard)),
        ...details.movementFilters.map((filter) =>
          requestToPromise(transaction.objectStore(objectStoreNames.movementFilters).add(filter))),
      ])
      return undefined
    },
  )

  return details
}

export async function saveActionCard(input: ActionCardDetailsDto): Promise<ActionCardDetailsDto> {
  const details = validateActionCardDetails(input)
  const stores = [
    objectStoreNames.actionCards,
    objectStoreNames.movementCards,
    objectStoreNames.combatCards,
    objectStoreNames.movementFilters,
    objectStoreNames.movementFilterActions,
    objectStoreNames.combatCardRuleFilterLinks,
    objectStoreNames.ruleFilters,
  ]

  return withTransaction(stores, 'readwrite', async (transaction) => {
    const [existingActionCard, existingMovementCard, existingCombatCard] = await Promise.all([
      requestToPromise(
        transaction.objectStore(objectStoreNames.actionCards).get(details.actionCard.id) as IDBRequest<ActionCardDto | undefined>,
      ),
      requestToPromise(
        transaction.objectStore(objectStoreNames.movementCards).get(details.movementCard.id) as IDBRequest<MovementCardDto | undefined>,
      ),
      requestToPromise(
        transaction.objectStore(objectStoreNames.combatCards).get(details.combatCard.id) as IDBRequest<CombatCardDto | undefined>,
      ),
    ])
    if (!existingActionCard || !existingMovementCard || !existingCombatCard) {
      throw new Error('This Action Card or one of its sides no longer exists.')
    }

    for (const combatFilterId of details.combatFilterIds) {
      const ruleFilter = await requestToPromise(
        transaction.objectStore(objectStoreNames.ruleFilters)
          .get(combatFilterId) as IDBRequest<RuleFilterDto | undefined>,
      )
      if (!ruleFilter || ruleFilter.type !== 'combat') {
        throw new Error('A selected combat filter is no longer available.')
      }
    }

    const oldFilters = await requestToPromise(
      transaction.objectStore(objectStoreNames.movementFilters)
        .index('movementCardId')
        .getAll(details.movementCard.id) as IDBRequest<MovementFilterDto[]>,
    )
    for (const filter of details.movementFilters) {
      const oldFilter = oldFilters.find((old) => old.id === filter.id)
      const oldTargets = oldFilter ? normalizeMovementFilter(oldFilter).targetFilterIds : []
      for (const targetFilterId of filter.targetFilterIds) {
        const target = await requestToPromise(
          transaction.objectStore(objectStoreNames.ruleFilters)
            .get(targetFilterId) as IDBRequest<RuleFilterDto | undefined>,
        )
        if (!target || (target.type !== 'movement' && !(target.type === 'combat' && oldTargets.includes(targetFilterId)))) {
          throw new Error('The selected movement target filter is unavailable or has the wrong type.')
        }
      }
    }
    const retainedFilterIds = new Set(details.movementFilters.map((filter) => filter.id))
    const removedFilters = oldFilters.filter((filter) => !retainedFilterIds.has(filter.id))
    const actionsByFilter = await Promise.all(oldFilters.map((filter) =>
      requestToPromise(
        transaction.objectStore(objectStoreNames.movementFilterActions)
          .index('movementFilterId')
          .getAll(filter.id) as IDBRequest<MovementFilterActionDto[]>,
      )))
    for (const actions of actionsByFilter) {
      for (const action of actions) {
        transaction.objectStore(objectStoreNames.movementFilterActions).delete(action.id)
      }
    }
    for (const filter of removedFilters) {
      transaction.objectStore(objectStoreNames.movementFilters).delete(filter.id)
    }

    const movementRuleFilterIds = [...new Set(Object.values(details.movementFilterActions).flat())]
    for (const ruleFilterId of movementRuleFilterIds) {
      const ruleFilter = await requestToPromise(
        transaction.objectStore(objectStoreNames.ruleFilters)
          .get(ruleFilterId) as IDBRequest<RuleFilterDto | undefined>,
      )
      if (!ruleFilter || ruleFilter.type !== 'movement') {
        throw new Error('The selected movement filter is no longer available.')
      }
    }

    const updatedAt = new Date().toISOString()
    const existingCombatFilterLinks = await requestToPromise(
      transaction.objectStore(objectStoreNames.combatCardRuleFilterLinks)
        .index('combatCardId')
        .getAll(details.combatCard.id) as IDBRequest<CombatCardRuleFilterLinkDto[]>,
    )
    for (const link of existingCombatFilterLinks) {
      transaction.objectStore(objectStoreNames.combatCardRuleFilterLinks).delete(link.id)
    }
    const combatFilterLinks: CombatCardRuleFilterLinkDto[] = details.combatFilterIds.map((ruleFilterId, sortOrder) => ({
      id: crypto.randomUUID(),
      combatCardId: details.combatCard.id,
      ruleFilterId,
      filterGroup: 'target',
      sortOrder,
      createdAt: updatedAt,
      updatedAt,
    }))
    const timestamp = new Date().toISOString()
    const movementFilterActions = savedMovementFilterActions(details, timestamp)
    const saved: ActionCardDetailsDto = {
      ...details,
      actionCard: { ...details.actionCard, updatedAt },
      movementCard: { ...details.movementCard, updatedAt },
      combatCard: { ...details.combatCard, updatedAt },
      movementFilters: details.movementFilters.map((filter, sortOrder) => ({
        ...filter,
        sortOrder,
        updatedAt,
      })),
      movementFilterActions: details.movementFilterActions,
    }
    await Promise.all([
      requestToPromise(transaction.objectStore(objectStoreNames.actionCards).put(saved.actionCard)),
      requestToPromise(transaction.objectStore(objectStoreNames.movementCards).put(saved.movementCard)),
      requestToPromise(transaction.objectStore(objectStoreNames.combatCards).put(saved.combatCard)),
      ...combatFilterLinks.map((link) =>
        requestToPromise(transaction.objectStore(objectStoreNames.combatCardRuleFilterLinks).put(link))),
      ...saved.movementFilters.map((filter) =>
        requestToPromise(transaction.objectStore(objectStoreNames.movementFilters).put(filter))),
      ...movementFilterActions.map((action) =>
        requestToPromise(transaction.objectStore(objectStoreNames.movementFilterActions).put(action))),
    ])
    return saved
  })
}

function savedMovementFilterActions(
  details: ActionCardDetailsDto,
  timestamp: string,
): MovementFilterActionDto[] {
  return details.movementFilters.flatMap((filter) =>
    (details.movementFilterActions[filter.id] ?? []).map((ruleFilterId, sortOrder) => ({
      id: crypto.randomUUID(),
      movementFilterId: filter.id,
      ruleFilterId,
      sortOrder,
      createdAt: timestamp,
      updatedAt: timestamp,
    })))
}
