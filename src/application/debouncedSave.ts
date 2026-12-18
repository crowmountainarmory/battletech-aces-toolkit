export function createDebouncedSave<T>(
  save: (snapshot: T) => Promise<void>,
  onError: (error: unknown) => void,
) {
  let pending: { snapshot: T } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let queued = 0
  let queue = Promise.resolve()

  function enqueue(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    if (!pending) return
    const { snapshot } = pending
    pending = null
    queued++
    queue = queue.then(async () => {
      try {
        await save(snapshot)
      } catch (error) {
        onError(error)
      } finally {
        queued--
      }
    })
  }

  function schedule(snapshot: T): void {
    pending = { snapshot }
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(enqueue, 250)
  }

  async function flush(): Promise<void> {
    do {
      enqueue()
      await queue
    } while (pending || queued)
  }

  return { schedule, flush, hasPending: () => pending !== null || queued > 0 }
}
