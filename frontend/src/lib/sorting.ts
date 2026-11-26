/** Header click cycle: none -> ascending -> descending -> none. Returns the new DRF `ordering` value. */
export function nextOrdering(current: string, sortKey: string): string {
  if (current === sortKey) return `-${sortKey}`
  if (current === `-${sortKey}`) return ''
  return sortKey
}
