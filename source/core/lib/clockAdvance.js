// game time: real dt scaled by timeScale, frozen while paused. No calendar.
export function clockAdvance({ timeScale }) {
  const state = { timeScale, paused: false, elapsed: 0 };

  return {
    advance(dt) {
      const gameDt = state.paused ? 0 : dt * state.timeScale;
      state.elapsed += gameDt;
      return gameDt;
    },

    get elapsed() { return state.elapsed; },
    get paused()  { return state.paused; },
    set paused(value) { state.paused = Boolean(value); },

    get timeScale() { return state.timeScale; },
    set timeScale(value) {
      if (!Number.isFinite(value) || value < 0) throw new RangeError(`clock: timeScale must be a number >= 0, got ${value}`);
      state.timeScale = value;
    },
  };
}
