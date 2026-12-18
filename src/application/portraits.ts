import type { PortraitCrop } from '../infrastructure/indexeddb/dto/card'

const portraitFiles = import.meta.glob<string>('../assets/pilot_portraits/{Female,Male}/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})

export interface BundledPortrait {
  id: string
  group: 'Female' | 'Male'
  label: string
  url: string
}

export const bundledPortraits: BundledPortrait[] = Object.entries(portraitFiles).map(([path, url]) => {
  const match = /\/(Female|Male)\/([^/]+)\.png$/.exec(path)
  if (!match || !match[1] || !match[2]) throw new Error(`Invalid portrait path: ${path}`)
  const group: BundledPortrait['group'] = match[1] === 'Female' ? 'Female' : 'Male'
  return {
    id: `${group}/${match[2]}`,
    group,
    label: match[2].replace(/([a-z])([A-Z])/g, '$1 $2'),
    url,
  }
}).sort((a, b) => a.label.localeCompare(b.label))

export function calculatePortraitCrop(
  imageWidth: number, imageHeight: number, aspect: number, zoom: number, horizontal: number, vertical: number,
): PortraitCrop {
  if (![imageWidth, imageHeight, aspect, zoom, horizontal, vertical].every(Number.isFinite)
    || imageWidth <= 0 || imageHeight <= 0 || aspect <= 0 || zoom < 1
    || horizontal < 0 || horizontal > 1 || vertical < 0 || vertical > 1) {
    throw new Error('Invalid portrait crop settings.')
  }
  const width = Math.min(imageWidth, imageHeight * aspect) / zoom
  const height = width / aspect
  return { x: (imageWidth - width) * horizontal, y: (imageHeight - height) * vertical, width, height, imageWidth, imageHeight }
}

export function panPortraitCrop(crop: PortraitCrop, deltaX: number, deltaY: number): { horizontal: number; vertical: number } {
  const position = (offset: number, available: number) => available > 0
    ? Math.max(0, Math.min(1, offset / available))
    : 0.5
  return {
    horizontal: position(crop.x - deltaX, crop.imageWidth - crop.width),
    vertical: position(crop.y - deltaY, crop.imageHeight - crop.height),
  }
}

export function zoomPortraitCrop(crop: PortraitCrop, aspect: number, zoom: number): { horizontal: number; vertical: number } {
  const next = calculatePortraitCrop(crop.imageWidth, crop.imageHeight, aspect, zoom, 0.5, 0.5)
  return panPortraitCrop(next, next.x + next.width / 2 - crop.x - crop.width / 2, next.y + next.height / 2 - crop.y - crop.height / 2)
}

export function validatePortraitFile(file: File): void {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.')
  }
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.')
}
