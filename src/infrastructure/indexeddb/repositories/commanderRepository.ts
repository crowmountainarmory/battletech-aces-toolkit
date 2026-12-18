import type { CommanderCardDto, CommanderModeDto } from '../dto/card'
import type { DeckDto } from '../dto/deck'
import type { UploadedPortrait } from '../dto/portrait'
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

function createExampleCommander(): DeckCommander {
  const timestamp = new Date().toISOString()
  const commander: CommanderCardDto = {
    id: crypto.randomUUID(),
    type: 'commander',
    name: 'Alicia Mercer',
    faction: 'Wolf’s Dragoons',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const mode: CommanderModeDto = {
    id: crypto.randomUUID(),
    commanderCardId: commander.id,
    mode: 'A',
    orders: ['Advance', 'Engage', 'Coordinate'],
    redTargetFilters: ['Highest Armor', 'Objective'],
    yellowTargetFilters: ['Lowest TMM', 'Lowest Armor'],
    blueTargetFilters: ['Highest PV', 'Red Command List'],
    supportOrders: ['Air Support', 'Medevac', 'Override'],
    emplacementTargetFilters: ['Objective', 'Rear Armor'],
    artilleryTargetFilters: ['Highest Structure', 'Lowest Armor'],
    bspCardTargetFilters: ['Can destroy target', 'Highest Armor Lost'],
    strategyDecisions: ['Prioritize mobility', 'Coordinate with artillery', 'Protect command line'],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  return { commander, mode }
}

export async function getOrCreateDeckCommander(deckId: string): Promise<DeckCommander> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(
      [objectStoreNames.decks, objectStoreNames.commanderCards, objectStoreNames.commanderModes],
      'readwrite',
    )
    const finished = transactionToPromise(transaction).then(
      () => null,
      (error: unknown) => error,
    )
    try {
      const decks = transaction.objectStore(objectStoreNames.decks)
      const commanders = transaction.objectStore(objectStoreNames.commanderCards)
      const modes = transaction.objectStore(objectStoreNames.commanderModes)
      const deck = await requestToPromise(decks.get(deckId) as IDBRequest<DeckDto | undefined>)
      if (!deck) throw new Error('Deck not found.')

      let result: DeckCommander
      if (deck.commanderCardId) {
        const commander = await requestToPromise(
          commanders.get(deck.commanderCardId) as IDBRequest<CommanderCardDto | undefined>,
        )
        const mode = await requestToPromise(
          modes.index('commanderCardId').get(deck.commanderCardId) as IDBRequest<CommanderModeDto | undefined>,
        )
        if (!commander || !mode) throw new Error('The deck’s commander card or mode could not be found.')
        result = { commander, mode }
      } else {
        result = createExampleCommander()
        commanders.add(result.commander)
        modes.add(result.mode)
        decks.put({ ...deck, commanderCardId: result.commander.id })
      }
      const transactionError = await finished
      if (transactionError) throw transactionError
      return result
    } catch (error) {
      try {
        transaction.abort()
      } catch (abortError) {
        if (!(abortError instanceof DOMException) || abortError.name !== 'InvalidStateError') {
          throw abortError
        }
      }
      await finished
      throw error
    }
  } finally {
    database.close()
  }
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
