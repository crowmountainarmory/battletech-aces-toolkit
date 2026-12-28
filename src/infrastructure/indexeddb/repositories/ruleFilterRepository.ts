import type { RuleFilterDto, RuleFilterType } from '../dto/card'
import { openToolkitDatabase, objectStoreNames } from '../database'
import { createCustomFilter } from '../../../application/customMovementFilters'

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export async function listAllRuleFilters(): Promise<RuleFilterDto[]> {
  const database = await openToolkitDatabase()

  try {
    const transaction = database.transaction(objectStoreNames.ruleFilters, 'readonly')
    const store = transaction.objectStore(objectStoreNames.ruleFilters)
    const filters = await requestToPromise(store.getAll() as IDBRequest<RuleFilterDto[]>)

    return filters
  } finally {
    database.close()
  }
}

export async function listRuleFiltersByType(type: RuleFilterType): Promise<RuleFilterDto[]> {
  const database = await openToolkitDatabase()

  try {
    const transaction = database.transaction(objectStoreNames.ruleFilters, 'readonly')
    const store = transaction.objectStore(objectStoreNames.ruleFilters)
    const index = store.index('type')
    const filters = await requestToPromise(index.getAll(type) as IDBRequest<RuleFilterDto[]>)

    return filters
  } finally {
    database.close()
  }
}

export async function saveCustomFilter(filter: RuleFilterDto): Promise<void> {
  if (!filter.customParts) throw new Error('Only custom filters can be saved here.')
  const record = createCustomFilter(filter.type, filter.label, filter.customParts, filter.id, filter.createdAt, filter.group)
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(objectStoreNames.ruleFilters, 'readwrite')
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error ?? new Error('Unable to save the custom filter.'))
    })
    transaction.objectStore(objectStoreNames.ruleFilters).add(record)
    await finished
  } finally {
    database.close()
  }
}
