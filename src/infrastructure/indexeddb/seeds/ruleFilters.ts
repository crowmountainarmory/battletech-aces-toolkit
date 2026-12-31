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
  {
    type: 'movement',
    key: 'most-enemies-in-range',
    label: 'Most enemies in range',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: '', iconName: 'most', postfix: ' enemies ' },
      { prefix: '', iconName: 'in_range', postfix: '' },
    ],
  }, 
  {
    type: 'movement',
    key: 'los-to-most-enemies',
    label: 'LOS to most enemies',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'Has ', iconName: 'los', postfix: ' to ' },
      { prefix: '', iconName: 'most', postfix: ' enemies ' },
    ],
  },
  {
    type: 'movement',
    key: 'los-to-least-enemies',
    label: 'LOS to least enemies',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'Has ', iconName: 'los', postfix: ' to ' },
      { prefix: '', iconName: 'least', postfix: ' enemies ' },
    ],
  },
  {
    type: 'movement',
    key: 'ally-in-range-6',
    label: 'Ally in range 6"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'has ally ', iconName: 'range', postfix: '6"' },
    ],
  },
  {
    type: 'movement',
    key: 'ally-in-range-12',
    label: 'Ally in range 12"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'has ally ', iconName: 'range', postfix: '12"' },
    ],
  },
  {
    type: 'movement',
    key: 'cover-vs-most',
    label: 'Cover vs most',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'cover vs ', iconName: 'most', postfix: ' enemies' },
    ],
  },
  {
    type: 'movement',
    key: 'cover-vs-least',
    label: 'Cover vs least',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'cover vs ', iconName: 'least', postfix: ' enemies' },
    ],
  },
  {
    type: 'movement',
    key: 'no-unmoved-within-range-6',
    label: 'No unmoved within range 6"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'no ', iconName: 'not_moved', postfix: ' in 6"' },
    ],
  },
  {
    type: 'movement',
    key: 'no-unmoved-within-range-12',
    label: 'No unmoved within range 12"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: 'no ', iconName: 'not_moved', postfix: ' in 12"' },
    ],
  },
  {
    type: 'movement',
    key: 'close-to-target',
    label: 'Close to target',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: '', iconName: 'range_close', postfix: ' to target' },
    ],
  },
  {
    type: 'movement',
    key: 'bracket-from-target-12',
    label: 'Bracket from target 12"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: '12" ', iconName: 'range_bracket', postfix: ' target' },
    ],
  },
  {
    type: 'movement',
    key: 'bracket-from-target-24',
    label: 'Bracket from target 24"',
    description: null,
    iconName: null,
    group: 'Movement Relationship',
    customParts: [
      { prefix: '24" ', iconName: 'range_bracket', postfix: ' target' },
    ],
  },
  {
    type: 'movement',
    key: 'ground-move',
    label: 'Ground move',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'ground_move', postfix: '' },
    ]
  },
  {
    type: 'movement',
    key: 'jump-move',
    label: 'Jump move',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'jump_move', postfix: '' },
    ]
  },
  {
    type: 'movement',
    key: 'sprint-move',
    label: 'Sprint move',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'sprint_move', postfix: '' },
    ]
  },
  {
    type: 'movement',
    key: 'ground-move-jump-optional',
    label: 'Ground move (jump optional)',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'ground_move', postfix: '' },
      { prefix: '(', iconName: 'jump_move', postfix: ' if needed)' }
    ]
  },
  {
    type: 'movement',
    key: 'ground-move-sprint-optional',
    label: 'Ground move (sprint optional)',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'ground_move', postfix: '' },
      { prefix: '(', iconName: 'sprint_move', postfix: ' if needed)' }
    ]
  },
  {
    type: 'movement',
    key: 'ground-move-sprint-not-in-range-36',
    label: 'Ground move (sprint not in range 36")',
    description: null,
    iconName: null,
    group: 'Movement Type',
    customParts: [
      { prefix: '', iconName: 'ground_move', postfix: '' },
      { prefix: '(', iconName: 'sprint_move', postfix: ' no enemies 36")' }
    ]
  },
  {
    type: 'movement',
    key: 'cover-vs-most',
    label: 'Cover vs most',
    description: null,
    iconName: null,
    group: 'Movement Location',
    customParts: [
      { prefix: 'cover vs ', iconName: 'most', postfix: ' enemies' },
    ]
  },
  {
    type: 'movement',
    key: 'cover-vs-least',
    label: 'Cover vs least',
    description: null,
    iconName: null,
    group: 'Movement Location',
    customParts: [
      { prefix: 'cover vs ', iconName: 'least', postfix: ' enemies' },
    ]
  },
  { type: 'movement', key: 'occupy-woods', label: 'Occupy Woods', description: null, iconName: null, group: 'Movement Location' },
  { type: 'movement', key: 'occupy-water', label: 'Occupy Water', description: null, iconName: null, group: 'Movement Location' },
  { type: 'movement', key: 'occupy-building', label: 'Occupy Building', description: null, iconName: null, group: 'Movement Location' },
  { type: 'movement', key: 'cover-vs-target', label: 'Cover vs target', description: null, iconName: null, group: 'Movement Location' },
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
