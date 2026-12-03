export function transitionCheck(transitions, from, to) {
  if (from === to) return { ok: false, reason: `already in "${to}"` };

  const allowed = Object.hasOwn(transitions, from) ? transitions[from] : [];
  if (!allowed.includes(to)) return { ok: false, reason: `"${from}" cannot go to "${to}" (allowed: ${allowed.join(', ') || 'none'})` };

  return { ok: true };
}
