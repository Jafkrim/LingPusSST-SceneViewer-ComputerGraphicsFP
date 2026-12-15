// Degree angle normalization (-180, 180] and shortest angular distance helpers.
export function normalizeAngleDeg(deg) {
  let angle = deg % 360;
  if (angle > 180) angle -= 360;
  if (angle <= -180) angle += 360;
  return angle;
}

export function angularDistanceDeg(a, b) {
  return Math.abs(normalizeAngleDeg(a - b));
}
