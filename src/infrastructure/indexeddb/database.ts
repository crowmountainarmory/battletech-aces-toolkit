import { defaultRuleFilterSeeds, toRuleFilterRecord } from './seeds/ruleFilters'
import type { MovementFilterActionDto, OrderCardDto, RuleFilterDto } from './dto/card'

const DATABASE_NAME = 'battletech-aces-toolkit'
const DATABASE_VERSION = 14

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

// Version 14 moved range filters from movement to combat, including custom filters in the old group.
function isMovementRangeFilter(record: RuleFilterDto): boolean {
  if (record.type !== 'movement') return false
  if ((record.group as string | undefined) === 'Movement Range') return true
  return !record.customParts
    && defaultRuleFilterSeeds.some((seed) => seed.group === 'Combat Range' && seed.key === record.key)
}

export function migrateRuleFilter(record: RuleFilterDto, oldVersion: number): RuleFilterDto {
  let updated: RuleFilterDto = oldVersion < 14 && isMovementRangeFilter(record)
    ? { ...record, type: 'combat', group: 'Combat Range' }
    : { ...record }
  const seed = defaultRuleFilterSeeds.find((item) => item.type === updated.type && item.key === updated.key)
  if (!Object.hasOwn(record, 'iconName')) updated.iconName = seed?.iconName ?? null
  if (oldVersion < 5 && record.type === 'combat' && record.key === 'objective' && updated.iconName === null) {
    updated.iconName = 'in_range'
  }
  if (oldVersion < 6 && record.type === 'combat' && updated.iconName === null) {
    for (const color of ['red', 'yellow', 'blue'] as const) {
      if (record.key === `${color}-command-list`) updated.iconName = color
    }
  }
  if (seed && !record.customParts && updated.group === undefined) updated.group = seed.group
  return updated
}

function updateEach<T>(store: IDBObjectStore, visit: (record: T, cursor: IDBCursorWithValue) => void): void {
  const request = store.openCursor()
  request.onsuccess = () => {
    const cursor = request.result
    if (!cursor) return
    visit(cursor.value as T, cursor)
    cursor.continue()
  }
}

// Target zones accept combat filters, so only movement list placements are removed.
export function removeMovementFilterReferences(transaction: IDBTransaction, filterIds: Set<string>): void {
  if (!filterIds.size) return
  const keep = (id: string) => !filterIds.has(id)

  updateEach<MovementFilterActionDto>(
    transaction.objectStore(objectStoreNames.movementFilterActions),
    (action, cursor) => {
      if (!keep(action.ruleFilterId)) cursor.delete()
    },
  )
  updateEach<OrderCardDto>(transaction.objectStore(objectStoreNames.orderCards), (card, cursor) => {
    cursor.update({
      ...card,
      filters: card.filters.map((filter) => ({
        ...filter,
        movementFilterIds: filter.movementFilterIds.filter(keep),
      })),
    })
  })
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
      const movedToCombatIds = new Set<string>()

      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result
        if (!cursor) {
          removeMovementFilterReferences(transaction, movedToCombatIds)
          return
        }

        const record = cursor.value as RuleFilterDto
        const migrated = migrateRuleFilter(record, event.oldVersion)
        if (record.type === 'movement' && migrated.type === 'combat') movedToCombatIds.add(record.id)
        cursor.update(migrated)
        cursor.continue()
      }

      for (const seed of defaultRuleFilterSeeds) {
        const lookup = ruleFilterStore.index('key').get(seed.key)
        lookup.onsuccess = () => {
          if (lookup.result === undefined) ruleFilterStore.add(toRuleFilterRecord(seed))
        }
      }

    }
  }

  return requestToPromise(request)
}
