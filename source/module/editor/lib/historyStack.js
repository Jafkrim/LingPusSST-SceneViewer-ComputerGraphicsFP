// Bounded scene-snapshot undo/redo stack for the editor host.
export function historyStackCreate({ maxEntries = 40 } = {}) {
  const limit = Math.max(2, Number(maxEntries) || 40);
  const stack = [];
  let cursor  = -1;

  const current = () => (cursor >= 0 && cursor < stack.length ? stack[cursor] : null);

  return {
    reset(snapshot = null) {
      stack.length = 0;
      cursor = -1;
      if (snapshot != null) {
        stack.push(snapshot);
        cursor = 0;
      }
    },

    push(snapshot) {
      if (snapshot == null) return false;
      const cur = current();
      if (cur && cur.hash === snapshot.hash) return false;
      if (cursor < stack.length - 1) stack.splice(cursor + 1);
      stack.push(snapshot);
      if (stack.length > limit) {
        stack.shift();
      }
      cursor = stack.length - 1;
      return true;
    },

    canUndo : () => cursor > 0,
    canRedo : () => cursor >= 0 && cursor < stack.length - 1,
    size    : () => stack.length,

    undo() {
      if (cursor <= 0) return null;
      cursor -= 1;
      return stack[cursor];
    },

    redo() {
      if (cursor < 0 || cursor >= stack.length - 1) return null;
      cursor += 1;
      return stack[cursor];
    },
  };
}
