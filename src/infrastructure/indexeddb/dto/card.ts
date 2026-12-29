import type { Uuid } from './deck'
import type { AcesIconName } from './acesIcon'
import type { RuleFilterGroup } from '../../../application/ruleFilterGroups'

export type CardType = 'movement' | 'combat' | 'commander' | 'order'
export type MovementProfile = string
export type RuleFilterType = 'movement' | 'combat'
export type CombatRuleFilterGroup = 'target'
export type OrderCardPhase = 'movement' | 'combat' | 'both'
export type OrderCardRangeBracket = 'short' | 'medium' | 'long' | 'extreme'
export type CommanderModeRuleFilterGroup =
  | 'red-target'
  | 'yellow-target'
  | 'blue-target'
  | 'emplacement-target'
  | 'artillery-target'
  | 'bsp-card-target'

export interface BaseCardDto {
  id: Uuid
  type: CardType
  createdAt: string
  updatedAt: string
}

export interface MovementCardDto extends BaseCardDto {
  type: 'movement'
  unitRole: string
  defaultOrderNumber: number
}

export interface CombatCardDto extends BaseCardDto {
  type: 'combat'
  role: string
  overheat: string[]
  overheatInlineText?: (InlineTextSegment[] | null)[]
  defaultOrderNumber: number | null
}

export interface ActionCardDto {
  id: Uuid
  role: string
  movementCardId: Uuid
  combatCardId: Uuid
  createdAt: string
  updatedAt: string
}

export interface ActionCardDetailsDto {
  actionCard: ActionCardDto
  movementCard: MovementCardDto
  combatCard: CombatCardDto
  combatFilterIds: Uuid[]
  movementFilters: MovementFilterDto[]
  movementFilterActions: Record<Uuid, Uuid[]>
}

export interface CommanderCardDto extends BaseCardDto {
  type: 'commander'
  name: string
  faction: string
  portrait?: CommanderPortrait
}

export interface OrderCardFilterDto {
  id: Uuid
  name: string
  condition: string | null
  conditionInlineText?: InlineTextSegment[]
  rangeBracket: OrderCardRangeBracket
  targetFilterIds: Uuid[]
  movementFilterIds: Uuid[]
}

export interface OrderCardDto extends BaseCardDto {
  type: 'order'
  deckId: Uuid
  orderNumber: number
  name: string
  phase: OrderCardPhase
  flavorText: string
  flavorTextInlineText?: InlineTextSegment[]
  filters: OrderCardFilterDto[]
  createdAt: string
  updatedAt: string
}

export interface PortraitCrop {
  x: number
  y: number
  width: number
  height: number
  imageWidth: number
  imageHeight: number
}

export interface CommanderPortrait {
  source: 'bundled' | 'uploaded'
  id: string
  crop?: PortraitCrop
}

export type InlineTextSegment =
  | { type: 'text'; text: string }
  | { type: 'filter'; filterId: string | null; label: string; iconName: AcesIconName | null; customParts?: CustomMovementFilterPart[] }

export interface CustomMovementFilterPart {
  prefix: string
  iconName: AcesIconName | null
  postfix: string
}

export interface CommanderInlineText {
  orders?: InlineTextSegment[]
  supportOrders?: InlineTextSegment[]
  strategyDecisions?: (InlineTextSegment[] | null)[]
}

export interface CommanderModeDto {
  id: Uuid
  commanderCardId: Uuid
  mode: string
  orders: string[]
  redTargetFilters: string[]
  yellowTargetFilters: string[]
  blueTargetFilters: string[]
  supportOrders: string[]
  emplacementTargetFilters: string[]
  artilleryTargetFilters: string[]
  bspCardTargetFilters: string[]
  strategyDecisions: string[]
  inlineText?: CommanderInlineText
  createdAt: string
  updatedAt: string
}

export interface RuleFilterDto {
  id: Uuid
  type: RuleFilterType
  key: string
  label: string
  description: string | null
  iconName: AcesIconName | null
  group?: RuleFilterGroup
  customParts?: CustomMovementFilterPart[]
  createdAt: string
  updatedAt: string
}

// A movement card has 1-4 ordered MovementFilterDto entries (sortOrder), each with an editable profile name.
export interface MovementFilterDto {
  id: Uuid
  movementCardId: Uuid
  profile: MovementProfile
  condition: string | null
  conditionInlineText?: InlineTextSegment[]
  targetFilterIds: Uuid[]
  sortOrder: number
  createdAt: string
  updatedAt: string
}

// Ordered movement actions for a MovementFilterDto.
export interface MovementFilterActionDto {
  id: Uuid
  movementFilterId: Uuid
  ruleFilterId: Uuid // references a 'movement' RuleFilterDto
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface CombatCardRuleFilterLinkDto {
  id: Uuid
  combatCardId: Uuid
  ruleFilterId: Uuid
  filterGroup: CombatRuleFilterGroup
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface CommanderModeRuleFilterLinkDto {
  id: Uuid
  commanderModeId: Uuid
  ruleFilterId: Uuid
  filterGroup: CommanderModeRuleFilterGroup
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type CardDto = MovementCardDto | CombatCardDto | CommanderCardDto | OrderCardDto
