import { acesIconNames } from '../infrastructure/indexeddb/dto/acesIcon'
import type { CustomMovementFilterPart, InlineTextSegment, RuleFilterDto, RuleFilterType } from '../infrastructure/indexeddb/dto/card'
import { ruleFilterGroups } from './ruleFilterGroups'
import type { RuleFilterGroup } from './ruleFilterGroups'

export function createCustomFilter(
  type: RuleFilterType,
  name: string,
  parts: CustomMovementFilterPart[],
  id: string = crypto.randomUUID(),
  timestamp = new Date().toISOString(),
  group?: RuleFilterGroup,
): RuleFilterDto {
  if (type !== 'movement' && type !== 'combat') throw new Error('A custom filter must be a movement or combat filter.')
  if (group !== undefined && !(ruleFilterGroups[type] as readonly string[]).includes(group)) throw new Error(`Choose a valid ${type} filter group.`)
  const label = name.trim()
  if (!label) throw new Error(`Enter a name for the custom ${type} filter.`)
  if (parts.some((part) => typeof part.prefix !== 'string' || typeof part.postfix !== 'string'
    || (part.iconName !== null && !acesIconNames.some((icon) => icon === part.iconName)))) {
    throw new Error(`Each custom ${type} filter part must have a valid icon and text.`)
  }
  if (!parts.some((part) => part.iconName !== null || (part.prefix + part.postfix).trim())) {
    throw new Error(`Add text or an icon to the custom ${type} filter.`)
  }
  return {
    id,
    type,
    key: `custom-${id}`,
    label,
    description: null,
    iconName: null,
    ...(group ? { group } : {}),
    customParts: parts.map((part) => ({ ...part })),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function createCustomMovementFilter(
  name: string,
  parts: CustomMovementFilterPart[],
  id?: string,
  timestamp?: string,
): RuleFilterDto {
  return createCustomFilter('movement', name, parts, id, timestamp)
}

export function customPartsFromFilter(filter: Pick<RuleFilterDto, 'type' | 'iconName' | 'label' | 'customParts'>, type: RuleFilterType = 'movement'): CustomMovementFilterPart[] {
  if (filter.type !== type) throw new Error(`Only ${type} filters can be used as a base.`)
  if (filter.customParts) return filter.customParts.map((part) => ({ ...part }))
  if (!filter.iconName) return [{ prefix: filter.label, iconName: null, postfix: '' }]
  if (!acesIconNames.some((icon) => icon === filter.iconName)) {
    throw new Error(`The selected ${type} filter has no valid icon.`)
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
    if (!leadingText.trim()) throw new Error('Add text or an icon to the custom filter.')
    parts.push({ prefix: leadingText, iconName: null, postfix: '' })
  }
  return parts
}
