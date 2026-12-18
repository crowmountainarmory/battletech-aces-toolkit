import type { CommanderModeDto, InlineTextSegment, RuleFilterDto } from '../infrastructure/indexeddb/dto/card'
import { parseFilterDrag } from './commanderFilters'

export function inlineTextValue(segments: InlineTextSegment[]): string {
  return segments.map((segment) => segment.type === 'text' ? segment.text : segment.label).join('')
}

export function effectiveInlineText(text: string, segments?: InlineTextSegment[] | null): InlineTextSegment[] {
  return segments && inlineTextValue(segments) === text ? segments : [{ type: 'text', text }]
}

export function resolveInlineFilter(data: string, mode: CommanderModeDto, filters: RuleFilterDto[]): InlineTextSegment {
  const drag = parseFilterDrag(data)
  if (!drag) throw new Error('The dragged filter could not be recognized.')
  if (drag.kind === 'card' && mode[drag.field][drag.index] !== drag.value) {
    throw new Error('The dragged filter changed. Try again.')
  }
  const value = drag.kind === 'library' ? drag.filterId : drag.value
  const filter = filters.find((item) => item.id === value) ?? filters.find((item) => item.label === value)
  if (drag.kind === 'library' && !filter) throw new Error('The dragged filter is no longer available.')
  return { type: 'filter', filterId: filter?.id ?? null, label: filter?.label ?? value, iconName: filter?.iconName ?? null }
}
