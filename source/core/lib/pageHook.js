// runs fn on page events, given as { window: [...], document: [...] }. Returns a function that removes them.
export function pageHook(env, events, fn) {
  const bound = [];

  for (const [target, names] of Object.entries(events)) {
    const emitter = env[target];
    if (!emitter?.addEventListener) continue;

    for (const name of names) {
      emitter.addEventListener(name, fn);
      bound.push([emitter, name]);
    }
  }

  return () => bound.forEach(([emitter, name]) => emitter.removeEventListener(name, fn));
}
