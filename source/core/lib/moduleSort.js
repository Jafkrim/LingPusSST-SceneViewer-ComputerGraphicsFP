// phase order, then index, then id. No dependency graph.
export function moduleSort(entries, phases) {
  const rank = new Map(phases.map((phase, i) => [phase, i]));
  const text = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  return [...entries].sort((a, b) => rank.get(a.phase) - rank.get(b.phase) || a.index - b.index || text(a.id, b.id));
}
