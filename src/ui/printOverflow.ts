export function overflowingPrintArea(root: ParentNode): string | null {
  const elements = root.querySelectorAll<HTMLElement>('article, input, .inline-filter-text')
  for (const element of elements) {
    if (element.tagName === 'INPUT' && !(element as HTMLInputElement).value) continue
    if (element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2) {
      return element.getAttribute('aria-label') ?? element.closest('article')?.getAttribute('aria-label') ?? 'card'
    }
  }
  return null
}
