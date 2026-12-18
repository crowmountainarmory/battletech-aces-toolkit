import { objectStoreNames, openToolkitDatabase } from '../database'
import type { UploadedPortrait } from '../dto/portrait'

export async function listUploadedPortraits(): Promise<UploadedPortrait[]> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(objectStoreNames.portraits, 'readonly')
    const request = transaction.objectStore(objectStoreNames.portraits).getAll() as IDBRequest<UploadedPortrait[]>
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Unable to load uploaded portraits.'))
    })
  } finally {
    database.close()
  }
}

export async function getUploadedPortrait(id: string): Promise<UploadedPortrait | undefined> {
  const database = await openToolkitDatabase()
  try {
    const transaction = database.transaction(objectStoreNames.portraits, 'readonly')
    const request = transaction.objectStore(objectStoreNames.portraits).get(id) as IDBRequest<UploadedPortrait | undefined>
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Unable to load the portrait.'))
    })
  } finally {
    database.close()
  }
}
