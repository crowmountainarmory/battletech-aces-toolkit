import { createOrderCardDraft, validateOrderCard } from '../../../application/orderCards'
import type { OrderCardDto, RuleFilterDto } from '../dto/card'
import type { DeckDto } from '../dto/deck'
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

async function withTransaction<T>(
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(
      [objectStoreNames.decks, objectStoreNames.orderCards, objectStoreNames.ruleFilters],
      mode,
    )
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

async function validateMovementReferences(transaction: IDBTransaction, card: OrderCardDto): Promise<void> {
  const store = transaction.objectStore(objectStoreNames.ruleFilters)
  for (const filter of card.filters) {
    for (const id of [...(filter.targetFilterIds ?? []), ...filter.movementFilterIds]) {
      const ruleFilter = await requestToPromise(store.get(id) as IDBRequest<RuleFilterDto | undefined>)
      if (!ruleFilter || ruleFilter.type !== 'movement') {
        throw new Error('An Order Card movement filter or target is unavailable or has the wrong type.')
      }
    }
  }
}

export async function listOrderCards(deckId: string): Promise<OrderCardDto[]> {
  return withTransaction('readonly', async (transaction) => {
    const cards = await requestToPromise(
      transaction.objectStore(objectStoreNames.orderCards).index('deckId').getAll(deckId) as IDBRequest<OrderCardDto[]>,
    )
    return cards.sort((left, right) => left.orderNumber - right.orderNumber)
  })
}

export async function getWorkspaceOrderCard(deckId: string): Promise<OrderCardDto | null> {
  return withTransaction('readonly', async (transaction) => {
    const deck = await requestToPromise(
      transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>,
    )
    if (!deck) throw new Error('The deck no longer exists.')
    const cards = await requestToPromise(
      transaction.objectStore(objectStoreNames.orderCards).index('deckId').getAll(deckId) as IDBRequest<OrderCardDto[]>,
    )
    const selected = cards.find((card) => card.id === deck.workspaceOrderCardId)
    return selected ?? cards.sort((left, right) => left.orderNumber - right.orderNumber)[0] ?? null
  })
}

export async function createOrderCard(deckId: string): Promise<OrderCardDto> {
  return withTransaction('readwrite', async (transaction) => {
    const decks = transaction.objectStore(objectStoreNames.decks)
    const deck = await requestToPromise(decks.get(deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    const store = transaction.objectStore(objectStoreNames.orderCards)
    const cards = await requestToPromise(store.index('deckId').getAll(deckId) as IDBRequest<OrderCardDto[]>)
    const nextOrderNumber = cards.reduce((highest, card) => Math.max(highest, card.orderNumber), 0) + 1
    if (nextOrderNumber > 999) throw new Error('This deck already has the maximum number of Order Cards.')
    const card = createOrderCardDraft(deckId, nextOrderNumber)
    const now = new Date().toISOString()
    await Promise.all([
      requestToPromise(store.add(card)),
      requestToPromise(decks.put({ ...deck, workspaceOrderCardId: card.id, updatedAt: now, lastUsedAt: now })),
    ])
    return card
  })
}

export async function selectWorkspaceOrderCard(deckId: string, cardId: string): Promise<OrderCardDto> {
  return withTransaction('readwrite', async (transaction) => {
    const decks = transaction.objectStore(objectStoreNames.decks)
    const deck = await requestToPromise(decks.get(deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    const card = await requestToPromise(
      transaction.objectStore(objectStoreNames.orderCards).get(cardId) as IDBRequest<OrderCardDto | undefined>,
    )
    if (!card || card.deckId !== deckId) throw new Error('That Order Card is not in this deck.')
    await requestToPromise(decks.put({ ...deck, workspaceOrderCardId: cardId }))
    return card
  })
}

export async function saveOrderCard(input: OrderCardDto): Promise<OrderCardDto> {
  const card = validateOrderCard(input)
  return withTransaction('readwrite', async (transaction) => {
    const decks = transaction.objectStore(objectStoreNames.decks)
    const deck = await requestToPromise(decks.get(card.deckId) as IDBRequest<DeckDto | undefined>)
    if (!deck) throw new Error('The deck no longer exists.')
    const cards = transaction.objectStore(objectStoreNames.orderCards)
    const current = await requestToPromise(cards.get(card.id) as IDBRequest<OrderCardDto | undefined>)
    if (!current || current.deckId !== card.deckId) throw new Error('The Order Card is no longer in this deck.')
    const duplicate = await requestToPromise(
      cards.index('deckId_orderNumber').get([card.deckId, card.orderNumber]) as IDBRequest<OrderCardDto | undefined>,
    )
    if (duplicate && duplicate.id !== card.id) throw new Error('That Order Card number is already used in this deck.')
    await validateMovementReferences(transaction, card)
    const now = new Date().toISOString()
    const saved = { ...card, createdAt: current.createdAt, updatedAt: now }
    await Promise.all([
      requestToPromise(cards.put(saved)),
      requestToPromise(decks.put({ ...deck, updatedAt: now })),
    ])
    return saved
  })
}
