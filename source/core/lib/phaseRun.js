// runs the updates of one phase in order and returns the time it took. One module's error never stops the rest.
export function phaseRun(phase, active, frame, { now, onError }) {
  const started = now();

  for (const item of active) {
    if (item.phase !== phase || item.live === false) continue;
    try {
      item.update(frame);
    } catch (error) {
      onError(item, error);
    }
  }
  return now() - started;
}
