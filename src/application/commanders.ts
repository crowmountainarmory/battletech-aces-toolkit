import type { CommanderPortrait } from '../infrastructure/indexeddb/dto/card'

/**
 * Computes the next single-letter commander mode in alphabetical order, wrapping Z to A (and z to a).
 * Falls back to 'A' when the current mode is empty or not a single ASCII letter.
 */
export function nextCommanderMode(currentMode: string): string {
  const trimmed = currentMode.trim()
  if (trimmed.length !== 1) return 'A'
  const code = trimmed.charCodeAt(0)
  if (code >= 65 && code <= 90) {
    return code === 90 ? 'A' : String.fromCharCode(code + 1)
  }
  if (code >= 97 && code <= 122) {
    return code === 122 ? 'a' : String.fromCharCode(code + 1)
  }
  return 'A'
}

/**
 * Clones a commander portrait reference so edits on a new card do not mutate the source card.
 */
export function cloneCommanderPortrait(portrait?: CommanderPortrait): CommanderPortrait | undefined {
  if (!portrait) return undefined
  return portrait.crop
    ? { ...portrait, crop: { ...portrait.crop } }
    : { source: portrait.source, id: portrait.id }
}
