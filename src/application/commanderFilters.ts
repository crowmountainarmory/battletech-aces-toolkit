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

export type FilterDrag<Field extends string = CommanderFilterField> =
  | { kind: 'library'; filterId: string }
  | { kind: 'card'; field: Field; index: number; value: string }

export const filterDragType = 'application/x-aces-rule-filter'
export const maxCommanderGroupFilters = 6

export function insertRuleFilter(items: string[], index: number, value: string, maxFilters = maxCommanderGroupFilters): string[] {
  if (!Number.isInteger(index) || index < 0 || index > items.length) {
    throw new Error('The filter position changed. Try again.')
  }
  if (items.length >= maxFilters) {
    throw new Error(maxFilters === 6
      ? 'A filter group can contain at most six filters.'
      : `A filter group can contain at most ${maxFilters} filters.`)
  }
  const updated = [...items]
  updated.splice(index, 0, value)
  return updated
}

export function moveRuleFilter(
  groups: Record<string, string[]>,
  source: string,
  sourceIndex: number,
  target: string,
  targetIndex: number,
  maxFilters = maxCommanderGroupFilters,
): Record<string, string[]> {
  const sourceItems = groups[source]
  const targetItems = groups[target]
  if (!sourceItems || !targetItems
    || !Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= sourceItems.length
    || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > targetItems.length) {
    throw new Error('The filter could not be moved because its position changed.')
  }
  const updatedSource = [...sourceItems]
  const [item] = updatedSource.splice(sourceIndex, 1)
  if (item === undefined) throw new Error('The filter to move could not be found.')
  if (source === target) {
    updatedSource.splice(targetIndex > sourceIndex ? targetIndex - 1 : targetIndex, 0, item)
    return { ...groups, [source]: updatedSource }
  }
  const updatedTarget = insertRuleFilter(targetItems, targetIndex, item, maxFilters)
  return { ...groups, [source]: updatedSource, [target]: updatedTarget }
}

export function insertCommanderFilter(
  mode: CommanderModeDto,
  field: CommanderFilterField,
  index: number,
  value: string,
): CommanderModeDto {
  return { ...mode, [field]: insertRuleFilter(mode[field], index, value) }
}

export function parseFilterDrag(value: string): FilterDrag<CommanderFilterField> | null
export function parseFilterDrag<Field extends string>(value: string, allowedFields: readonly Field[]): FilterDrag<Field> | null
export function parseFilterDrag(value: string, allowedFields: readonly string[] = commanderFilterFields): FilterDrag<string> | null {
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
    const field = allowedFields.find((candidate) => candidate === parsed.field)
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
  const groups = moveRuleFilter(
    { [source]: mode[source], [target]: mode[target] },
    source,
    sourceIndex,
    target,
    targetIndex,
  )
  return { ...mode, [source]: groups[source], [target]: groups[target] }
}
