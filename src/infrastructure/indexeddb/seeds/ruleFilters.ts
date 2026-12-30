import type { RuleFilterDto, RuleFilterType } from '../dto/card'

export type RuleFilterSeed = Pick<RuleFilterDto, 'type' | 'key' | 'label' | 'description' | 'iconName' | 'customParts'> & Required<Pick<RuleFilterDto, 'group'>>

const ungroupedSeeds: Omit<RuleFilterSeed, 'group'>[] = [
  { type: 'combat', key: 'lowest-tmm', label: 'Lowest TMM', description: null, iconName: 'least' },
  { type: 'combat', key: 'highest-tmm', label: 'Highest TMM', description: null, iconName: 'most' },
  { type: 'combat', key: 'lowest-armor', label: 'Lowest Armor', description: null, iconName: 'least' },
  { type: 'combat', key: 'highest-armor', label: 'Highest Armor', description: null, iconName: 'most' },
  { type: 'combat', key: 'lowest-armor-lost', label: 'Lowest Armor Lost', description: null, iconName: 'least' },
  { type: 'combat', key: 'highest-armor-lost', label: 'Highest Armor Lost', description: null, iconName: 'most' },
  { type: 'combat', key: 'lowest-structure', label: 'Lowest Structure', description: null, iconName: 'least' },
  { type: 'combat', key: 'highest-structure', label: 'Highest Structure', description: null, iconName: 'most' },
  { type: 'combat', key: 'lowest-pv', label: 'Lowest PV', description: null, iconName: 'least' },
  { type: 'combat', key: 'highest-pv', label: 'Highest PV', description: null, iconName: 'most' },
  { type: 'combat', key: 'highest-l-damage', label: 'Highest L Damage', description: null, iconName: 'most' },
  { type: 'combat', key: 'highest-m-damage', label: 'Highest M Damage', description: null, iconName: 'most' },
  { type: 'combat', key: 'highest-s-damage', label: 'Highest S Damage', description: null, iconName: 'most' },
  { type: 'combat', key: 'lowest-l-damage', label: 'Lowest L Damage', description: null, iconName: 'least' },
  { type: 'combat', key: 'lowest-m-damage', label: 'Lowest M Damage', description: null, iconName: 'least' },
  { type: 'combat', key: 'lowest-s-damage', label: 'Lowest S Damage', description: null, iconName: 'least' },
  { type: 'combat', key: 'objective', label: 'Objective', description: null, iconName: 'in_range' },
  { type: 'combat', key: 'yellow-command-list', label: 'Yellow Command List', description: null, iconName: 'yellow' },
  { type: 'combat', key: 'red-command-list', label: 'Red Command List', description: null, iconName: 'red' },
  { type: 'combat', key: 'blue-command-list', label: 'Blue Command List', description: null, iconName: 'blue' },
  { type: 'combat', key: "hit-target's-rear", label: "Hit Target's Rear", description: null, iconName: null },
  { type: 'combat', key: 'range-any', label: 'Range Any', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-nearest', label: 'Range Nearest', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-6', label: 'Range 6"', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-8', label: 'Range 8"', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-12', label: 'Range 12"', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-18', label: 'Range 18"', description: null, iconName: 'range' },
  { type: 'combat', key: 'range-24', label: 'Range 24"', description: null, iconName: 'range' },
]

export const defaultRuleFilterSeeds: RuleFilterSeed[] = [
  ...ungroupedSeeds.map((seed): RuleFilterSeed => ({
    ...seed,
    group: seed.key.startsWith('range-') ? 'Combat Range'
      : seed.key.endsWith('-command-list') ? 'Combat Target'
        : seed.key.startsWith('lowest-') || seed.key.startsWith('highest-') ? 'Combat Damage'
          : 'Combat Other',
  })),
  {
    type: 'movement',
    key: 'least-enemies-in-range',
    label: 'Least enemies in range',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: '', iconName: 'least', postfix: ' enemies ' },
      { prefix: '', iconName: 'in_range', postfix: '' },
    ],
  },
]

export function toRuleFilterRecord(seed: RuleFilterSeed): RuleFilterDto {
  const timestamp = new Date().toISOString()

  return {
    id: stableRuleFilterId(seed.type, seed.key),
    type: seed.type,
    key: seed.key,
    label: seed.label,
    description: seed.description,
    iconName: seed.iconName,
    group: seed.group,
    ...(seed.customParts ? { customParts: seed.customParts.map((part) => ({ ...part })) } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function stableRuleFilterId(type: RuleFilterType, key: string): string {
  const input = `${type}:${key}`
  let hash = 2166136261

  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index)
    hash ^= code
    hash = Math.imul(hash, 16777619)
  }

  const unsigned = hash >>> 0
  return `rf-${unsigned.toString(16).padStart(8, '0')}`
}
