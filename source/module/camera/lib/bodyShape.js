// The capsule a walking body occupies, in the form the spatial service takes: { radius, low, high }.
// low and high are the heights of the two sphere centres above the feet. The bottom sphere is lifted by stepHeight, so a floor,
// a kerb or a stair no higher than that is never a wall: the ground check lifts the body over it instead.
//   config: { radius, bodyHeight, stepHeight } (the settings of Walk)
export function bodyShape({ radius, bodyHeight, stepHeight }) {
  const low = stepHeight + radius;
  return { radius, low, high: Math.max(low, bodyHeight - radius) };
}
