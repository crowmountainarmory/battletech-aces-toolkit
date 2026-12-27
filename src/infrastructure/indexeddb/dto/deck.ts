export type Uuid = string

export interface DeckDto {
  id: Uuid
  name: string
  commanderCardId: Uuid | null
  commanderCardIds?: Uuid[]
  workspaceCommanderCardId?: Uuid
  workspaceActionCardId?: Uuid
  workspaceOrderCardId?: Uuid
  orderCardIds?: Uuid[]
  createdAt: string
  updatedAt: string
  lastUsedAt: string
}

export interface DeckSummaryDto {
  id: Uuid
  name: string
  commanderCardId: Uuid | null
  updatedAt: string
  lastUsedAt: string
}

export interface CreateDeckDto {
  name: string
  commanderCardId?: Uuid | null
}

export interface UpdateDeckDto {
  id: Uuid
  name: string
  commanderCardId?: Uuid | null
}

export interface DeckMovementCombatPairDto {
  id: Uuid
  deckId: Uuid
  movementCardId: Uuid
  combatCardId: Uuid
  movementOrderNumber: number
  combatOrderNumber: number
  createdAt: string
  updatedAt: string
}

export interface DeckCardLinkDto {
  id: Uuid
  deckId: Uuid
  cardId: Uuid
  sortOrder: number
  createdAt: string
  updatedAt: string
}
