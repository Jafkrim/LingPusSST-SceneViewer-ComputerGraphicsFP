// Moves a walking body one frame through the world: slides along walls, steps up kerbs, stands on the ground, falls and jumps.
// Plain numbers in and out; the only thing it asks of the world is the spatial service (pushOut and groundAt), so it can be tested without three.js.
//
//   body    { x, y, z, vy, grounded }   y = feet (the ground under the body when grounded). Changed in place.
//   wish    { dx, dz, jump }            horizontal distance to move this frame in metres, and whether a jump is wanted
//   spatial the spatial service
//   config  radius, bodyHeight, stepHeight, snapDown, gravity, jumpSpeed, maxSlopeDeg, slideSpeed, maxStepLength, maxSubsteps (settings of Walk)
//   dt      seconds
//
// A frame is cut into substeps so a fast body cannot jump over a thin wall: each moves at most maxStepLength metres.
import { bodyShape } from './bodyShape.js';

const EPSILON = 1e-4;

export function bodyMove(body, wish, spatial, config, dt) {
  const length = Math.hypot(wish.dx, wish.dz);
  const steps  = Math.min(config.maxSubsteps, Math.max(1, Math.ceil(length / config.maxStepLength)));
  const shape  = bodyShape(config);
  const flat   = Math.cos((config.maxSlopeDeg * Math.PI) / 180);   // the smallest normal.y of a surface that can be stood on

  if (wish.jump && body.grounded) {
    body.vy       = config.jumpSpeed;
    body.grounded = false;
  }

  for (let i = 0; i < steps; i++) {
    body.x += wish.dx / steps;
    body.z += wish.dz / steps;
    slide(body, spatial, shape);
    fall(body, spatial, config, flat, dt / steps);
  }
}

// out of the walls: only the sideways part is kept (the ground is the business of fall), a push down means the head hit a ceiling
function slide(body, spatial, shape) {
  const pushed = spatial.pushOut({ x: body.x, y: body.y, z: body.z }, shape);
  if (!pushed.hit) return;

  body.x = pushed.x;
  body.z = pushed.z;
  if (pushed.y < body.y - EPSILON) body.vy = Math.min(body.vy, 0);
}

// gravity and ground: a ray from stepHeight above the feet down to just below where the feet will be
function fall(body, spatial, config, flat, dt) {
  if (!body.grounded) body.vy -= config.gravity * dt;

  const target = body.y + body.vy * dt;
  if (body.vy > 0) { body.y = target; return; }

  const reach = (body.y - target) + (body.grounded ? config.snapDown : 0);
  const hit   = spatial.groundAt({ x: body.x, y: body.y + config.stepHeight, z: body.z }, config.stepHeight + reach);

  // grounded: any surface in reach (step up or down onto it). Falling: only a surface the feet reach this step.
  if (!hit || !(body.grounded || hit.y >= target - EPSILON)) {
    body.y        = target;
    body.grounded = false;
    return;
  }

  body.y  = hit.y;
  body.vy = 0;

  if (hit.normal.y >= flat) {
    body.grounded = true;
    return;
  }
  // too steep to stand on: slide down it
  body.grounded = false;
  body.x += hit.normal.x * config.slideSpeed * dt;
  body.z += hit.normal.z * config.slideSpeed * dt;
}
