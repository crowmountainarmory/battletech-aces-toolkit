import type { CommanderModeDto } from '../infrastructure/indexeddb/dto/card'

export const commanderFilterFields = [
  'redTargetFilters',
  'yellowTargetFilters',
  'blueTargetFilters',
  'emplacementTargetFilters',
  'artilleryTargetFilters',
  'bspCardTargetFilters',
] as const

export type CommanderFilterField = (typeof commanderFilterFields)[number]

export type FilterDrag =
  | { kind: 'library'; filterId: string }
  | { kind: 'card'; field: CommanderFilterField; index: number; value: string }

export const filterDragType = 'application/x-aces-rule-filter'
export const maxCommanderGroupFilters = 5

export function insertCommanderFilter(
  mode: CommanderModeDto,
  field: CommanderFilterField,
  index: number,
  value: string,
): CommanderModeDto {
  const items = mode[field]
  if (!Number.isInteger(index) || index < 0 || index > items.length) {
    throw new Error('The filter position changed. Try again.')
  }
  if (items.length >= maxCommanderGroupFilters) {
    throw new Error('A filter group can contain at most five filters.')
  }
  const updated = [...items]
  updated.splice(index, 0, value)
  return { ...mode, [field]: updated }
}

export function parseFilterDrag(value: string): FilterDrag | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
  if (!parsed || typeof parsed !== 'object') return null
  if ('kind' in parsed && parsed.kind === 'library' && 'filterId' in parsed && typeof parsed.filterId === 'string') {
    return { kind: 'library', filterId: parsed.filterId }
  }
  if ('kind' in parsed && parsed.kind === 'card' && 'field' in parsed && 'index' in parsed && 'value' in parsed
    && typeof parsed.field === 'string'
    && typeof parsed.index === 'number' && Number.isInteger(parsed.index) && parsed.index >= 0
    && typeof parsed.value === 'string') {
    const field = commanderFilterFields.find((candidate) => candidate === parsed.field)
    if (field) return { kind: 'card', field, index: parsed.index, value: parsed.value }
  }
  return null
}

export function moveCommanderFilter(
  mode: CommanderModeDto,
  source: CommanderFilterField,
  sourceIndex: number,
  target: CommanderFilterField,
  targetIndex: number,
): CommanderModeDto {
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= mode[source].length
    || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > mode[target].length) {
    throw new Error('The filter could not be moved because its position changed.')
  }
  const sourceItems = [...mode[source]]
  const [item] = sourceItems.splice(sourceIndex, 1)
  if (item === undefined) throw new Error('The filter to move could not be found.')
  if (source === target) {
    sourceItems.splice(targetIndex > sourceIndex ? targetIndex - 1 : targetIndex, 0, item)
    return { ...mode, [source]: sourceItems }
  }
  return insertCommanderFilter({ ...mode, [source]: sourceItems }, target, targetIndex, item)
}
