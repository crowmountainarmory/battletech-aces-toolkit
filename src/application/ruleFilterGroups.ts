export const ruleFilterGroups = {
  combat: ['Combat Target', 'Combat Damage', 'Combat Other'],
  movement: ['Movement Range', 'Movement Location', 'Movement Relationship', 'Movement Other'],
} as const

export type RuleFilterGroup = (typeof ruleFilterGroups)[keyof typeof ruleFilterGroups][number]
