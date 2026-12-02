/**
 * Frame-rate independence helper.
 * Splits one frame delta into equal sub-steps no longer than `maxStep`, so physics integrates
 * with (nearly) the same step size on a 20 fps and a 240 fps device.
 */
export function splitDelta(dt, maxStep = 1 / 60, maxSteps = 30) {
  if (!(dt > 0)) return { steps: 0, stepDt: 0 };
  const steps = Math.min(maxSteps, Math.max(1, Math.ceil(dt / maxStep - 1e-9)));
  return { steps, stepDt: dt / steps };
}
