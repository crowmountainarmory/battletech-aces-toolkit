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
    this.storeNames = new Set(Array.isArray(storeNames) ? storeNames : [storeNames])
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
    queueMicrotask(() => {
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
    })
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
  }

  get(key) {
    return this.transaction.request(() => {
      const writes = this.transaction.writes.get(this.store.name)
      if (writes?.has(key)) return writes.get(key)
      return this.store.records.get(key)
    }, this.store.name)
  }

  getAll() {
    return this.transaction.request(() => this.transaction.records(this.store), this.store.name)
  }

  add(record) {
    return this.transaction.request(() => {
      const key = record[this.store.keyPath]
      if (this.transaction.records(this.store).some((item) => item[this.store.keyPath] === key)) {
        throw new Error('Duplicate key.')
      }
      this.transaction.write(this.store, key, structuredClone(record))
      return key
    }, this.store.name, true)
  }

  put(record) {
    return this.transaction.request(() => {
      const key = record[this.store.keyPath]
      this.transaction.write(this.store, key, structuredClone(record))
      return key
    }, this.store.name, true)
  }

  index(name) {
    const keyPath = this.store.indexes.get(name)
    if (!keyPath) throw new Error(`Unknown index: ${name}`)
    return {
      get: (key) => this.transaction.request(
        () => this.transaction.records(this.store).find((record) => record[keyPath] === key),
        this.store.name,
      ),
    }
  }
}

class FakeDatabase {
  constructor(name) {
    this.name = name
    this.version = 0
    this.stores = new Map()
    this.objectStoreNames = {
      contains: (storeName) => this.stores.has(storeName),
    }
    this.upgradeTransaction = new FakeUpgradeTransaction(this)
    this.failNextWriteTo = null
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

function createFakeIndexedDb() {
  const databases = new Map()
  return {
    databases,
    open(name, version) {
      const request = new FakeRequest()
      queueMicrotask(() => {
        let database = databases.get(name)
        const oldVersion = database?.version ?? 0
        if (!database) {
          database = new FakeDatabase(name)
          databases.set(name, database)
        }
        request.result = database
        if (oldVersion < version) {
          database.version = version
          request.transaction = database.upgradeTransaction
          request.onupgradeneeded?.({ oldVersion, newVersion: version })
        }
        request.onsuccess?.()
      })
      return request
    },
  }
}

let vite
let deckRepository
let commanderRepository
let commandersModule
let fakeDb

before(async () => {
  fakeDb = createFakeIndexedDb()
  globalThis.indexedDB = fakeDb
  vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  deckRepository = await vite.ssrLoadModule('/src/infrastructure/indexeddb/repositories/deckRepository.ts')
  commanderRepository = await vite.ssrLoadModule('/src/infrastructure/indexeddb/repositories/commanderRepository.ts')
  commandersModule = await vite.ssrLoadModule('/src/application/commanders.ts')
})

after(async () => {
  await vite?.close()
})

test('renames a deck without losing its workspace and rejects invalid names', async () => {
  const deck = await deckRepository.createDeck({ name: 'Original' })
  const card = await commanderRepository.getOrCreateDeckCommander(deck.id)
  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, card.commander.id)

  await deckRepository.updateDeckName(deck.id, '  New   Name  ')
  const renamed = await deckRepository.openDeck(deck.id)
  assert.equal(renamed.name, 'New Name')
  assert.deepEqual(renamed.commanderCardIds, [card.commander.id])
  assert.equal(renamed.workspaceCommanderCardId, card.commander.id)
  assert.equal((await deckRepository.listDecks()).find(item => item.id === deck.id).name, 'New Name')

  await assert.rejects(deckRepository.updateDeckName(deck.id, '  '), /name is required/i)
  await assert.rejects(deckRepository.updateDeckName('missing', 'Name'), /not found/i)
  fakeDb.databases.get('battletech-aces-toolkit').failNextWriteTo = 'decks'
  await assert.rejects(deckRepository.updateDeckName(deck.id, 'Failed'), /injected failure/i)
  assert.equal((await deckRepository.openDeck(deck.id)).name, 'New Name')
})

test('nextCommanderMode increments alphabetical letters and wraps Z to A', () => {
  assert.equal(commandersModule.nextCommanderMode('A'), 'B')
  assert.equal(commandersModule.nextCommanderMode('B'), 'C')
  assert.equal(commandersModule.nextCommanderMode('Y'), 'Z')
  assert.equal(commandersModule.nextCommanderMode('Z'), 'A')
  assert.equal(commandersModule.nextCommanderMode('b'), 'c')
  assert.equal(commandersModule.nextCommanderMode('z'), 'a')
  assert.equal(commandersModule.nextCommanderMode(''), 'A')
  assert.equal(commandersModule.nextCommanderMode('1'), 'A')
})

test('changeWorkspaceCommander without an id copies portrait, name, faction and increments mode letter', async () => {
  const deck = await deckRepository.createDeck({ name: 'Alpha Strike' })
  const first = await commanderRepository.getOrCreateDeckCommander(deck.id)

  const portrait = {
    source: 'bundled',
    id: 'pilot-01',
    crop: { x: 10, y: 20, width: 100, height: 140, imageWidth: 200, imageHeight: 280 },
  }
  await commanderRepository.saveDeckCommander({
    commander: { ...first.commander, name: 'Natasha Kerensky', faction: 'Wolf Dragoons', portrait },
    mode: { ...first.mode, mode: 'B', orders: ['Advance', 'Focus Fire'] },
  })
  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, first.commander.id)

  const second = await commanderRepository.changeWorkspaceCommander(deck.id)
  assert.notEqual(second.commander.id, first.commander.id)
  assert.equal(second.commander.name, 'Natasha Kerensky')
  assert.equal(second.commander.faction, 'Wolf Dragoons')
  assert.deepEqual(second.commander.portrait, portrait)
  assert.notEqual(second.commander.portrait, portrait)
  assert.notEqual(second.commander.portrait?.crop, portrait.crop)
  assert.equal(second.mode.mode, 'C')
  assert.deepEqual(second.mode.orders, [])

  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, second.commander.id)
  const third = await commanderRepository.changeWorkspaceCommander(deck.id)
  assert.equal(third.commander.name, 'Natasha Kerensky')
  assert.equal(third.commander.faction, 'Wolf Dragoons')
  assert.deepEqual(third.commander.portrait, portrait)
  assert.equal(third.mode.mode, 'D')
})

