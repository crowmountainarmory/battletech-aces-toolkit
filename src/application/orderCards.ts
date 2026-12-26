import type { OrderCardDto, OrderCardFilterDto, OrderCardPhase, OrderCardRangeBracket } from '../infrastructure/indexeddb/dto/card'
import { maxActionCardMovementFilters, maxMovementTargetFilters } from './actionCards'

export const maxOrderCardFilters = 4
export const maxOrderCardMovementFilters = maxActionCardMovementFilters
export const maxOrderCardTargetFilters = maxMovementTargetFilters

const phases: OrderCardPhase[] = ['movement', 'combat', 'both']
const rangeBrackets: OrderCardRangeBracket[] = ['short', 'medium', 'long', 'extreme']

export function createOrderCardDraft(
  deckId: string,
  orderNumber: number,
  id: () => string = () => crypto.randomUUID(),
  timestamp = new Date().toISOString(),
): OrderCardDto {
  const cardId = id()
  return {
    id: cardId,
    type: 'order',
    deckId,
    orderNumber,
    name: 'New Order',
    phase: 'both',
    flavorText: '',
    filters: [{
      id: id(),
      name: 'Filter 1',
      condition: null,
      rangeBracket: 'short',
      targetFilterIds: [],
      movementFilterIds: [],
    }],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

function validateFilter(filter: OrderCardFilterDto): OrderCardFilterDto {
  if (!filter.id || typeof filter.name !== 'string' || filter.name.length > 60) {
    throw new Error('Each Order Card filter must have a name no longer than 60 characters.')
  }
  if (filter.condition !== null && (typeof filter.condition !== 'string' || filter.condition.length > 300)) {
    throw new Error('Order Card filter conditions must be no longer than 300 characters.')
  }
  if (!rangeBrackets.includes(filter.rangeBracket)) throw new Error('Order Card filter range bracket is invalid.')
  const targetFilterIds = filter.targetFilterIds ?? []
  if (!Array.isArray(targetFilterIds) || targetFilterIds.length > maxOrderCardTargetFilters) {
    throw new Error(`An Order Card movement filter can contain at most ${maxOrderCardTargetFilters} target filters.`)
  }
  if (targetFilterIds.some((id) => !id) || new Set(targetFilterIds).size !== targetFilterIds.length) {
    throw new Error('Order Card target filters must have unique, non-empty IDs.')
  }
  if (!Array.isArray(filter.movementFilterIds) || filter.movementFilterIds.length > maxOrderCardMovementFilters) {
    throw new Error(`An Order Card filter can contain at most ${maxOrderCardMovementFilters} movement filters.`)
  }
  if (filter.movementFilterIds.some((id) => !id) || new Set(filter.movementFilterIds).size !== filter.movementFilterIds.length) {
    throw new Error('Order Card movement filters must have unique, non-empty IDs.')
  }
  return {
    ...filter,
    conditionInlineText: filter.conditionInlineText?.map((segment) => ({ ...segment })),
    targetFilterIds: [...targetFilterIds],
    movementFilterIds: [...filter.movementFilterIds],
  }
}

export function validateOrderCard(card: OrderCardDto): OrderCardDto {
  if (!card.id || !card.deckId) throw new Error('An Order Card must belong to a deck.')
  if (!Number.isInteger(card.orderNumber) || card.orderNumber < 0 || card.orderNumber > 999) {
    throw new Error('Order number must be between 000 and 999.')
  }
  if (typeof card.name !== 'string' || card.name.length > 100) throw new Error('Order Card name must be no longer than 100 characters.')
  if (!phases.includes(card.phase)) throw new Error('Order Card phase is invalid.')
  if (typeof card.flavorText !== 'string' || card.flavorText.length > 1000) {
    throw new Error('Order Card flavor text must be no longer than 1000 characters.')
  }
  if (!Array.isArray(card.filters) || card.filters.length < 1 || card.filters.length > maxOrderCardFilters) {
    throw new Error(`An Order Card must contain between one and ${maxOrderCardFilters} filters.`)
  }
  const filters = card.filters.map(validateFilter)
  if (new Set(filters.map(({ id }) => id)).size !== filters.length) throw new Error('Order Card filter IDs must be unique.')
  return {
    ...card,
    flavorTextInlineText: card.flavorTextInlineText?.map((segment) => ({ ...segment })),
    filters,
  }
}
