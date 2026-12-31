export const ruleFilterGroups = {
  combat: ['Combat Range', 'Combat Target', 'Combat Damage', 'Combat Other'],
  movement: ['Movement Location', 'Movement Relationship', 'Movement Type', 'Movement Other'],
} as const

export type RuleFilterGroup = (typeof ruleFilterGroups)[keyof typeof ruleFilterGroups][number]
