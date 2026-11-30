/** Sort items by an explicit id order; anything not listed keeps its default position after the listed ones. */
export function applyOrder<T extends { id: string }>(items: T[], ids?: string[]): T[] {
  if (!ids || ids.length === 0) return items
  const pos = new Map(ids.map((id, i) => [id, i]))
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (pos.get(a.it.id) ?? 1e9) - (pos.get(b.it.id) ?? 1e9) || a.i - b.i)
    .map((x) => x.it)
}
