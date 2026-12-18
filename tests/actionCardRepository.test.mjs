import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

class FakeRequest {
  result
  error
  onsuccess
  onerror
}

class FakeStore {
  constructor(database, name, keyPath) {
    this.database = database
    this.name = name
    this.keyPath = keyPath
    this.indexes = new Map()
    this.records = new Map()
  }

  createIndex(name, keyPath) {
    this.indexes.set(name, keyPath)
  }

  put(record) {
    this.records.set(record[this.keyPath], record)
    return new FakeRequest()
  }

  add(record) {
    return this.database.upgradeTransaction.request(() => {
      const key = record[this.keyPath]
      if (this.records.has(key)) throw new Error('Duplicate key.')
      this.records.set(key, record)
      return key
    })
  }

  get(key) {
    return this.database.upgradeTransaction.request(() => this.records.get(key))
  }

  getAll() {
    return this.database.upgradeTransaction.request(() => [...this.records.values()])
  }
}

class FakeUpgradeTransaction {
  constructor(database) {
    this.database = database
  }

  objectStore(name) {
    const store = this.database.stores.get(name)
    if (!store) throw new Error(`Unknown store: ${name}`)
    return store
  }

  request(operation) {
    const request = new FakeRequest()
    queueMicrotask(() => {
      try {
        request.result = operation()
        request.onsuccess?.()
      } catch (error) {
        request.error = error
        request.onerror?.()
      }
    })
    return request
  }
}

class FakeTransaction {
  constructor(database, storeNames) {
    this.database = database
    this.storeNames = new Set(storeNames)
    this.pending = 0
    this.writes = new Map()
    this.aborted = false
    this.completionScheduled = false
    this.oncomplete
    this.onabort
    this.error
  }

  objectStore(name) {
    if (!this.storeNames.has(name)) throw new Error(`Store ${name} is outside this transaction.`)
    const store = this.database.stores.get(name)
    if (!store) throw new Error(`Unknown store: ${name}`)
    return new FakeTransactionalStore(this, store)
  }

  records(store) {
    const records = new Map(store.records)
    for (const [key, value] of this.writes.get(store.name) ?? []) {
      if (value === undefined) records.delete(key)
      else records.set(key, value)
    }
    return [...records.values()]
  }

  write(store, key, value) {
    const writes = this.writes.get(store.name) ?? new Map()
    writes.set(key, value)
    this.writes.set(store.name, writes)
  }

  request(operation, storeName, write = false) {
    const request = new FakeRequest()
    this.pending += 1
    queueMicrotask(() => {
      if (this.aborted) return
      try {
        if (write && this.database.failNextWriteTo === storeName) {
          this.database.failNextWriteTo = null
          throw new Error(`Injected failure writing ${storeName}.`)
        }
        request.result = operation()
        request.onsuccess?.()
      } catch (error) {
        request.error = error
        request.onerror?.()
        this.abort(error)
      } finally {
        this.pending -= 1
        this.scheduleCompletion()
      }
    })
    return request
  }

  scheduleCompletion() {
    if (this.completionScheduled || this.aborted) return
    this.completionScheduled = true
    setTimeout(() => {
      this.completionScheduled = false
      if (this.aborted || this.pending) {
        if (!this.aborted) this.scheduleCompletion()
        return
      }
      for (const [storeName, writes] of this.writes) {
        const store = this.database.stores.get(storeName)
        for (const [key, value] of writes) {
          if (value === undefined) store.records.delete(key)
          else store.records.set(key, value)
        }
      }
      this.oncomplete?.()
    }, 0)
  }

  abort(error = new Error('Transaction aborted.')) {
    if (this.aborted) throw new DOMException('Transaction is already aborted.', 'InvalidStateError')
    this.aborted = true
    this.error = error
    queueMicrotask(() => this.onabort?.())
  }
}

class FakeTransactionalStore {
  constructor(transaction, store) {
    this.transaction = transaction
    this.store = store
    this.name = store.name
    this.keyPath = store.keyPath
  }

