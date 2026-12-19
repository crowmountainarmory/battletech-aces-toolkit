import { acesIconNames } from '../infrastructure/indexeddb/dto/acesIcon'
import type { CustomMovementFilterPart, InlineTextSegment, RuleFilterDto } from '../infrastructure/indexeddb/dto/card'

export function createCustomMovementFilter(
  name: string,
  parts: CustomMovementFilterPart[],
  id: string = crypto.randomUUID(),
  timestamp = new Date().toISOString(),
): RuleFilterDto {
  const label = name.trim()
  if (!label) throw new Error('Enter a name for the custom movement filter.')
  if (parts.some((part) => typeof part.prefix !== 'string' || typeof part.postfix !== 'string'
    || (part.iconName !== null && !acesIconNames.some((icon) => icon === part.iconName)))) {
    throw new Error('Each custom movement filter part must have a valid icon and text.')
  }
  if (!parts.some((part) => part.iconName !== null || (part.prefix + part.postfix).trim())) {
    throw new Error('Add text or an icon to the custom movement filter.')
  }
  return {
    id,
    type: 'movement',
    key: `custom-${id}`,
    label,
    description: null,
    iconName: null,
    customParts: parts.map((part) => ({ ...part })),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function customPartsFromFilter(filter: Pick<RuleFilterDto, 'type' | 'iconName' | 'label' | 'customParts'>): CustomMovementFilterPart[] {
  if (filter.type !== 'movement') throw new Error('Only movement filters can be used as a base.')
  if (filter.customParts) return filter.customParts.map((part) => ({ ...part }))
  if (!filter.iconName || !acesIconNames.some((icon) => icon === filter.iconName)) {
    throw new Error('The selected movement filter has no valid icon.')
  }

  return [{ prefix: '', iconName: filter.iconName, postfix: ` ${filter.label}` }]
}

export function customPartsToInlineText(parts: CustomMovementFilterPart[]): InlineTextSegment[] {
  return parts.flatMap((part): InlineTextSegment[] => part.iconName
    ? [
      { type: 'text', text: part.prefix },
      {
        type: 'filter', filterId: null, label: part.iconName.replaceAll('_', ' '), iconName: part.iconName,
        customParts: [{ prefix: '', iconName: part.iconName, postfix: '' }],
      },
      { type: 'text', text: part.postfix },
    ]
    : [{ type: 'text', text: part.prefix + part.postfix }])
}

export function inlineTextToCustomParts(segments: InlineTextSegment[]): CustomMovementFilterPart[] {
  const parts: CustomMovementFilterPart[] = []
  let leadingText = ''
  function addText(text: string): void {
    const previous = parts[parts.length - 1]
    if (previous) previous.postfix += text
    else leadingText += text
  }
  for (const segment of segments) {
    if (segment.type === 'text') {
      addText(segment.text)
      continue
    }
    const icons = segment.customParts ?? (segment.iconName
      ? [{ prefix: '', iconName: segment.iconName, postfix: '' }]
      : [])
    if (!icons.length) throw new Error('Each filter must have an icon.')
    for (const icon of icons) {
      if (icon.iconName === null) {
        addText(icon.prefix + icon.postfix)
      } else {
        parts.push({ prefix: leadingText + icon.prefix, iconName: icon.iconName, postfix: icon.postfix })
        leadingText = ''
      }
    }
  }
  if (!parts.length) {
    if (!leadingText.trim()) throw new Error('Add text or an icon to the custom movement filter.')
    parts.push({ prefix: leadingText, iconName: null, postfix: '' })
  }
  return parts
}
