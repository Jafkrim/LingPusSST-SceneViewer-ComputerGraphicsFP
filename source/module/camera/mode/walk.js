// Walk: first person on the ground. Look with the mouse (pointer lock), move with the move.* actions.
// The body stands on, and is stopped by, what the spatial service says is solid (the world host). Without any solid it moves freely and does not fall.
// The camera pose is the body's feet plus eyeHeight; the body itself (a capsule) is moved by lib/bodyMove.js.
import { bodyMove }      from '../lib/bodyMove.js';
import { bodyStand }     from '../lib/bodyStand.js';
import { angleWrap }     from '../../../shared/math/angleWrap.js';
import { numberClamp }   from '../../../shared/math/numberClamp.js';

export const appModes = ['playing'];

let pose = null;                                              // the host's neutral pose { position, yaw, pitch }: Walk changes it in place
const body = { x: 0, y: 0, z: 0, vy: 0, grounded: false };    // y = feet

// the spatial service, or null while there is nothing solid (an empty world: nothing to stand on)
function solid(ctx) {
  const spatial = ctx.service.get('spatial');
  return spatial && !spatial.empty() ? spatial : null;
}

function bodyAt(position, feet) {
  Object.assign(body, { x: position.x, y: feet, z: position.z, vy: 0, grounded: false });
}

// back to the scene's spawn point (its feet), looking where the PlayerStart looks. Without one: onto the ground below the body, seen from dropFrom metres up
function respawn(ctx, why) {
  const spawn = ctx.service.get('world')?.spawn();
  if (spawn) {
    ctx.log.info(`${why}: back to the spawn point`);
    bodyAt(spawn.position, spawn.position.y);
    pose.yaw = spawn.yaw;
    return;
  }

  const { dropFrom, voidY } = ctx.settings.all();
  const ground = solid(ctx)?.groundAt({ x: body.x, y: dropFrom, z: body.z }, dropFrom - voidY);
  ctx.log.warn(`${why}, and the scene has no spawn point: ${ground ? 'placed on the ground below' : 'nothing below, placed at height 0'}`);
  bodyAt(body, ground?.y ?? 0);
}

export function activate(ctx, api) {
  const input = ctx.service.require('input');
  pose = api.pose;

  input.look();   // drop mouse movement from before
  ctx.on('input:click', () => input.lock.request());
  input.lock.request();
  ctx.scope.add(() => { pose = null; input.lock.release(); });

  // the pose the host gave is the eyes; a saved pose that is inside geometry or over empty space (the scene changed) is not restored
  bodyAt(pose.position, pose.position.y - ctx.settings.get('eyeHeight'));
  const spatial = solid(ctx);
  if (spatial && ctx.settings.get('validatePose') && !bodyStand(body, spatial, ctx.settings.all())) respawn(ctx, 'the pose is inside geometry or over empty space');
  sync(ctx);
}

export function update(ctx, frame) {
  const input = ctx.service.require('input');
  const get   = ctx.settings.get;
  const keys  = get('bindings');

  const look = input.look();
  pose.yaw   = angleWrap(pose.yaw - look.x * get('lookSensitivity'));
  pose.pitch = numberClamp(pose.pitch - look.y * get('lookSensitivity'), -get('pitchLimit'), get('pitchLimit'));

  const forward = input.axis(keys.back, keys.forward);
  const strafe  = input.axis(keys.left, keys.right);
  const length  = Math.hypot(forward, strafe);
  const speed   = length > 0 ? get('speed') * (input.down(keys.sprint) ? get('sprintMultiplier') : 1) * frame.gameDt / length : 0;
  const wish    = {
    dx   : (-Math.sin(pose.yaw) * forward + Math.cos(pose.yaw) * strafe) * speed,
    dz   : (-Math.cos(pose.yaw) * forward - Math.sin(pose.yaw) * strafe) * speed,
    jump : input.down(keys.jump),
  };

  const spatial = solid(ctx);
  if (spatial) {
    bodyMove(body, wish, spatial, ctx.settings.all(), frame.gameDt);
    if (body.y < get('voidY')) respawn(ctx, 'the body fell out of the world');
  } else {
    body.x += wish.dx;
    body.z += wish.dz;
  }
  sync(ctx);
}

function sync(ctx) {
  pose.position.x = body.x;
  pose.position.y = body.y + ctx.settings.get('eyeHeight');
  pose.position.z = body.z;
}
// Walk has no private state yet (crouch would be: export const serializeState / restoreState, the host keeps it per scene)
