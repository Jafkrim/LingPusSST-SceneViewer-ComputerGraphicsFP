// null when every required module is active in the mode, else a message naming the missing ones
export function moduleCheck(entry, activeIds) {
  const missing = entry.requires.filter((id) => !activeIds.has(id));
  if (!missing.length) return null;

  return `module "${entry.id}" requires ${missing.map((id) => `"${id}"`).join(', ')}, not active in this mode`;
}