  index(name) {
    const keyPath = this.store.indexes.get(name)
    if (!keyPath) throw new Error(`Unknown index: ${name}`)
    return {
      getAll: (value) => this.transaction.request(
        () => this.transaction.records(this.store).filter((record) => {
          const indexValue = Array.isArray(keyPath)
            ? keyPath.map((key) => record[key])
            : record[keyPath]
          return value === undefined || JSON.stringify(indexValue) === JSON.stringify(value)
        }),
        this.name,
      ),
    }
  }

  add(record) {
    return this.transaction.request(() => {
      const key = record[this.keyPath]
      if (this.transaction.records(this.store).some((item) => item[this.keyPath] === key)) {
        throw new Error('Duplicate key.')
      }
      this.transaction.write(this.store, key, record)
      return key
    }, this.name, true)
  }

  put(record) {
    return this.transaction.request(() => {
      const key = record[this.keyPath]
      this.transaction.write(this.store, key, record)
      return key
    }, this.name, true)
  }

  get(key) {
    return this.transaction.request(
      () => this.transaction.records(this.store).find((record) => record[this.keyPath] === key),
      this.name,
    )
  }

  getAll() {
    return this.transaction.request(() => this.transaction.records(this.store), this.name)
  }

  delete(key) {
    return this.transaction.request(() => this.transaction.write(this.store, key, undefined), this.name, true)
  }
}

class FakeDatabase {
  constructor() {
    this.stores = new Map()
    this.failNextWriteTo = null
    this.version = 0
    this.objectStoreNames = { contains: (name) => this.stores.has(name) }
    this.upgradeTransaction = new FakeUpgradeTransaction(this)
  }

  createObjectStore(name, { keyPath }) {
    const store = new FakeStore(this, name, keyPath)
    this.stores.set(name, store)
    return store
  }

  transaction(storeNames) {
    return new FakeTransaction(this, storeNames)
  }

  close() {}
}

class FakeIndexedDB {
  constructor() {
    this.database = new FakeDatabase()
  }

  open(_name, version) {
    const request = new FakeRequest()
    request.transaction = this.database.upgradeTransaction
    setTimeout(() => {
      request.result = this.database
      if (this.database.version < version) {
        request.onupgradeneeded?.({ oldVersion: this.database.version })
        this.database.version = version
      }
      request.onsuccess?.()
    }, 0)
    return request
  }
}

let server
let repository
let fakeIndexedDB
let databaseModule

before(async () => {
  fakeIndexedDB = new FakeIndexedDB()
  globalThis.indexedDB = fakeIndexedDB
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  repository = await server.ssrLoadModule('/src/infrastructure/indexeddb/repositories/actionCardRepository.ts')
  databaseModule = await server.ssrLoadModule('/src/infrastructure/indexeddb/database.ts')
  const database = await databaseModule.openToolkitDatabase()
  database.close()
  fakeIndexedDB.database.stores.get('decks').records.set('deck-1', { id: 'deck-1' })
  fakeIndexedDB.database.stores.get('decks').records.set('deck-2', { id: 'deck-2' })
  fakeIndexedDB.database.stores.get('decks').records.set('deck-3', { id: 'deck-3' })
})

after(async () => {
  await server?.close()
  delete globalThis.indexedDB
})

test('Action Card drafts persist locally and only appear in the deck after saving', async () => {
  const created = await repository.createActionCard('deck-1', 'Brawler')
  const stores = fakeIndexedDB.database.stores

  assert.equal(stores.get('actionCards').records.size, 1)
  assert.equal(stores.get('movementCards').records.size, 1)
  assert.equal(stores.get('combatCards').records.size, 1)
  assert.equal(stores.get('movementFilters').records.size, 3)
  assert.equal(Object.hasOwn(created.movementFilters[0], 'label'), false)
  assert.equal(stores.get('deckCardLinks').records.size, 0)
  assert.deepEqual(await repository.listActionCards('deck-1'), [])
  assert.equal((await repository.getWorkspaceActionCard('deck-1')).actionCard.id, created.actionCard.id)
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  assert.equal(stores.get('deckCardLinks').records.size, 1)
  const firstFilter = created.movementFilters[0]
  stores.get('movementFilters').records.set(firstFilter.id, { ...firstFilter, label: 'Legacy label' })
  const loaded = (await repository.listActionCards('deck-1'))[0]
  assert.equal(loaded.actionCard.id, created.actionCard.id)
  assert.equal(Object.hasOwn(loaded.movementFilters[0], 'label'), false)
  assert.deepEqual(await repository.listActionCards('deck-2'), [])
})

