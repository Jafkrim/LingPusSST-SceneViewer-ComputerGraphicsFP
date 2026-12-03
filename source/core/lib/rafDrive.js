// requestAnimationFrame driver. dt is in seconds and clamped to maxDelta (tab switches, breakpoints).
export function rafDrive({ onFrame, maxDelta, env = globalThis }) {
  let id   = null;
  let last = null;

  const tick = (ms) => {
    id = env.requestAnimationFrame(tick);

    const rawDt = last === null ? 0 : (ms - last) / 1000;
    last = ms;
    onFrame(Math.min(rawDt, maxDelta), rawDt);
  };

  return {
    start() {
      if (id !== null) return;
      last = null;
      id   = env.requestAnimationFrame(tick);
    },

    stop() {
      if (id === null) return;
      env.cancelAnimationFrame(id);
      id = null;
    },

    get running() {
      return id !== null;
    },
  };
}
