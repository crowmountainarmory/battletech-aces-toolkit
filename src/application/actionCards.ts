import type {
  ActionCardDetailsDto,
  ActionCardDto,
  CombatCardDto,
  InlineTextSegment,
  MovementCardDto,
  MovementFilterDto,
  MovementProfile,
  RuleFilterDto,
} from '../infrastructure/indexeddb/dto/card'
import { parseFilterDrag } from './commanderFilters'

export const maxActionCardMovementFilters = 4
export const maxActionCardOverheatEntries = 4
export const maxMovementTargetFilters = 2
export const maxActionCardCombatFilters = 5

const initialMovementProfiles: MovementProfile[] = ['aggressive', 'balanced', 'cautious']

export function normalizeActionCardRole(role: string): string {
  return role.trim().replace(/\s+/g, ' ')
}

export function groupActionCards(cards: ActionCardDetailsDto[]): { role: string; cards: ActionCardDetailsDto[] }[] {
  const grouped = new Map<string, { role: string; cards: ActionCardDetailsDto[] }>()
  for (const card of cards) {
    const role = normalizeActionCardRole(card.actionCard.role) || 'Unnamed role'
    const key = role.toLocaleLowerCase()
    const group = grouped.get(key)
    if (group) group.cards.push(card)
    else grouped.set(key, { role, cards: [card] })
  }
  return [...grouped.values()]
}

export function updateActionCardRole(details: ActionCardDetailsDto, role: string): ActionCardDetailsDto {
  return {
    ...details,
    actionCard: { ...details.actionCard, role },
    movementCard: { ...details.movementCard, unitRole: role },
    combatCard: { ...details.combatCard, role },
  }
}

export function updateActionCardOrderNumber(
  details: ActionCardDetailsDto,
  side: 'movement' | 'combat',
  orderNumber: number,
  syncCombatWithMovement = false,
): ActionCardDetailsDto {
  if (side === 'combat') {
    return {
      ...details,
      combatCard: { ...details.combatCard, defaultOrderNumber: orderNumber },
    }
  }

  return {
    ...details,
    movementCard: { ...details.movementCard, defaultOrderNumber: orderNumber },
    combatCard: syncCombatWithMovement
      ? { ...details.combatCard, defaultOrderNumber: orderNumber }
      : details.combatCard,
  }
}

export function resolveActionCardConditionFilter(
  data: string,
  groups: Record<string, string[]>,
  filters: RuleFilterDto[],
): InlineTextSegment {
  const drag = parseFilterDrag(data, Object.keys(groups))
  if (!drag) throw new Error('The dragged filter could not be recognized.')
  if (drag.kind === 'card' && groups[drag.field]?.[drag.index] !== drag.value) {
    throw new Error('The dragged filter changed. Try again.')
  }
  const filterId = drag.kind === 'library' ? drag.filterId : drag.value
  const filter = filters.find((item) => item.id === filterId)
  if (!filter) throw new Error('The dragged filter is no longer available.')
  return {
    type: 'filter',
    filterId: filter.id,
    label: filter.label,
    iconName: filter.iconName,
    ...(filter.customParts ? { customParts: filter.customParts.map((part) => ({ ...part })) } : {}),
  }
}

export function moveActionCardMovementFilter(
  details: ActionCardDetailsDto,
  sourceIndex: number,
  targetIndex: number,
): ActionCardDetailsDto {
  const movementFilters = [...details.movementFilters]
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= movementFilters.length
    || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= movementFilters.length) {
    throw new Error('The movement filter position changed. Try again.')
  }
  const [filter] = movementFilters.splice(sourceIndex, 1)
  if (!filter) throw new Error('The movement filter to move could not be found.')
  movementFilters.splice(targetIndex, 0, filter)

  return {
    ...details,
    movementFilters: movementFilters.map((item, sortOrder) => ({ ...item, sortOrder })),
  }
}

