// Hybrid Walk: feat/223 capsule body physics (stair step-up, slope slide, pose validation, respawn)
// layered with version-1 locomotion feel (accel/decel, turnAroundBoost, crouch, gait head-bob, inertia, landing spring).
import { angleWrap }     from '../../../shared/math/angleWrap.js';
import { numberClamp }   from '../../../shared/math/numberClamp.js';
import { bodyMove }      from '../lib/bodyMove.js';
import { bodyStand }     from '../lib/bodyStand.js';
import { walkFeelCreate } from '../lib/walkFeel.js';

export const appModes = ['playing', 'editing'];

let pose       = null;
let apiRef     = null;
let feel       = null;
let viewYaw    = 0;
let viewPitch  = 0;
let restoredCrouch = false;
const body     = { x: 0, y: 0, z: 0, vy: 0, grounded: false };

function solid(ctx) {
  const spatial = ctx.service.get('spatial');
  return spatial && !spatial.empty() ? spatial : null;
}

function bodyAt(position, feet) {
  Object.assign(body, { x: position.x, y: feet, z: position.z, vy: 0, grounded: false });
}

function respawn(ctx, why) {
  const spawn = ctx.service.get('world')?.spawn();
  if (spawn) {
    ctx.log.info(`${why}: back to the spawn point`);
    bodyAt(spawn.position, spawn.position.y);
    viewYaw = spawn.yaw;
    return;
  }
  const { dropFrom, voidY } = ctx.settings.all();
  const ground = solid(ctx)?.groundAt({ x: body.x, y: dropFrom, z: body.z }, dropFrom - voidY);
  ctx.log.warn(`${why}, and the scene has no spawn point: ${ground ? 'placed on the ground below' : 'nothing below, placed at height 0'}`);
  bodyAt(body, ground?.y ?? 0);
}

function canStandUp(ctx) {
  const spatial = solid(ctx);
  if (!spatial) return true;
  const fullEye = ctx.settings.get('eyeHeight');
  const room    = fullEye - (feel?.state.eyeHeight ?? fullEye);
  if (room <= 1e-3) return true;
  const head = { x: body.x, y: body.y + (feel?.state.eyeHeight ?? fullEye), z: body.z };
  return !spatial.raycast(head, { x: 0, y: 1, z: 0 }, room + 0.1);
}

export const serializeState = () => ({ crouched: feel ? feel.isCrouched() : false });
export const restoreState   = (state) => { restoredCrouch = Boolean(state?.crouched); };

export function activate(ctx, api) {
  const input = ctx.service.require('input');
  pose   = api.pose;
  apiRef = api;
  const cfg = ctx.settings.all();
  feel   = walkFeelCreate({ eyeHeight: cfg.eyeHeight });
  feel.setCrouched(restoredCrouch);
  restoredCrouch = false;

  viewYaw   = pose.yaw;
  viewPitch = pose.pitch;
  input.look();

  ctx.on('input:click', (payload) => {
    if (!payload?.overUi) input.lock.request();
  });
  ctx.on('input:action', ({ action }) => {
    if (action === ctx.settings.get('bindings').crouch) {
      if (feel.isCrouched() && !canStandUp(ctx)) return;
      feel.setCrouched(!feel.isCrouched());
    }
  });
  ctx.on('input:pointerDown', () => {
    const keys = ctx.settings.get('bindings');
    if (ctx.mode.current === 'editing' && input.down(keys.look)) {
      input.setCursorHidden(true);
      input.lock.request();
    }
  });
  ctx.on('input:pointerUp', () => {
    const keys = ctx.settings.get('bindings');
    if (ctx.mode.current === 'editing' && !input.down(keys.look)) {
      input.setCursorHidden(false);
    }
  });

  if (ctx.mode.current === 'playing') input.lock.request();

  ctx.scope.add(() => {
    if (pose && feel) {
      pose.position.x = body.x;
      pose.position.y = body.y + feel.state.eyeHeight;
      pose.position.z = body.z;
      pose.yaw   = viewYaw;
      pose.pitch = viewPitch;
      pose.roll  = 0;
    }
    input.setCursorHidden(false);
    input.lock.release();
    pose   = null;
    apiRef = null;
  });

  const startEye = feel.isCrouched() ? cfg.eyeHeight * (cfg.crouchEyeHeightRatio ?? 0.4) : cfg.eyeHeight;
  feel.state.eyeHeight = startEye;
  bodyAt(pose.position, pose.position.y - startEye);

  const spatial = solid(ctx);
  if (spatial && cfg.validatePose) {
    const ratio = feel.isCrouched() ? (cfg.crouchEyeHeightRatio ?? 0.4) : 1;
    const standCfg = { ...cfg, bodyHeight: cfg.bodyHeight * ratio };
    if (!bodyStand(body, spatial, standCfg)) respawn(ctx, 'the pose is inside geometry or over empty space');
  }
  pose.position.x = body.x;
  pose.position.y = body.y + feel.state.eyeHeight;
  pose.position.z = body.z;
}