test('a failed side write rolls back the Action Card and all other side records', async () => {
  fakeIndexedDB.database.failNextWriteTo = 'combatCards'

  await assert.rejects(repository.createActionCard('deck-1', 'Striker'), /Injected failure writing combatCards/)

  const stores = fakeIndexedDB.database.stores
  assert.equal(stores.get('actionCards').records.size, 1)
  assert.equal(stores.get('movementCards').records.size, 1)
  assert.equal(stores.get('combatCards').records.size, 1)
  assert.equal(stores.get('movementFilters').records.size, 3)
  assert.equal(stores.get('deckCardLinks').records.size, 1)
})

test('saving an Action Card persists at most one combat-filter link and can clear it', async () => {
  const created = await repository.createActionCard('deck-1', 'Lancer')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const combatFilter = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  const secondCombatFilter = { ...combatFilter, id: 'target-combat-filter' }
  stores.get('ruleFilters').records.set(secondCombatFilter.id, secondCombatFilter)
  const movementFilter = { ...combatFilter, id: 'movement-filter', type: 'movement' }
  stores.get('ruleFilters').records.set(movementFilter.id, movementFilter)
  assert.ok(combatFilter)

  const saved = await repository.saveActionCard({
    ...created,
    combatFilterId: combatFilter.id,
    movementCard: { ...created.movementCard, defaultOrderNumber: 12 },
    combatCard: { ...created.combatCard, defaultOrderNumber: 7, overheat: ['Hold fire until heat drops'] },
    movementFilters: created.movementFilters.map((filter, index) => index === 0 ? {
      ...filter,
      targetFilterIds: [combatFilter.id, secondCombatFilter.id],
      condition: `Inside ${movementFilter.label}`,
      conditionInlineText: [
        { type: 'text', text: 'Inside ' },
        { type: 'filter', filterId: movementFilter.id, label: movementFilter.label, iconName: movementFilter.iconName },
      ],
    } : filter),
    movementFilterActions: {
      ...created.movementFilterActions,
      [created.movementFilters[0].id]: [movementFilter.id],
    },
  })

  assert.equal(stores.get('combatCardRuleFilterLinks').records.size, 1)
  assert.equal(stores.get('movementFilterActions').records.size, 1)
  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === saved.actionCard.id)
  assert.equal(loaded.combatFilterId, combatFilter.id)
  assert.equal(loaded.movementCard.defaultOrderNumber, 12)
  assert.equal(loaded.combatCard.defaultOrderNumber, 7)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [combatFilter.id, secondCombatFilter.id])
  assert.equal(loaded.movementFilters[0].condition, `Inside ${movementFilter.label}`)
  assert.deepEqual(loaded.movementFilters[0].conditionInlineText, [
    { type: 'text', text: 'Inside ' },
    { type: 'filter', filterId: movementFilter.id, label: movementFilter.label, iconName: movementFilter.iconName },
  ])
  assert.deepEqual(loaded.movementFilterActions[created.movementFilters[0].id], [movementFilter.id])

  await repository.saveActionCard({
    ...saved,
    combatFilterId: null,
    movementFilterActions: created.movementFilterActions,
  })

  assert.equal(stores.get('combatCardRuleFilterLinks').records.size, 0)
  assert.equal(stores.get('movementFilterActions').records.size, 0)
})

