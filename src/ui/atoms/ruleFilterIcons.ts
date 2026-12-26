import { acesIconNames } from '../../infrastructure/indexeddb/dto/acesIcon'
import type { CustomMovementFilterPart, RuleFilterDto } from '../../infrastructure/indexeddb/dto/card'
import { defaultRuleFilterSeeds } from '../../infrastructure/indexeddb/seeds/ruleFilters'

const iconFiles = import.meta.glob<string>(['../../assets/aces_icons/*.svg', '!../../assets/aces_icons/Aces Icons.svg'], {
  eager: true,
  query: '?url',
  import: 'default',
})

export type RuleListItem = string | Pick<RuleFilterDto, 'label' | 'iconName' | 'customParts'>

export interface DisplayRuleListItem {
  label: string
  originalLabel: string
  iconUrl?: string
  iconName?: string
}

export function displayCustomPart(part: CustomMovementFilterPart): DisplayRuleListItem {
  return displayRuleListItem({ label: '', iconName: part.iconName }, true)
}

export function displayRuleListItem(item: RuleListItem, isRuleFilter: boolean): DisplayRuleListItem {
  const filter = typeof item === 'string'
    ? isRuleFilter ? defaultRuleFilterSeeds.find((seed) => seed.label === item) : undefined
    : item
  const label = typeof item === 'string' ? item : item.label
  const iconName: unknown = filter?.iconName

  if (!filter || iconName === null) return { label, originalLabel: label }

  const iconUrl = typeof iconName === 'string' && acesIconNames.some((name) => name === iconName)
    ? iconFiles[`../../assets/aces_icons/${iconName}.svg`]
    : undefined
  if (!iconUrl) {
    console.warn(`Invalid or missing Aces icon "${String(iconName)}" for rule filter "${label}".`)
    return { label, originalLabel: label }
  }

  const prefix = iconName === 'least' ? /^lowest\s+/i
    : iconName === 'most' ? /^highest\s+/i
    : iconName === 'red' ? /^red\s+/i
    : iconName === 'yellow' ? /^yellow\s+/i
    : iconName === 'blue' ? /^blue\s+/i
    : iconName === 'range' ? /^range\s+/i
    : null
  const match = prefix?.exec(label)
  const remainingLabel = match ? label.slice(match[0].length) : label
  const isCommandListBadge = (iconName === 'red' || iconName === 'yellow' || iconName === 'blue')
    && match && /^command list$/i.test(remainingLabel)
  return {
    label: isCommandListBadge ? '' : remainingLabel,
    originalLabel: isCommandListBadge ? match[0].trim() : label,
    iconUrl,
    iconName: typeof iconName === 'string' ? iconName : undefined,
  }
}
