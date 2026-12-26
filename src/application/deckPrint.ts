import type { ActionCardDetailsDto, OrderCardDto } from '../infrastructure/indexeddb/dto/card'
import type { DeckCommander } from '../infrastructure/indexeddb/repositories/commanderRepository'
import { groupActionCards } from './actionCards'

export type DeckPrintPage =
  | { kind: 'commander'; cards: DeckCommander[] }
  | { kind: 'action'; role: string; cards: ActionCardDetailsDto[] }
  | { kind: 'order'; side: 'front' | 'back'; cards: OrderCardDto[] }

export function buildDeckPrintPages(
  commanders: DeckCommander[],
  actions: ActionCardDetailsDto[],
  orders: OrderCardDto[] = [],
): DeckPrintPage[] {
  const pages: DeckPrintPage[] = []
  for (let index = 0; index < commanders.length; index += 3) {
    pages.push({ kind: 'commander', cards: commanders.slice(index, index + 3) })
  }
  for (const group of groupActionCards(actions)) {
    for (let index = 0; index < group.cards.length; index += 4) {
      pages.push({ kind: 'action', role: group.role, cards: group.cards.slice(index, index + 4) })
    }
  }
  for (let index = 0; index < orders.length; index += 8) {
    const cards = orders.slice(index, index + 8)
    pages.push({ kind: 'order', side: 'front', cards })
    pages.push({ kind: 'order', side: 'back', cards })
  }
  return pages
}
