import { defaultRuleFilterSeeds, stableRuleFilterId, toRuleFilterRecord } from './seeds/ruleFilters'

const DATABASE_NAME = 'battletech-aces-toolkit'
const DATABASE_VERSION = 12

export const objectStoreNames = {
  decks: 'decks',
  deckCardLinks: 'deckCardLinks',
  actionCards: 'actionCards',
  movementCards: 'movementCards',
  combatCards: 'combatCards',
  ruleFilters: 'ruleFilters',
  movementFilters: 'movementFilters',
  movementFilterActions: 'movementFilterActions',
  combatCardRuleFilterLinks: 'combatCardRuleFilterLinks',
  commanderCards: 'commanderCards',
  commanderModes: 'commanderModes',
  portraits: 'portraits',
  orderCards: 'orderCards',
  metadata: 'metadata',
} as const

// Earlier versions allowed one link per combat card; a combat side now holds several ordered filters.
export function allowMultipleCombatFilterLinks(store: IDBObjectStore): void {
  if (!store.indexNames.contains('combatCardId') || !store.index('combatCardId').unique) return
  store.deleteIndex('combatCardId')
  store.createIndex('combatCardId', 'combatCardId', { unique: false })
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export async function openToolkitDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

  request.onupgradeneeded = (event) => {
    const database = request.result
    const transaction = request.transaction

    if (!database.objectStoreNames.contains(objectStoreNames.decks)) {
      const deckStore = database.createObjectStore(objectStoreNames.decks, {
        keyPath: 'id',
      })

      deckStore.createIndex('name', 'name', { unique: false })
      deckStore.createIndex('updatedAt', 'updatedAt', { unique: false })
      deckStore.createIndex('lastUsedAt', 'lastUsedAt', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.deckCardLinks)) {
      const deckCardLinkStore = database.createObjectStore(objectStoreNames.deckCardLinks, {
        keyPath: 'id',
      })

      deckCardLinkStore.createIndex('deckId', 'deckId', { unique: false })
      deckCardLinkStore.createIndex('cardId', 'cardId', { unique: false })
      deckCardLinkStore.createIndex('deckId_sortOrder', ['deckId', 'sortOrder'], {
        unique: true,
      })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.actionCards)) {
      const actionCardStore = database.createObjectStore(objectStoreNames.actionCards, {
        keyPath: 'id',
      })

      actionCardStore.createIndex('role', 'role', { unique: false })
      actionCardStore.createIndex('movementCardId', 'movementCardId', { unique: true })
      actionCardStore.createIndex('combatCardId', 'combatCardId', { unique: true })
      actionCardStore.createIndex('updatedAt', 'updatedAt', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.movementCards)) {
      const movementCardStore = database.createObjectStore(objectStoreNames.movementCards, {
        keyPath: 'id',
      })

      movementCardStore.createIndex('unitRole', 'unitRole', { unique: false })
      movementCardStore.createIndex('updatedAt', 'updatedAt', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.combatCards)) {
      const combatCardStore = database.createObjectStore(objectStoreNames.combatCards, {
        keyPath: 'id',
      })

      combatCardStore.createIndex('role', 'role', { unique: false })
      combatCardStore.createIndex('updatedAt', 'updatedAt', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.ruleFilters)) {
      const ruleFilterStore = database.createObjectStore(objectStoreNames.ruleFilters, {
        keyPath: 'id',
      })

      ruleFilterStore.createIndex('type', 'type', { unique: false })
      ruleFilterStore.createIndex('key', 'key', { unique: true })
      ruleFilterStore.createIndex('label', 'label', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.movementFilters)) {
      const movementFilterStore = database.createObjectStore(objectStoreNames.movementFilters, {
        keyPath: 'id',
      })

      movementFilterStore.createIndex('movementCardId', 'movementCardId', { unique: false })
      movementFilterStore.createIndex(
        'movementCardId_profile_sortOrder',
        ['movementCardId', 'profile', 'sortOrder'],
        { unique: true },
      )
    }

    if (!database.objectStoreNames.contains(objectStoreNames.movementFilterActions)) {
      const movementFilterActionStore = database.createObjectStore(
        objectStoreNames.movementFilterActions,
        { keyPath: 'id' },
      )

      movementFilterActionStore.createIndex('movementFilterId', 'movementFilterId', {
        unique: false,
      })
      movementFilterActionStore.createIndex(
        'movementFilterId_sortOrder',
        ['movementFilterId', 'sortOrder'],
        { unique: true },
      )
    }

    if (!database.objectStoreNames.contains(objectStoreNames.combatCardRuleFilterLinks)) {
      const combatCardRuleFilterLinkStore = database.createObjectStore(
        objectStoreNames.combatCardRuleFilterLinks,
        { keyPath: 'id' },
      )

      combatCardRuleFilterLinkStore.createIndex('combatCardId', 'combatCardId', { unique: false })
      combatCardRuleFilterLinkStore.createIndex('ruleFilterId', 'ruleFilterId', { unique: false })
      combatCardRuleFilterLinkStore.createIndex(
        'combatCardId_sortOrder',
        ['combatCardId', 'sortOrder'],
        { unique: true },
      )
    } else if (transaction && event.oldVersion < 11) {
      allowMultipleCombatFilterLinks(transaction.objectStore(objectStoreNames.combatCardRuleFilterLinks))
    }

    if (!database.objectStoreNames.contains(objectStoreNames.metadata)) {
      database.createObjectStore(objectStoreNames.metadata, { keyPath: 'key' })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.commanderCards)) {
      database.createObjectStore(objectStoreNames.commanderCards, { keyPath: 'id' })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.commanderModes)) {
      const store = database.createObjectStore(objectStoreNames.commanderModes, { keyPath: 'id' })
      store.createIndex('commanderCardId', 'commanderCardId', { unique: false })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.portraits)) {
      database.createObjectStore(objectStoreNames.portraits, { keyPath: 'id' })
    }

    if (!database.objectStoreNames.contains(objectStoreNames.orderCards)) {
      const orderCardStore = database.createObjectStore(objectStoreNames.orderCards, { keyPath: 'id' })
      orderCardStore.createIndex('deckId', 'deckId', { unique: false })
      orderCardStore.createIndex('deckId_orderNumber', ['deckId', 'orderNumber'], { unique: true })
      orderCardStore.createIndex('updatedAt', 'updatedAt', { unique: false })
    }

    if (transaction && event.oldVersion === 0) {
      const ruleFilterStore = transaction.objectStore(objectStoreNames.ruleFilters)

      for (const seed of defaultRuleFilterSeeds) {
        const record = toRuleFilterRecord(seed)
        ruleFilterStore.put(record)
      }
    } else if (transaction) {
      const ruleFilterStore = transaction.objectStore(objectStoreNames.ruleFilters)
      const cursorRequest = ruleFilterStore.openCursor()

      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result
        if (!cursor) return

        const record = cursor.value
        if (!Object.hasOwn(record, 'iconName')) {
          const seed = defaultRuleFilterSeeds.find(
            (item) => item.type === record.type && item.key === record.key,
          )
          cursor.update({ ...record, iconName: seed?.iconName ?? null })
        }
        cursor.continue()
      }

      for (const seed of defaultRuleFilterSeeds) {
        const lookup = ruleFilterStore.index('key').get(seed.key)
        lookup.onsuccess = () => {
          if (lookup.result === undefined) ruleFilterStore.add(toRuleFilterRecord(seed))
        }
      }

      if (event.oldVersion < 5) {
        const objectiveRequest = ruleFilterStore.get(stableRuleFilterId('combat', 'objective'))
        objectiveRequest.onsuccess = () => {
          const objective = objectiveRequest.result
          if (objective?.type === 'combat' && objective.key === 'objective' && objective.iconName === null) {
            ruleFilterStore.put({ ...objective, iconName: 'in_range' })
          }
        }
      }

      if (event.oldVersion < 6) {
        for (const color of ['red', 'yellow', 'blue'] as const) {
          const key = `${color}-command-list`
          const lookup = ruleFilterStore.get(stableRuleFilterId('combat', key))
          lookup.onsuccess = () => {
            const record = lookup.result
            if (record?.type === 'combat' && record.key === key && record.iconName === null) {
              ruleFilterStore.put({ ...record, iconName: color })
            }
          }
        }
      }
    }
  }

  return requestToPromise(request)
}
