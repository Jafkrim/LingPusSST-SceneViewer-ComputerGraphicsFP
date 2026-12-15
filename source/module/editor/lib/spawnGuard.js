// Keeps the scene's spawn entity (the category named by the world setting `spawnCategory`) out of destructive selection commands.
// Returns the ids the command may act on and the ids it must leave alone.
export function spawnGuardSplit(world, ids, enabled) {
  if (!enabled) return { allowed: [...ids], protectedIds: [] };
  const spawnCategory = world.spawnCategory();
  const allowed = [];
  const protectedIds = [];
  for (const id of ids) {
    (world.entity(id)?.data?.category === spawnCategory ? protectedIds : allowed).push(id);
  }
  return { allowed, protectedIds };
}
