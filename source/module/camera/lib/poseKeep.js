// Neutral camera pose: { position: { x, y, z }, yaw, pitch, roll }.
// yaw/pitch/roll in radians (YXZ Euler order), position in metres.
const finite = (value) => typeof value === 'number' && Number.isFinite(value);

export const poseCreate = () => ({ position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, roll: 0 });

export function poseSet(target, source) {
  if (!source || typeof source !== 'object') return target;
  for (const axis of ['x', 'y', 'z']) {
    if (finite(source.position?.[axis])) target.position[axis] = source.position[axis];
  }
  if (finite(source.yaw))   target.yaw   = source.yaw;
  if (finite(source.pitch)) target.pitch = source.pitch;
  if (finite(source.roll))  target.roll  = source.roll;
  return target;
}

export const poseCopy = (pose) => poseSet(poseCreate(), pose);

export const poseSame = (a, b) =>
  Boolean(a && b) &&
  a.yaw === b.yaw &&
  a.pitch === b.pitch &&
  (a.roll ?? 0) === (b.roll ?? 0) &&
  ['x', 'y', 'z'].every((axis) => a.position[axis] === b.position[axis]);
