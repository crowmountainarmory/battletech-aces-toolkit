import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let calculatePortraitCrop
let validatePortraitFile
let bundledPortraits
let panPortraitCrop
let zoomPortraitCrop

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ calculatePortraitCrop, validatePortraitFile, bundledPortraits, panPortraitCrop, zoomPortraitCrop } = await server.ssrLoadModule('/src/application/portraits.ts'))
})

after(async () => { await server?.close() })

test('portrait crop fills the requested aspect and stays inside the source at any position', () => {
  assert.deepEqual(calculatePortraitCrop(1200, 800, 0.5, 1, 0.5, 0.5), {
    x: 400, y: 0, width: 400, height: 800, imageWidth: 1200, imageHeight: 800,
  })

  const crop = calculatePortraitCrop(800, 1200, 2, 2, 1, 1)
  assert.equal(crop.width / crop.height, 2)
  assert.equal(crop.x + crop.width, 800)
  assert.equal(crop.y + crop.height, 1200)
  assert.throws(() => calculatePortraitCrop(100, 100, 0, 1, 0.5, 0.5), /invalid/i)
  assert.throws(() => calculatePortraitCrop(100, 100, 1, 1, 1.1, 0), /invalid/i)
})

test('panning follows image movement and clamps to the source edges', () => {
  const crop = calculatePortraitCrop(1000, 800, 1, 2, 0.5, 0.5)
  assert.deepEqual(panPortraitCrop(crop, 100, -100), { horizontal: 1 / 3, vertical: 0.75 })
  assert.deepEqual(panPortraitCrop(crop, 10000, -10000), { horizontal: 0, vertical: 1 })
  assert.deepEqual(panPortraitCrop(calculatePortraitCrop(800, 800, 1, 1, 0.5, 0.5), 10, 10), { horizontal: 0.5, vertical: 0.5 })
})

test('zoom retains the crop center unless the image edge prevents it', () => {
  const crop = calculatePortraitCrop(1000, 800, 1, 2, 0.25, 0.75)
  const position = zoomPortraitCrop(crop, 1, 4)
  const zoomed = calculatePortraitCrop(1000, 800, 1, 4, position.horizontal, position.vertical)
  assert.equal(zoomed.x + zoomed.width / 2, crop.x + crop.width / 2)
  assert.equal(zoomed.y + zoomed.height / 2, crop.y + crop.height / 2)
  const edge = calculatePortraitCrop(1000, 800, 1, 4, 0, 0)
  assert.deepEqual(zoomPortraitCrop(edge, 1, 1), { horizontal: 0, vertical: 0.5 })
})

test('portrait uploads reject unsupported, empty, and oversized files', () => {
  assert.doesNotThrow(() => validatePortraitFile({ type: 'image/png', size: 1024 }))
  assert.throws(() => validatePortraitFile({ type: 'image/svg+xml', size: 1024 }), /JPEG, PNG, or WebP/)
  assert.throws(() => validatePortraitFile({ type: 'image/png', size: 0 }), /20 MB/)
  assert.throws(() => validatePortraitFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 + 1 }), /20 MB/)
})

test('bundled portrait identifiers are stable and organized by directory', () => {
  assert.equal(bundledPortraits.filter(item => item.group === 'Female').length, 21)
  assert.equal(bundledPortraits.filter(item => item.group === 'Male').length, 19)
  assert.equal(new Set(bundledPortraits.map(item => item.id)).size, bundledPortraits.length)
  assert.ok(bundledPortraits.some(item => item.id === 'Female/BattlefieldPilot'))
})