test('movement target filters reject movement filters without changing saved data', async () => {
  const created = await repository.createActionCard('deck-1', 'Target validation')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const combatFilter = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  const movementFilter = { ...combatFilter, id: 'target-movement-filter', type: 'movement' }
  stores.get('ruleFilters').records.set(movementFilter.id, movementFilter)

  await assert.rejects(repository.saveActionCard({
    ...created,
    movementFilters: created.movementFilters.map((filter, index) =>
      index === 0 ? { ...filter, targetFilterIds: [movementFilter.id] } : filter),
  }), /target filter/i)
  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === created.actionCard.id)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [])
})

test('legacy movement types are preserved when target filters are added', async () => {
  const created = await repository.createActionCard('deck-1', 'Legacy target')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const store = fakeIndexedDB.database.stores.get('movementFilters')
  const legacy = { ...store.records.get(created.movementFilters[0].id), movementType: 'J' }
  delete legacy.targetFilterIds
  store.records.set(legacy.id, legacy)

  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === created.actionCard.id)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [])
  assert.equal(loaded.movementFilters[0].movementType, 'J')
  await repository.saveActionCard(loaded)
  assert.equal(store.records.get(legacy.id).movementType, 'J')
})

test('legacy single target is retained when loading and saving', async () => {
  const created = await repository.createActionCard('deck-1', 'Legacy single target')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const combatFilter = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  const store = stores.get('movementFilters')
  const legacy = { ...store.records.get(created.movementFilters[0].id), targetFilterId: combatFilter.id }
  delete legacy.targetFilterIds
  store.records.set(legacy.id, legacy)

  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === created.actionCard.id)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [combatFilter.id])
  await repository.saveActionCard(loaded)
  assert.deepEqual(store.records.get(legacy.id).targetFilterIds, [combatFilter.id])
  assert.equal(Object.hasOwn(store.records.get(legacy.id), 'targetFilterId'), false)
})

test('switching cards protects drafts and restores a saved workspace after reopening', async () => {
  const draft = await repository.createActionCard('deck-2', 'Striker')
  const otherDeckCard = (await repository.listActionCards('deck-1'))[0]
  await assert.rejects(repository.createActionCard('deck-2', 'Another'), /save.*deck/i)
  await assert.rejects(repository.selectWorkspaceActionCard('deck-2', otherDeckCard.actionCard.id), /save.*deck/i)
  await repository.addWorkspaceActionCardToDeck('deck-2', draft.actionCard.id)
  await assert.rejects(repository.selectWorkspaceActionCard('deck-2', otherDeckCard.actionCard.id), /not in this deck/i)
  const second = await repository.createActionCard('deck-2', 'Striker')
  await repository.addWorkspaceActionCardToDeck('deck-2', second.actionCard.id)
  await repository.selectWorkspaceActionCard('deck-2', draft.actionCard.id)
  assert.equal((await repository.getWorkspaceActionCard('deck-2')).actionCard.id, draft.actionCard.id)
  assert.equal((await repository.listActionCards('deck-2')).length, 2)
})

test('a failed deck save leaves the draft available for retry without adding a link', async () => {
  const draft = await repository.createActionCard('deck-3', 'Scout')
  fakeIndexedDB.database.failNextWriteTo = 'deckCardLinks'
  await assert.rejects(repository.addWorkspaceActionCardToDeck('deck-3', draft.actionCard.id), /Injected failure/)
  assert.deepEqual(await repository.listActionCards('deck-3'), [])
  assert.equal((await repository.getWorkspaceActionCard('deck-3')).actionCard.id, draft.actionCard.id)
  await repository.addWorkspaceActionCardToDeck('deck-3', draft.actionCard.id)
  assert.equal((await repository.listActionCards('deck-3')).length, 1)
})

test('legacy decks without an Action Card workspace open their first linked card', async () => {
  const decks = fakeIndexedDB.database.stores.get('decks').records
  const deck = decks.get('deck-3')
  delete deck.workspaceActionCardId
  assert.equal((await repository.getWorkspaceActionCard('deck-3')).actionCard.id, (await repository.listActionCards('deck-3'))[0].actionCard.id)
})
