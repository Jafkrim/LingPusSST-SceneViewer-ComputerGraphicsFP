// Can a body stand here? True when its capsule is not inside geometry and there is ground below it within validateDrop metres.
// Used to check a pose that was saved earlier: the scene may have changed since, and a pose inside a wall or over a hole must not be restored.
//   body: { x, y, z } with y = feet. spatial: the spatial service. config: the settings of Walk.
import { bodyShape } from './bodyShape.js';

export function bodyStand(body, spatial, config) {
  if (spatial.pushOut({ x: body.x, y: body.y, z: body.z }, bodyShape(config)).hit) return false;
  return spatial.groundAt({ x: body.x, y: body.y + config.stepHeight, z: body.z }, config.stepHeight + config.validateDrop) !== null;
}
