export default function busCreate({ errorEvent }, { onError = () => {} } = {}) {
  const handlers = new Map();

  function on(type, fn, scope) {
    if (typeof fn !== 'function') throw new TypeError(`bus: handler for "${type}" must be a function`);

    const entry = { fn };
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(entry);

    const off = () => handlers.get(type)?.delete(entry);
    scope?.add(off);
    return off;
  }

  function once(type, fn, scope) {
    const off = on(type, (payload, name) => { off(); fn(payload, name); }, scope);
    return off;
  }

  function off(type, fn) {
    for (const entry of handlers.get(type) ?? []) {
      if (entry.fn === fn) return handlers.get(type).delete(entry);
    }
    return false;
  }

  function emit(type, payload) {
    for (const entry of [...(handlers.get(type) ?? [])]) {
      try {
        entry.fn(payload, type);
      } catch (error) {
        onError(error, type);
        if (type !== errorEvent) emit(errorEvent, { type, error });
      }
    }
  }

  return { on, once, off, emit };
}