test('changeWorkspaceCommander copies from the currently active workspace commander when switching back to an earlier card', async () => {
  const deck = await deckRepository.createDeck({ name: 'Beta Strike' })
  const first = await commanderRepository.getOrCreateDeckCommander(deck.id)
  await commanderRepository.saveDeckCommander({
    commander: { ...first.commander, name: 'Grayson Carlyle', faction: 'Gray Death Legion' },
    mode: { ...first.mode, mode: 'A' },
  })
  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, first.commander.id)

  const second = await commanderRepository.changeWorkspaceCommander(deck.id)
  assert.equal(second.mode.mode, 'B')
  await commanderRepository.saveDeckCommander({
    commander: { ...second.commander, name: 'Lori Kalmar', faction: 'Gray Death Legion' },
    mode: { ...second.mode, mode: 'Z' },
  })
  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, second.commander.id)

  const fromSecond = await commanderRepository.changeWorkspaceCommander(deck.id)
  assert.equal(fromSecond.commander.name, 'Lori Kalmar')
  assert.equal(fromSecond.mode.mode, 'A')

  await commanderRepository.addWorkspaceCommanderToDeck(deck.id, fromSecond.commander.id)
  const backToFirst = await commanderRepository.changeWorkspaceCommander(deck.id, first.commander.id)
  assert.equal(backToFirst.commander.id, first.commander.id)
  assert.equal(backToFirst.mode.mode, 'A')

  const afterFirst = await commanderRepository.changeWorkspaceCommander(deck.id)
  assert.equal(afterFirst.commander.name, 'Grayson Carlyle')
  assert.equal(afterFirst.commander.faction, 'Gray Death Legion')
  assert.equal(afterFirst.commander.portrait, undefined)
  assert.equal(afterFirst.mode.mode, 'B')
})
