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
    const indexValue = (record) => Array.isArray(keyPath)
      ? keyPath.map((key) => record[key])
      : record[keyPath]
    return {
      getAll: (value) => this.transaction.request(
        () => this.transaction.records(this.store).filter((record) => {
          return value === undefined || JSON.stringify(indexValue(record)) === JSON.stringify(value)
        }),
        this.name,
      ),
      get: (value) => this.transaction.request(
        () => this.transaction.records(this.store).find((record) =>
          JSON.stringify(indexValue(record)) === JSON.stringify(value)),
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
    return new FakeTransaction(this, typeof storeNames === 'string' ? [storeNames] : storeNames)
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
let filterRepository
let orderRepository
let createCustomMovementFilter
let createCustomFilter

before(async () => {
  fakeIndexedDB = new FakeIndexedDB()
  globalThis.indexedDB = fakeIndexedDB
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  repository = await server.ssrLoadModule('/src/infrastructure/indexeddb/repositories/actionCardRepository.ts')
  filterRepository = await server.ssrLoadModule('/src/infrastructure/indexeddb/repositories/ruleFilterRepository.ts')
  orderRepository = await server.ssrLoadModule('/src/infrastructure/indexeddb/repositories/orderCardRepository.ts')
  ;({ createCustomMovementFilter, createCustomFilter } = await server.ssrLoadModule('/src/application/customMovementFilters.ts'))
  databaseModule = await server.ssrLoadModule('/src/infrastructure/indexeddb/database.ts')
  const database = await databaseModule.openToolkitDatabase()
  database.close()
  fakeIndexedDB.database.stores.get('decks').records.set('deck-1', { id: 'deck-1' })
  fakeIndexedDB.database.stores.get('decks').records.set('deck-2', { id: 'deck-2' })
  fakeIndexedDB.database.stores.get('decks').records.set('deck-3', { id: 'deck-3' })
  fakeIndexedDB.database.stores.get('decks').records.set('custom-deck', { id: 'custom-deck' })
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

test('saving an Action Card persists up to five ordered combat filters and can clear them', async () => {
  const created = await repository.createActionCard('deck-1', 'Lancer')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const combatFilter = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  const extraCombatFilters = [2, 3, 4, 5, 6].map((number) => ({ ...combatFilter, id: `combat-filter-${number}` }))
  for (const extra of extraCombatFilters) stores.get('ruleFilters').records.set(extra.id, extra)
  const movementFilter = { ...combatFilter, id: 'movement-filter', type: 'movement' }
  stores.get('ruleFilters').records.set(movementFilter.id, movementFilter)
  assert.ok(combatFilter)

  const saved = await repository.saveActionCard({
    ...created,
    combatFilterIds: [extraCombatFilters[1].id, combatFilter.id, ...extraCombatFilters.slice(2, 4).map((extra) => extra.id), extraCombatFilters[0].id],
    movementCard: { ...created.movementCard, defaultOrderNumber: 12 },
    combatCard: { ...created.combatCard, defaultOrderNumber: 7, overheat: ['Hold fire until heat drops'] },
    movementFilters: created.movementFilters.map((filter, index) => index === 0 ? {
      ...filter,
      targetFilterIds: [combatFilter.id, extraCombatFilters[0].id],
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

  const expectedCombatFilterIds = [extraCombatFilters[1].id, combatFilter.id, extraCombatFilters[2].id, extraCombatFilters[3].id, extraCombatFilters[0].id]
  assert.equal(stores.get('combatCardRuleFilterLinks').records.size, 5)
  assert.equal(stores.get('movementFilterActions').records.size, 1)
  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === saved.actionCard.id)
  assert.deepEqual(loaded.combatFilterIds, expectedCombatFilterIds)
  assert.equal(loaded.movementCard.defaultOrderNumber, 12)
  assert.equal(loaded.combatCard.defaultOrderNumber, 7)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [combatFilter.id, extraCombatFilters[0].id])
  assert.equal(loaded.movementFilters[0].condition, `Inside ${movementFilter.label}`)
  assert.deepEqual(loaded.movementFilters[0].conditionInlineText, [
    { type: 'text', text: 'Inside ' },
    { type: 'filter', filterId: movementFilter.id, label: movementFilter.label, iconName: movementFilter.iconName },
  ])
  assert.deepEqual(loaded.movementFilterActions[created.movementFilters[0].id], [movementFilter.id])

  await repository.saveActionCard({
    ...saved,
    combatFilterIds: [],
    movementFilterActions: created.movementFilterActions,
  })

  assert.equal(stores.get('combatCardRuleFilterLinks').records.size, 0)
  assert.equal(stores.get('movementFilterActions').records.size, 0)

  await assert.rejects(repository.saveActionCard({
    ...saved,
    combatFilterIds: [combatFilter.id, ...extraCombatFilters.map((extra) => extra.id)],
  }), /at most five/i)
  assert.equal(stores.get('combatCardRuleFilterLinks').records.size, 0)
  await assert.rejects(repository.saveActionCard({ ...saved, combatFilterIds: [movementFilter.id] }), /combat filter/i)
  await assert.rejects(repository.saveActionCard({ ...saved, combatFilterIds: [combatFilter.id, combatFilter.id] }), /unique/i)
})

test('upgrading from the one-link combat index allows several ordered links per combat card', async () => {
  const { allowMultipleCombatFilterLinks } = databaseModule
  const calls = []
  const store = (unique) => ({
    indexNames: { contains: (name) => name === 'combatCardId' },
    index: () => ({ unique }),
    deleteIndex: (name) => calls.push(['delete', name]),
    createIndex: (name, keyPath, options) => calls.push(['create', name, keyPath, options]),
  })
  allowMultipleCombatFilterLinks(store(true))
  assert.deepEqual(calls, [['delete', 'combatCardId'], ['create', 'combatCardId', 'combatCardId', { unique: false }]])
  calls.length = 0
  allowMultipleCombatFilterLinks(store(false))
  assert.deepEqual(calls, [])
})

test('a saved combat card keeps its legacy single filter link when loaded', async () => {
  const created = await repository.createActionCard('deck-1', 'Legacy combat')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const combatFilter = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  stores.get('combatCardRuleFilterLinks').records.set('legacy-link', {
    id: 'legacy-link', combatCardId: created.combatCard.id, ruleFilterId: combatFilter.id,
    filterGroup: 'target', sortOrder: 0, createdAt: 'then', updatedAt: 'then',
  })

  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === created.actionCard.id)
  assert.deepEqual(loaded.combatFilterIds, [combatFilter.id])
  stores.get('combatCardRuleFilterLinks').records.delete('legacy-link')
})

test('Order Cards persist per deck, select a workspace card, and validate movement filter references', async () => {
  const first = await orderRepository.createOrderCard('deck-1')
  const second = await orderRepository.createOrderCard('deck-1')
  const stores = fakeIndexedDB.database.stores
  assert.equal(first.orderNumber, 1)
  assert.equal(second.orderNumber, 2)
  assert.equal(stores.get('orderCards').records.size, 2)
  assert.deepEqual((await orderRepository.listOrderCards('deck-1')).map((card) => card.id), [first.id, second.id])

  await orderRepository.selectWorkspaceOrderCard('deck-1', first.id)
  assert.equal((await orderRepository.getWorkspaceOrderCard('deck-1')).id, first.id)

  const movement = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'movement')
  const combat = [...stores.get('ruleFilters').records.values()].find((filter) => filter.type === 'combat')
  assert.ok(movement)
  assert.ok(combat)
  const saved = await orderRepository.saveOrderCard({
    ...first,
    orderNumber: 7,
    name: 'Advance',
    phase: 'movement',
    flavorText: 'Move when clear.',
    filters: [{ ...first.filters[0], movementFilterIds: [movement.id] }],
  })
  assert.equal(saved.name, 'Advance')
  assert.deepEqual(saved.filters[0].targetFilterIds, [])
  assert.deepEqual((await orderRepository.listOrderCards('deck-1')).map((card) => card.orderNumber), [2, 7])
  await assert.rejects(orderRepository.saveOrderCard({ ...second, orderNumber: 7 }), /already used/i)
  const withCombatAction = await orderRepository.saveOrderCard({
    ...saved,
    phase: 'combat',
    filters: [{ ...saved.filters[0], movementFilterIds: [combat.id] }],
  })
  assert.deepEqual(withCombatAction.filters[0].movementFilterIds, [combat.id])
  assert.deepEqual((await orderRepository.listOrderCards('deck-1')).find((card) => card.id === first.id).filters[0].movementFilterIds, [combat.id])
  const changedPhase = await orderRepository.saveOrderCard({ ...withCombatAction, phase: 'movement' })
  assert.deepEqual(changedPhase.filters[0].movementFilterIds, [combat.id])
  await assert.rejects(orderRepository.saveOrderCard({
    ...saved, filters: [{ ...saved.filters[0], movementFilterIds: ['missing-filter'] }],
  }), /filter.*unavailable/i)
  const withCombatTarget = await orderRepository.saveOrderCard({
    ...saved,
    filters: [{ ...saved.filters[0], targetFilterIds: [movement.id, combat.id] }],
  })
  assert.deepEqual(withCombatTarget.filters[0].targetFilterIds, [movement.id, combat.id])
  assert.deepEqual((await orderRepository.listOrderCards('deck-1')).find((card) => card.id === first.id).filters[0].targetFilterIds, [movement.id, combat.id])
  await assert.rejects(orderRepository.saveOrderCard({
    ...saved, filters: [{ ...saved.filters[0], targetFilterIds: ['missing-filter'] }],
  }), /filter.*unavailable/i)
  assert.deepEqual((await orderRepository.listOrderCards('deck-1')).map((card) => card.orderNumber), [2, 7])
})

test('Action Cards reorder within a role and removal preserves or replaces the workspace', async () => {
  const deckId = 'action-tray-deck'
  fakeIndexedDB.database.stores.get('decks').records.set(deckId, { id: deckId })
  const first = await repository.createActionCard(deckId, 'Brawler')
  await repository.addWorkspaceActionCardToDeck(deckId, first.actionCard.id)
  const otherRole = await repository.createActionCard(deckId, 'Striker')
  await repository.addWorkspaceActionCardToDeck(deckId, otherRole.actionCard.id)
  const second = await repository.createActionCard(deckId, ' brawler ')
  await repository.addWorkspaceActionCardToDeck(deckId, second.actionCard.id)

  await repository.moveDeckActionCard(deckId, second.actionCard.id, -1)
  assert.deepEqual((await repository.listActionCards(deckId)).map((card) => card.actionCard.id),
    [second.actionCard.id, otherRole.actionCard.id, first.actionCard.id])
  await assert.rejects(repository.moveDeckActionCard(deckId, second.actionCard.id, -1), /position changed/i)

  const draft = await repository.createActionCard(deckId, 'Draft')
  await repository.removeDeckActionCard(deckId, first.actionCard.id)
  assert.equal((await repository.getWorkspaceActionCard(deckId)).actionCard.id, draft.actionCard.id)
  await repository.addWorkspaceActionCardToDeck(deckId, draft.actionCard.id)
  await repository.removeDeckActionCard(deckId, draft.actionCard.id)
  assert.equal((await repository.getWorkspaceActionCard(deckId)).actionCard.id, otherRole.actionCard.id)
  await repository.removeDeckActionCard(deckId, second.actionCard.id)
  await repository.removeDeckActionCard(deckId, otherRole.actionCard.id)
  assert.equal(await repository.getWorkspaceActionCard(deckId), null)
  await assert.rejects(repository.removeDeckActionCard(deckId, otherRole.actionCard.id), /no longer in this deck/i)
})

test('Order Card tray ordering persists independently of numbers and removal updates the workspace', async () => {
  const deckId = 'order-tray-deck'
  fakeIndexedDB.database.stores.get('decks').records.set(deckId, { id: deckId })
  const first = await orderRepository.createOrderCard(deckId)
  const second = await orderRepository.createOrderCard(deckId)
  const third = await orderRepository.createOrderCard(deckId)
  await orderRepository.moveDeckOrderCard(deckId, third.id, -1)
  assert.deepEqual((await orderRepository.listOrderCards(deckId)).map((card) => card.id), [first.id, third.id, second.id])
  await orderRepository.saveOrderCard({ ...first, orderNumber: 8 })
  assert.deepEqual((await orderRepository.listOrderCards(deckId)).map((card) => card.orderNumber), [8, 3, 2])
  const fourth = await orderRepository.createOrderCard(deckId)
  await orderRepository.saveOrderCard({ ...fourth, orderNumber: 0 })
  assert.deepEqual((await orderRepository.listOrderCards(deckId)).map((card) => card.orderNumber), [8, 3, 2, 0])
  await orderRepository.selectWorkspaceOrderCard(deckId, third.id)
  await orderRepository.removeDeckOrderCard(deckId, third.id)
  assert.equal((await orderRepository.getWorkspaceOrderCard(deckId)).id, second.id)
  await orderRepository.removeDeckOrderCard(deckId, first.id)
  await orderRepository.removeDeckOrderCard(deckId, second.id)
  await orderRepository.removeDeckOrderCard(deckId, fourth.id)
  assert.equal(await orderRepository.getWorkspaceOrderCard(deckId), null)
  await assert.rejects(orderRepository.removeDeckOrderCard(deckId, second.id), /no longer in this deck/i)
})

test('failed tray mutations leave membership and order unchanged', async () => {
  const deckId = 'tray-rollback-deck'
  fakeIndexedDB.database.stores.get('decks').records.set(deckId, { id: deckId })
  const first = await repository.createActionCard(deckId, 'Brawler')
  await repository.addWorkspaceActionCardToDeck(deckId, first.actionCard.id)
  const second = await repository.createActionCard(deckId, 'Brawler')
  await repository.addWorkspaceActionCardToDeck(deckId, second.actionCard.id)
  fakeIndexedDB.database.failNextWriteTo = 'decks'
  await assert.rejects(repository.moveDeckActionCard(deckId, second.actionCard.id, -1), /Injected failure/)
  assert.deepEqual((await repository.listActionCards(deckId)).map((card) => card.actionCard.id), [first.actionCard.id, second.actionCard.id])

  const order = await orderRepository.createOrderCard(deckId)
  fakeIndexedDB.database.failNextWriteTo = 'decks'
  await assert.rejects(orderRepository.removeDeckOrderCard(deckId, order.id), /Injected failure/)
  assert.equal((await orderRepository.listOrderCards(deckId))[0].id, order.id)
  assert.equal((await orderRepository.getWorkspaceOrderCard(deckId)).id, order.id)
})

test('movement target filters reject new movement filters without changing saved data', async () => {
  const created = await repository.createActionCard('deck-1', 'Target validation')
  await repository.addWorkspaceActionCardToDeck('deck-1', created.actionCard.id)
  const stores = fakeIndexedDB.database.stores
  const movementFilter = { id: 'rejected-target', type: 'movement', key: 'rejected-target' }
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
  const movementFilter = { id: 'legacy-target', type: 'movement', key: 'legacy-target' }
  stores.get('ruleFilters').records.set(movementFilter.id, movementFilter)
  const store = stores.get('movementFilters')
  const legacy = { ...store.records.get(created.movementFilters[0].id), targetFilterId: movementFilter.id }
  delete legacy.targetFilterIds
  store.records.set(legacy.id, legacy)

  const loaded = (await repository.listActionCards('deck-1')).find((card) => card.actionCard.id === created.actionCard.id)
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [movementFilter.id])
  await repository.saveActionCard(loaded)
  assert.deepEqual(store.records.get(legacy.id).targetFilterIds, [movementFilter.id])
  assert.equal(Object.hasOwn(store.records.get(legacy.id), 'targetFilterId'), false)
  await assert.rejects(repository.saveActionCard({
    ...loaded,
    movementFilters: loaded.movementFilters.map((filter, index) =>
      index === 1 ? { ...filter, targetFilterIds: [movementFilter.id] } : filter),
  }), /target filter/i)
  assert.deepEqual(store.records.get(legacy.id).targetFilterIds, [movementFilter.id])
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

test('custom filters persist and are used only by type-matching action groups', async () => {
  const parts = [{ prefix: 'Near ', iconName: 'in_range', postfix: ' target' }, { prefix: ' and ', iconName: 'target', postfix: '' }]
  const filter = createCustomMovementFilter('Custom range', parts, 'custom-filter', '2026-01-01')
  const textFilter = createCustomMovementFilter('Custom text', [{ prefix: 'Stay behind cover', iconName: null, postfix: '' }], 'text-filter', '2026-01-01')
  const combatFilter = createCustomFilter('combat', 'Custom combat', [{ prefix: 'Closest to ', iconName: 'target', postfix: '' }], 'combat-filter', '2026-01-01')
  const combatTextFilter = createCustomFilter('combat', 'Combat text', [{ prefix: 'Hit the rear arc', iconName: null, postfix: '' }], 'combat-text-filter', '2026-01-01')
  for (const saved of [filter, textFilter, combatFilter, combatTextFilter]) await filterRepository.saveCustomFilter(saved)
  const stored = await filterRepository.listAllRuleFilters()
  for (const saved of [filter, textFilter, combatFilter, combatTextFilter]) {
    assert.deepEqual(stored.find((item) => item.id === saved.id), saved)
  }
  assert.deepEqual(stored.find((item) => item.id === combatFilter.id).type, 'combat')
  const card = await repository.createActionCard('custom-deck', 'Custom role')
  card.movementFilterActions[card.movementFilters[0].id] = [filter.id]
  card.movementFilters[0].targetFilterIds = [combatFilter.id, combatTextFilter.id]
  card.combatFilterIds = [combatTextFilter.id, combatFilter.id]
  await repository.saveActionCard(card)
  const loaded = await repository.getWorkspaceActionCard('custom-deck')
  assert.deepEqual(loaded.movementFilterActions[card.movementFilters[0].id], [filter.id])
  assert.deepEqual(loaded.movementFilters[0].targetFilterIds, [combatFilter.id, combatTextFilter.id])
  assert.deepEqual(loaded.combatFilterIds, [combatTextFilter.id, combatFilter.id])

  card.combatFilterIds = [filter.id]
  await assert.rejects(repository.saveActionCard(card), /combat/i)
  card.combatFilterIds = [combatFilter.id]
  card.movementFilterActions[card.movementFilters[0].id] = [combatFilter.id]
  await assert.rejects(repository.saveActionCard(card), /movement/i)
  await assert.rejects(filterRepository.saveCustomFilter({ ...filter, customParts: undefined }), /custom/i)
  await assert.rejects(filterRepository.saveCustomFilter({ ...filter, type: 'other' }), /movement or combat/i)
  fakeIndexedDB.database.failNextWriteTo = 'ruleFilters'
  await assert.rejects(filterRepository.saveCustomFilter(createCustomMovementFilter('Failure', parts, 'failure')), /Injected failure/)
  assert.equal((await filterRepository.listAllRuleFilters()).some((item) => item.id === 'failure'), false)
})
