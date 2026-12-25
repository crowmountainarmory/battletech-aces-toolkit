import type { CommanderCardDto, CommanderModeDto } from '../dto/card'
import type { DeckDto } from '../dto/deck'
import type { UploadedPortrait } from '../dto/portrait'
import { cloneCommanderPortrait, nextCommanderMode } from '../../../application/commanders'
import { objectStoreNames, openToolkitDatabase } from '../database'

export interface DeckCommander {
  commander: CommanderCardDto
  mode: CommanderModeDto
}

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

function createCommander(example = false, previous?: DeckCommander): DeckCommander {
  const timestamp = new Date().toISOString()
  const portrait = cloneCommanderPortrait(previous?.commander.portrait)
  const commander: CommanderCardDto = {
    id: crypto.randomUUID(),
    type: 'commander',
    name: previous ? previous.commander.name : (example ? 'Company Leader' : ''),
    faction: previous ? previous.commander.faction : (example ? 'Company Name' : ''),
    ...(portrait ? { portrait } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const mode: CommanderModeDto = {
    id: crypto.randomUUID(),
    commanderCardId: commander.id,
    mode: previous ? nextCommanderMode(previous.mode.mode) : 'A',
    orders: example ? ['Advance', 'Engage', 'Coordinate'] : [],
    redTargetFilters: example ? ['Highest Armor', 'Objective'] : [],
    yellowTargetFilters: example ? ['Lowest TMM', 'Lowest Armor'] : [],
    blueTargetFilters: example ? ['Highest PV', 'Red Command List'] : [],
    supportOrders: example ? ['Air Support', 'Medevac', 'Override'] : [],
    emplacementTargetFilters: example ? ['Objective', 'Rear Armor'] : [],
    artilleryTargetFilters: example ? ['Highest Structure', 'Lowest Armor'] : [],
    bspCardTargetFilters: example ? ['Can destroy target', 'Highest Armor Lost'] : [],
    strategyDecisions: example ? ['Prioritize mobility', 'Coordinate with artillery', 'Protect command line'] : [],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  return { commander, mode }
}

function savedCommanderIds(deck: DeckDto): string[] {
  return deck.commanderCardIds ?? (deck.commanderCardId ? [deck.commanderCardId] : [])
}

async function readCommander(transaction: IDBTransaction, id: string): Promise<DeckCommander> {
  const commander = await requestToPromise(
    transaction.objectStore(objectStoreNames.commanderCards).get(id) as IDBRequest<CommanderCardDto | undefined>,
  )
  const mode = await requestToPromise(
    transaction.objectStore(objectStoreNames.commanderModes).index('commanderCardId').get(id) as IDBRequest<CommanderModeDto | undefined>,
  )
  if (!commander || !mode) throw new Error('The deck’s commander card or mode could not be found.')
  return { commander, mode }
}

async function readCommanders(transaction: IDBTransaction, ids: string[]): Promise<DeckCommander[]> {
  const cards: DeckCommander[] = []
  for (const id of ids) cards.push(await readCommander(transaction, id))
  return cards
}

async function withDeckTransaction<T>(
  deckId: string,
  mode: IDBTransactionMode,
  operation: (deck: DeckDto, transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(
      [objectStoreNames.decks, objectStoreNames.commanderCards, objectStoreNames.commanderModes],
      mode,
    )
    const finished = transactionToPromise(transaction).then(() => null, (error: unknown) => error)
    try {
      const deck = await requestToPromise(
        transaction.objectStore(objectStoreNames.decks).get(deckId) as IDBRequest<DeckDto | undefined>,
      )
      if (!deck) throw new Error('Deck not found.')
      const result = await operation(deck, transaction)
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

export async function getOrCreateDeckCommander(deckId: string): Promise<DeckCommander> {
  return withDeckTransaction(deckId, 'readwrite', async (deck, transaction) => {
    const id = deck.workspaceCommanderCardId ?? deck.commanderCardId
    if (id) return readCommander(transaction, id)
    const result = createCommander(true)
    transaction.objectStore(objectStoreNames.commanderCards).add(result.commander)
    transaction.objectStore(objectStoreNames.commanderModes).add(result.mode)
    transaction.objectStore(objectStoreNames.decks).put({
      ...deck, commanderCardIds: [], workspaceCommanderCardId: result.commander.id,
    })
    return result
  })
}

export async function listDeckCommanders(deckId: string): Promise<DeckCommander[]> {
  return withDeckTransaction(deckId, 'readonly', (deck, transaction) =>
    readCommanders(transaction, savedCommanderIds(deck)))
}

export async function moveDeckCommander(deckId: string, commanderId: string, direction: -1 | 1): Promise<DeckCommander[]> {
  return withDeckTransaction(deckId, 'readwrite', async (deck, transaction) => {
    const ids = [...savedCommanderIds(deck)]
    const index = ids.indexOf(commanderId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= ids.length) {
      throw new Error('The commander’s position changed. Try again.')
    }
    ids.splice(index, 1)
    ids.splice(target, 0, commanderId)
    const cards = await readCommanders(transaction, ids)
    transaction.objectStore(objectStoreNames.decks).put({ ...deck, commanderCardIds: ids })
    return cards
  })
}

export async function removeDeckCommander(
  deckId: string,
  commanderId: string,
  workspaceId: string,
): Promise<{ cards: DeckCommander[]; workspace: DeckCommander | null }> {
  return withDeckTransaction(deckId, 'readwrite', async (deck, transaction) => {
    if ((deck.workspaceCommanderCardId ?? deck.commanderCardId) !== workspaceId) {
      throw new Error('The workspace commander changed. Reload the deck and try again.')
    }
    const ids = [...savedCommanderIds(deck)]
    const index = ids.indexOf(commanderId)
    if (index < 0) throw new Error('That commander is no longer in this deck.')
    ids.splice(index, 1)
    const cards = await readCommanders(transaction, ids)
    let workspace: DeckCommander | null = null
    if (commanderId === workspaceId) {
      workspace = cards[Math.min(index, cards.length - 1)] ?? createCommander()
      if (!cards.length) {
        transaction.objectStore(objectStoreNames.commanderCards).add(workspace.commander)
        transaction.objectStore(objectStoreNames.commanderModes).add(workspace.mode)
      }
    }
    transaction.objectStore(objectStoreNames.decks).put({
      ...deck,
      commanderCardId: deck.commanderCardId === commanderId ? ids[0] ?? null : deck.commanderCardId,
      commanderCardIds: ids,
      workspaceCommanderCardId: workspace?.commander.id ?? workspaceId,
    })
    return { cards, workspace }
  })
}

export async function addWorkspaceCommanderToDeck(deckId: string, commanderId: string): Promise<void> {
  await withDeckTransaction(deckId, 'readwrite', async (deck, transaction) => {
    if ((deck.workspaceCommanderCardId ?? deck.commanderCardId) !== commanderId) {
      throw new Error('The workspace commander changed. Try again.')
    }
    await readCommander(transaction, commanderId)
    const ids = savedCommanderIds(deck)
    if (!ids.includes(commanderId)) ids.push(commanderId)
    transaction.objectStore(objectStoreNames.decks).put({
      ...deck, commanderCardId: deck.commanderCardId ?? commanderId, commanderCardIds: ids,
    })
  })
}

export async function changeWorkspaceCommander(deckId: string, commanderId?: string): Promise<DeckCommander> {
  return withDeckTransaction(deckId, 'readwrite', async (deck, transaction) => {
    const ids = savedCommanderIds(deck)
    const currentId = deck.workspaceCommanderCardId ?? deck.commanderCardId
    if (currentId && !ids.includes(currentId)) throw new Error('Save the current commander to the deck before switching cards.')
    if (commanderId && !ids.includes(commanderId)) throw new Error('That commander is not in this deck.')
    let result: DeckCommander
    if (commanderId) {
      result = await readCommander(transaction, commanderId)
    } else {
      const previous = currentId ? await readCommander(transaction, currentId) : undefined
      result = createCommander(false, previous)
      transaction.objectStore(objectStoreNames.commanderCards).add(result.commander)
      transaction.objectStore(objectStoreNames.commanderModes).add(result.mode)
    }
    transaction.objectStore(objectStoreNames.decks).put({
      ...deck, workspaceCommanderCardId: result.commander.id,
    })
    return result
  })
}

export async function saveDeckCommander({ commander, mode }: DeckCommander, portraits: UploadedPortrait[] = []): Promise<void> {
  if (mode.commanderCardId !== commander.id) {
    throw new Error('Commander mode does not belong to this card.')
  }

  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(
      [objectStoreNames.commanderCards, objectStoreNames.commanderModes, objectStoreNames.portraits],
      'readwrite',
    )
    const finished = transactionToPromise(transaction).then(() => null, (error: unknown) => error)
    try {
      const updatedAt = new Date().toISOString()
      transaction.objectStore(objectStoreNames.commanderCards).put({ ...commander, updatedAt })
      transaction.objectStore(objectStoreNames.commanderModes).put({ ...mode, updatedAt })
      for (const portrait of portraits) transaction.objectStore(objectStoreNames.portraits).put(portrait)
      const error = await finished
      if (error) throw error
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