export function update(ctx, frame) {
  const input = ctx.service.require('input');
  const get   = ctx.settings.get;
  const cfg   = ctx.settings.all();
  const keys  = cfg.bindings;
  const dt    = frame.gameDt;

  // FOV zoom (C/Z)
  const zoomIn  = input.down(keys.zoomIn);
  const zoomOut = input.down(keys.zoomOut);
  if (zoomIn !== zoomOut && apiRef?.projection?.() === 'perspective') {
    const base = apiRef.fovTarget?.() ?? 60;
    apiRef.requestFov(base + cfg.fovZoomSpeed * frame.rawDt * (zoomIn ? -1 : 1));
  }

  // Mouse look: always active while locked or holding look (or playing)
  const lookHeld   = input.lock.active || input.down(keys.look);
  const look       = input.look();
  if (lookHeld || ctx.mode.current === 'playing') {
    viewYaw   = angleWrap(viewYaw - look.x * cfg.lookSensitivity);
    viewPitch = numberClamp(viewPitch - look.y * cfg.lookSensitivity, -cfg.pitchLimit, cfg.pitchLimit);
  }
  if (ctx.mode.current === 'editing') input.setCursorHidden(lookHeld);

  const forward = input.axis(keys.back, keys.forward);
  const strafe  = input.axis(keys.left, keys.right);
  const length  = Math.hypot(forward, strafe);
  const normF   = length > 0 ? forward / length : 0;
  const normS   = length > 0 ? strafe / length : 0;

  const wishX = -Math.sin(viewYaw) * normF + Math.cos(viewYaw) * normS;
  const wishZ = -Math.cos(viewYaw) * normF - Math.sin(viewYaw) * normS;

  const speedCap = cfg.speed
    * (input.down(keys.sprint) ? cfg.sprintMultiplier : 1)
    * (input.down(keys.slow) ? (cfg.slowMultiplier ?? 0.4) : 1);

  const vel = feel.advanceVelocity({ dt, yaw: viewYaw, wishX, wishZ, speedCap, grounded: body.grounded, config: cfg });

  const beforeX        = body.x;
  const beforeZ        = body.z;
  const groundedBefore = body.grounded;
  const wantJump       = input.down(keys.jump) && feel.canJump(body.grounded);

  const crouchRatio = feel.isCrouched() ? (cfg.crouchEyeHeightRatio ?? 0.4) : 1;
  const moveCfg     = { ...cfg, bodyHeight: Math.max(cfg.radius * 2 + 0.05, cfg.bodyHeight * crouchRatio) };

  const spatial = solid(ctx);
  if (spatial) {
    bodyMove(body, { dx: vel.vx * dt, dz: vel.vz * dt, jump: wantJump }, spatial, moveCfg, dt);
    if (body.y < get('voidY')) respawn(ctx, 'the body fell out of the world');
  } else {
    if (wantJump) { body.vy = cfg.jumpSpeed; body.grounded = false; }
    body.x += vel.vx * dt;
    body.z += vel.vz * dt;
  }

  const tookJump    = groundedBefore && !body.grounded && body.vy > 0;
  const actualVx    = dt > 1e-6 ? (body.x - beforeX) / dt : 0;
  const actualVz    = dt > 1e-6 ? (body.z - beforeZ) / dt : 0;
  const actualSpeed = Math.hypot(actualVx, actualVz);

  const felt = feel.finishStep({
    dt,
    yaw       : viewYaw,
    actualVx,
    actualVz,
    actualSpeed,
    wishX,
    wishZ,
    grounded  : body.grounded,
    vy        : body.vy,
    tookJump,
    config    : cfg,
  });

  pose.position.x = body.x + felt.offsetX;
  pose.position.y = body.y + felt.eyeHeight + felt.offsetY;
  pose.position.z = body.z + felt.offsetZ;
  pose.yaw   = viewYaw;
  pose.pitch = numberClamp(viewPitch + felt.pitchOffset, -cfg.pitchLimit, cfg.pitchLimit);
  pose.roll  = felt.rollOffset;
}
