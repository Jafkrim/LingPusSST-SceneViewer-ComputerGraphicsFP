// localStorage that never throws: blocked storage, quota and private mode all become null / false
export function storageWrap(getStorage) {
  const storage = () => {
    try {
      return getStorage() ?? null;
    } catch {
      return null;
    }
  };

  return {
    get(key) {
      try {
        return storage()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },

    set(key, value) {
      try {
        const target = storage();
        if (!target) return false;
        target.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },

    remove(key) {
      try {
        storage()?.removeItem(key);
      } catch { /* nothing to do */ }
    },
  };
}
