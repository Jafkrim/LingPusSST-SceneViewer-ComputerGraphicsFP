// turns game time into whole fixed steps. Past maxSteps the rest is dropped, so a stall cannot snowball.
export function stepSplit({ step, maxSteps }) {
  let acc = 0;

  return {
    split(gameDt) {
      acc += gameDt;

      let steps = Math.floor(acc / step);
      if (steps > maxSteps) {
        steps = maxSteps;
        acc   = 0;
      } else {
        acc -= steps * step;
      }
      return { steps, stepDt: step, alpha: acc / step };
    },

    reset() {
      acc = 0;
    },
  };
}