export function createActionCardDraft(
  role: string,
  createId: () => string = () => crypto.randomUUID(),
  timestamp = new Date().toISOString(),
): ActionCardDetailsDto {
  const normalizedRole = normalizeActionCardRole(role)
  if (!normalizedRole) throw new Error('Action Card role is required.')

  const actionCardId = createId()
  const movementCardId = createId()
  const combatCardId = createId()
  const actionCard: ActionCardDto = {
    id: actionCardId,
    role: normalizedRole,
    movementCardId,
    combatCardId,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const movementCard: MovementCardDto = {
    id: movementCardId,
    type: 'movement',
    unitRole: normalizedRole,
    defaultOrderNumber: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const combatCard: CombatCardDto = {
    id: combatCardId,
    type: 'combat',
    role: normalizedRole,
    overheat: [],
    defaultOrderNumber: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const movementFilters: MovementFilterDto[] = initialMovementProfiles.map((profile, sortOrder) => ({
    id: createId(),
    movementCardId,
    profile,
    condition: null,
    targetFilterIds: [],
    sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  }))
  const movementFilterActions = Object.fromEntries(movementFilters.map((filter) => [filter.id, []]))

  return { actionCard, movementCard, combatCard, combatFilterIds: [], movementFilters, movementFilterActions }
}

export function validateActionCardDetails(details: ActionCardDetailsDto): ActionCardDetailsDto {
  const role = normalizeActionCardRole(details.actionCard.role)
  if (!role) throw new Error('Action Card role is required.')
  if (details.movementCard.id !== details.actionCard.movementCardId
    || details.movementCard.type !== 'movement'
    || normalizeActionCardRole(details.movementCard.unitRole) !== role) {
    throw new Error('The movement side does not match this Action Card role.')
  }
  if (details.combatCard.id !== details.actionCard.combatCardId
    || details.combatCard.type !== 'combat'
    || normalizeActionCardRole(details.combatCard.role) !== role) {
    throw new Error('The combat side does not match this Action Card role.')
  }
  if (details.movementFilters.length < 1 || details.movementFilters.length > maxActionCardMovementFilters) {
    throw new Error('A movement side must have between one and four filters.')
  }

  const filterIds = new Set<string>()
  for (const [index, filter] of details.movementFilters.entries()) {
    if (filter.movementCardId !== details.movementCard.id || filter.sortOrder !== index) {
      throw new Error('Movement filters must belong to this side and have a continuous order.')
    }
    if (filterIds.has(filter.id)) throw new Error('Movement filter IDs must be unique.')
    filterIds.add(filter.id)
    if (typeof filter.profile !== 'string') {
      throw new Error('A movement filter profile name must be a string.')
    }
    if (!Array.isArray(filter.targetFilterIds) || filter.targetFilterIds.some((id) => typeof id !== 'string' || !id.trim())) {
      throw new Error('Movement target filters must have valid filter IDs.')
    }
    if (filter.targetFilterIds.length > maxMovementTargetFilters) throw new Error('A movement filter can contain at most two target filters.')
    if (new Set(filter.targetFilterIds).size !== filter.targetFilterIds.length) throw new Error('Movement target filters must be unique.')
    const actions = details.movementFilterActions[filter.id] ?? []
    if (actions.length > 6) throw new Error('A movement filter can contain at most six rule filters.')
    if (new Set(actions).size !== actions.length) throw new Error('Movement rule filters must be unique within a group.')
  }

  if (!Array.isArray(details.combatFilterIds) || details.combatFilterIds.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new Error('Combat filters must have valid filter IDs.')
  }
  if (details.combatFilterIds.length > maxActionCardCombatFilters) {
    throw new Error('A combat side can contain at most five filters.')
  }
  if (new Set(details.combatFilterIds).size !== details.combatFilterIds.length) {
    throw new Error('Combat filters must be unique.')
  }

  if (details.combatCard.overheat.length > maxActionCardOverheatEntries) {
    throw new Error('Overheat can contain at most four entries.')
  }
  if (details.combatCard.overheatInlineText
    && details.combatCard.overheatInlineText.length !== details.combatCard.overheat.length) {
    throw new Error('Overheat text and inline content must have matching entries.')
  }

  return {
    ...details,
    actionCard: { ...details.actionCard, role },
    movementCard: { ...details.movementCard, unitRole: role },
    combatCard: { ...details.combatCard, role },
    combatFilterIds: [...details.combatFilterIds],
    movementFilters: details.movementFilters.map((filter) => ({ ...filter, targetFilterIds: [...filter.targetFilterIds] })),
    movementFilterActions: Object.fromEntries(details.movementFilters.map((filter) => [
      filter.id,
      [...(details.movementFilterActions[filter.id] ?? [])],
    ])),
  }
}
