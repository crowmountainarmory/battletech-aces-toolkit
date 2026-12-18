import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let createDebouncedSave

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ createDebouncedSave } = await server.ssrLoadModule('/src/application/debouncedSave.ts'))
})

after(async () => {
  await server?.close()
})

test('coalesces edits until 250ms after the last edit', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const saved = []
  const queue = createDebouncedSave(async value => { saved.push(value) }, assert.fail)
  queue.schedule('first')
  t.mock.timers.tick(200)
  queue.schedule('latest')
  t.mock.timers.tick(249)
  await Promise.resolve()
  assert.deepEqual(saved, [])
  assert.equal(queue.hasPending(), true)
  t.mock.timers.tick(1)
  await queue.flush()
  assert.deepEqual(saved, ['latest'])
  assert.equal(queue.hasPending(), false)
})

test('flush waits for in-flight and newly pending saves and reports failures', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const saved = []
  const errors = []
  let release
  const queue = createDebouncedSave(async value => {
    saved.push(value)
    if (value === 'first') await new Promise(resolve => { release = resolve })
    if (value === 'failed') throw new Error('Storage unavailable')
  }, error => errors.push(error.message))
  queue.schedule('first')
  t.mock.timers.tick(250)
  await Promise.resolve()
  queue.schedule('latest')
  const done = queue.flush()
  assert.equal(queue.hasPending(), true)
  release()
  await done
  assert.deepEqual(saved, ['first', 'latest'])
  assert.equal(queue.hasPending(), false)
  queue.schedule('failed')
  await queue.flush()
  assert.deepEqual(errors, ['Storage unavailable'])
  queue.schedule('retry')
  await queue.flush()
  assert.deepEqual(saved, ['first', 'latest', 'failed', 'retry'])
})
