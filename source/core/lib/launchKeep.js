// the mode (and params) to enter right after a page reload, kept in the session store
export function launchKeep(space, key) {
  return {
    write: (mode, params = {}) => space.set(key, { mode, params }),

    take() {
      const value = space.get(key);
      if (value === null) return null;

      space.remove(key);
      return typeof value.mode === 'string' ? { mode: value.mode, params: value.params ?? {} } : null;
    },
  };
}
