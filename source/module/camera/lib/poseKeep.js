// The neutral camera pose: { position: { x, y, z }, yaw, pitch }. yaw and pitch in radians, position in metres.
// A partial pose (a mode's `start` setting) changes only the fields it holds; a field that is not a finite number is ignored.
const finite = (value) => typeof value === 'number' && Number.isFinite(value);

export const poseCreate = () => ({ position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 });

export function poseSet(target, source) {
  if (!source || typeof source !== 'object') return target;

  for (const axis of ['x', 'y', 'z']) {
    if (finite(source.position?.[axis])) target.position[axis] = source.position[axis];
  }
  if (finite(source.yaw))   target.yaw   = source.yaw;
  if (finite(source.pitch)) target.pitch = source.pitch;
  return target;
}

export const poseCopy = (pose) => poseSet(poseCreate(), pose);

export const poseSame = (a, b) =>
  Boolean(a && b) && a.yaw === b.yaw && a.pitch === b.pitch && ['x', 'y', 'z'].every((axis) => a.position[axis] === b.position[axis]);
