// builds the frame object handed to every update. One object is reused: modules must not keep it.
export function frameBuild({ clock, splitter }) {
  const frame = { frame: 0, mode: null, dt: 0, rawDt: 0, elapsed: 0, gameDt: 0, gameElapsed: 0, steps: 0, stepDt: 0, alpha: 0 };

  return (dt, rawDt, mode) => {
    const gameDt = clock.advance(dt);
    const split  = splitter.split(gameDt);

    frame.frame      += 1;
    frame.mode        = mode;
    frame.dt          = dt;
    frame.rawDt       = rawDt;
    frame.elapsed    += dt;
    frame.gameDt      = gameDt;
    frame.gameElapsed = clock.elapsed;
    frame.steps       = split.steps;
    frame.stepDt      = split.stepDt;
    frame.alpha       = split.alpha;
    return frame;
  };
}
