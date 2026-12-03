import { frameBuild } from './lib/frameBuild.js';
import { phaseRun }   from './lib/phaseRun.js';
import { rafDrive }   from './lib/rafDrive.js';
import { stepSplit }  from './lib/stepSplit.js';

export default function loopRun({ phases, maxDelta, step, maxSteps, maxErrors }, { clock, active, mode, phasesFor, onFail, log, env, now }) {
  const build   = frameBuild({ clock, splitter: stepSplit({ step, maxSteps }) });
  const timings = Object.fromEntries(phases.map((phase) => [phase, 0]));
  const errors  = new Map();
  let erroredNow = new Set();

  const onError = (item, error) => {
    log.error(`module "${item.id}" threw in ${item.phase}: ${error instanceof Error ? error.message : error}`);
    erroredNow.add(item.id);

    const count = (errors.get(item.id) ?? 0) + 1;
    errors.set(item.id, count);
    if (count >= maxErrors) {
      errors.delete(item.id);
      onFail(item.id, error);
    }
  };

  // one frame. The driver calls it every animation frame; tests and headless runs call it directly.
  function tick(dt, rawDt = dt) {
    const current = mode();
    const frame   = build(dt, rawDt, current);
    const allowed = phasesFor(current);
    const modules = active();
    erroredNow = new Set();

    for (const phase of phases) {
      if (allowed && !allowed.includes(phase)) {
        timings[phase] = 0;
        continue;
      }
      timings[phase] = phaseRun(phase, modules, frame, { now, onError });
    }

    for (const id of errors.keys()) {
      if (!erroredNow.has(id)) errors.delete(id);
    }
    return frame;
  }

  const driver = rafDrive({ onFrame: (dt, rawDt) => tick(dt, rawDt), maxDelta, env });

  return {
    tick,
    clock,
    timings,
    start   : driver.start,
    stop    : driver.stop,
    get running() { return driver.running; },
  };
}
