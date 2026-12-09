// Surveyor editor camera: RMB Fly (WASD+QE + Shift/Alt + C/Z FOV zoom),
// Alt+LMB Orbit around selection centroid, Alt+RMB Pan, Alt+Scroll/Pinch Dolly, F smooth Focus.
import { Euler, Quaternion, Spherical, Vector3 } from 'three';
import { angleWrap }   from '../../../shared/math/angleWrap.js';
import { numberClamp } from '../../../shared/math/numberClamp.js';

export const appModes = ['editing'];

const DEG2RAD = Math.PI / 180;

let pose       = null;
let apiRef     = null;
let target     = null;
let flySession = false;
let focusGoal  = null;

const offsetVec = new Vector3();
const spherical = new Spherical();
const tmpEuler  = new Euler(0, 0, 0, 'YXZ');
const tmpQuat   = new Quaternion();
const tmpFwd    = new Vector3();
const tmpRight  = new Vector3();
const tmpUp     = new Vector3();
const tmpPos    = new Vector3();

function selectedObjects(ctx) {
  const editor = ctx.service.get('editor');
  const world  = ctx.service.get('world');
  if (!editor || !world) return [];
  return editor.selection.get()
    .map((id) => world.entity(id)?.object)
    .filter((obj) => obj && obj.parent);
}

function resolveCentroid(ctx) {
  const objs = selectedObjects(ctx);
  if (!objs.length) return null;
  const center = new Vector3();
  for (const obj of objs) {
    obj.updateWorldMatrix(true, false);
    obj.getWorldPosition(tmpPos);
    center.add(tmpPos);
  }
  return center.divideScalar(objs.length);
}

function resolveRadius(ctx, center) {
  const objs = selectedObjects(ctx);
  if (objs.length <= 1 || !center) return 0;
  let maxDist = 0;
  for (const obj of objs) {
    obj.getWorldPosition(tmpPos);
    maxDist = Math.max(maxDist, tmpPos.distanceTo(center));
  }
  return maxDist;
}

function poseQuat() {
  tmpEuler.set(pose.pitch, pose.yaw, pose.roll ?? 0, 'YXZ');
  return tmpQuat.setFromEuler(tmpEuler);
}

function setPoseLookAt(pivot) {
  tmpUp.set(0, 1, 0);
  const dx = pivot.x - pose.position.x;
  const dy = pivot.y - pose.position.y;
  const dz = pivot.z - pose.position.z;
  const horiz = Math.hypot(dx, dz);
  pose.yaw   = angleWrap(Math.atan2(-dx, -dz));
  pose.pitch = numberClamp(Math.atan2(dy, Math.max(1e-6, horiz)), -89 * DEG2RAD, 89 * DEG2RAD);
  pose.roll  = 0;
}

function isFlyActive(input, cfg) {
  const b = cfg.bindings;
  if (!input.down(b.flyEngage)) { flySession = false; return false; }
  if (flySession) return true;
  if (!input.down(b.orbitModifier)) { flySession = true; return true; }
  return false;
}

function isOrbitNavigating(input, cfg) {
  if (isFlyActive(input, cfg) || !input.down(cfg.bindings.orbitModifier)) return false;
  return Boolean((target && input.down(cfg.bindings.orbitRotate)) || input.down(cfg.bindings.orbitPan));
}

function syncCursorAndLock(ctx, input, cfg) {
  const fly  = isFlyActive(input, cfg);
  const alt  = input.down(cfg.bindings.orbitModifier);
  const orb  = Boolean(target) && input.down(cfg.bindings.orbitRotate);
  const pan  = input.down(cfg.bindings.orbitPan);
  const hide = fly || (!fly && alt && (orb || pan));

  input.setCursorHidden(hide);
  if (hide) input.lock.request();
  else input.lock.release();
}

function dollyTarget(factor, cfg) {
  if (!target) return;
  focusGoal = null;
  offsetVec.set(pose.position.x - target.x, pose.position.y - target.y, pose.position.z - target.z);
  const nextDist = numberClamp(offsetVec.length() * factor, cfg.minDistance, cfg.maxDistance);
  offsetVec.setLength(nextDist);
  pose.position.x = target.x + offsetVec.x;
  pose.position.y = target.y + offsetVec.y;
  pose.position.z = target.z + offsetVec.z;
}

export const serializeState = () => (target ? { target: { x: target.x, y: target.y, z: target.z } } : null);
export const restoreState   = (state) => {
  target = state?.target ? new Vector3(state.target.x, state.target.y, state.target.z) : null;
};

export function activate(ctx, api) {
  const input = ctx.service.require('input');
  pose        = api.pose;
  apiRef      = api;
  flySession  = false;
  focusGoal   = null;
  pose.roll   = 0;
  input.look();
  input.wheel();

  const initialCentroid = resolveCentroid(ctx);
  if (initialCentroid) target = initialCentroid;

  const cfgNow = () => ctx.settings.all();

  ctx.on('editor:selectionChanged', () => {
    const c = resolveCentroid(ctx);
    target  = c ?? null;
    syncCursorAndLock(ctx, input, cfgNow());
  });
  ctx.on('world:transformUpdated', () => {
    const c = resolveCentroid(ctx);
    if (c) target = c;
  });
  ctx.on('world:entityRemoved', () => {
    target = resolveCentroid(ctx);
  });

  ctx.on('input:action', ({ action }) => {
    const cfg = cfgNow();
    const b   = cfg.bindings;
    if (action === b.flyEngage) {
      if (!input.down(b.orbitModifier)) flySession = true;
      syncCursorAndLock(ctx, input, cfg);
    } else if (action === b.orbitModifier || action === b.orbitRotate || action === b.orbitPan) {
      if (action === b.orbitRotate) {
        const c = resolveCentroid(ctx);
        if (c) target = c;
      }
      syncCursorAndLock(ctx, input, cfg);
    } else if (action === b.focus) {
      const c = resolveCentroid(ctx);
      if (c) target = c;
      if (!target) return;
      const groupR    = resolveRadius(ctx, target);
      const focusDist = Math.max(cfg.minDistance, cfg.defaultFocusDistance, groupR * cfg.multiFocusRadiusMultiplier);
      tmpFwd.set(0, 0, -1).applyQuaternion(poseQuat());
      const goalPos   = target.clone().addScaledVector(tmpFwd, -focusDist);
      const goalHalfH = apiRef.projection() === 'orthographic'
        ? focusDist * Math.tan((apiRef.lens().fov * 0.5) * DEG2RAD)
        : null;
      focusGoal = { pos: goalPos, halfH: goalHalfH };
    } else if (action === b.cancel) {
      flySession = false;
      focusGoal  = null;
      syncCursorAndLock(ctx, input, cfg);
    }
  });

  ctx.on('input:actionUp', ({ action }) => {
    const cfg = cfgNow();
    const b   = cfg.bindings;
    if (action === b.flyEngage) {
      flySession = false;
      syncCursorAndLock(ctx, input, cfg);
    } else if (action === b.orbitModifier || action === b.orbitRotate || action === b.orbitPan) {
      syncCursorAndLock(ctx, input, cfg);
    }
  });

  ctx.on('input:wheel', ({ deltaY = 0, ctrlKey = false, altKey = false }) => {
    const cfg = cfgNow();
    if (apiRef.gizmoDragging() || isFlyActive(input, cfg) || deltaY === 0) return;
    if (!target) return;
    if (!(input.down(cfg.bindings.orbitModifier) || altKey || ctrlKey)) return;

    if (apiRef.projection() === 'orthographic') {
      const f = deltaY > 0 ? cfg.orthoWheelFactor : 1 / cfg.orthoWheelFactor;
      apiRef.orthoHalfHeight.set(apiRef.orthoHalfHeight.get() * f);
      return;
    }
    let mult = 1;
    if (input.down(cfg.bindings.sprint)) mult *= cfg.sprintMultiplier;
    const stepFactor = Math.pow(cfg.dollySpeed, mult);
    dollyTarget(deltaY > 0 ? stepFactor : 1 / stepFactor, cfg);
  });

  ctx.scope.add(() => {
    flySession = false;
    focusGoal  = null;
    input.setCursorHidden(false);
    input.lock.release();
    pose   = null;
    apiRef = null;
  });

  const obj = {
    isNavigating   : () => flySession || isFlyActive(input, cfgNow()) || isOrbitNavigating(input, cfgNow()),
    canResetFov    : () => isFlyActive(input, cfgNow()),
    getTarget      : () => (target ? { x: target.x, y: target.y, z: target.z } : null),
    onExternalPose : () => { focusGoal = null; },
  };
  return obj;
}

export function update(ctx, frame) {
  const input = ctx.service.require('input');
  const cfg   = ctx.settings.all();
  const b     = cfg.bindings;
  const dt    = frame.rawDt;
  const fly   = isFlyActive(input, cfg);

  // Smooth focus transition
  if (focusGoal) {
    if (fly || isOrbitNavigating(input, cfg) || apiRef.gizmoDragging()) {
      focusGoal = null;
    } else {
      const alpha = 1 - Math.exp(-Math.max(1, cfg.focusSmoothSpeed) * dt);
      pose.position.x += (focusGoal.pos.x - pose.position.x) * alpha;
      pose.position.y += (focusGoal.pos.y - pose.position.y) * alpha;
      pose.position.z += (focusGoal.pos.z - pose.position.z) * alpha;
      if (apiRef.projection() === 'orthographic' && typeof focusGoal.halfH === 'number') {
        const curH = apiRef.orthoHalfHeight.get();
        apiRef.orthoHalfHeight.set(curH + (focusGoal.halfH - curH) * alpha);
      }
      const dx = focusGoal.pos.x - pose.position.x;
      const dy = focusGoal.pos.y - pose.position.y;
      const dz = focusGoal.pos.z - pose.position.z;
      if (dx * dx + dy * dy + dz * dz < cfg.focusSnapEpsilonSq) {
        pose.position.x = focusGoal.pos.x;
        pose.position.y = focusGoal.pos.y;
        pose.position.z = focusGoal.pos.z;
        focusGoal = null;
      }
    }
  }

  // FOV zoom (fly-only by default so Z/X/C remain free in orbit)
  if ((fly || !cfg.zoomOnlyInFly) && apiRef.projection() === 'perspective') {
    const zoomIn  = input.down(b.zoomIn);
    const zoomOut = input.down(b.zoomOut);
    if (zoomIn !== zoomOut) {
      apiRef.requestFov((apiRef.fovTarget() ?? 60) + cfg.fovZoomSpeed * dt * (zoomIn ? -1 : 1));
    }
  }

  // Touch pinch dolly
  const wheel = input.wheel();
  if (!fly && target && wheel.pinch !== 0 && !apiRef.gizmoDragging()) {
    let mult = 1;
    if (input.down(b.sprint)) mult *= cfg.sprintMultiplier;
    const stepFactor = Math.pow(cfg.dollySpeed, mult * (Math.abs(wheel.pinch) / cfg.pinchDivisor));
    dollyTarget(wheel.pinch < 0 ? stepFactor : 1 / stepFactor, cfg);
  }

  // Smooth roll recovery
  if (Math.abs(pose.roll ?? 0) > 1e-4) {
    pose.roll *= Math.exp(-cfg.rollRecoverySpeed * dt);
    if (Math.abs(pose.roll) <= 1e-4) pose.roll = 0;
  }

  const look = input.look();

  // 1. Fly mode (RMB held without Alt)
  if (fly) {
    const minPitch = cfg.minPitchDeg * DEG2RAD;
    const maxPitch = cfg.maxPitchDeg * DEG2RAD;
    pose.yaw   = angleWrap(pose.yaw - look.x * cfg.lookSpeed);
    pose.pitch = numberClamp(pose.pitch - look.y * cfg.lookSpeed, minPitch, maxPitch);

    const q = poseQuat();
    tmpFwd.set(0, 0, -1).applyQuaternion(q);
    tmpRight.set(1, 0, 0).applyQuaternion(q);
    tmpUp.set(0, 1, 0);

    const fwdAmt = input.axis(b.back, b.forward);
    const rgtAmt = input.axis(b.left, b.right);
    const upAmt  = input.axis(b.down, b.up);

    const mx = tmpFwd.x * fwdAmt + tmpRight.x * rgtAmt;
    const my = tmpFwd.y * fwdAmt + tmpRight.y * rgtAmt + upAmt;
    const mz = tmpFwd.z * fwdAmt + tmpRight.z * rgtAmt;
    const len = Math.hypot(mx, my, mz);
    if (len > 0) {
      let spd = cfg.moveSpeed;
      if (input.down(b.sprint)) spd *= cfg.sprintMultiplier;
      if (input.down(b.slow))   spd *= cfg.slowMultiplier;
      const s = (spd * dt) / len;
      pose.position.x += mx * s;
      pose.position.y += my * s;
      pose.position.z += mz * s;
    }
    return;
  }

  // 2. Orbit / Pan mode (Alt + LMB / Alt + RMB)
  if (apiRef.gizmoDragging() || (look.x === 0 && look.y === 0)) return;

  if (input.down(b.orbitRotate) && target) {
    const minPhi = cfg.minPhiDeg * DEG2RAD;
    const maxPhi = cfg.maxPhiDeg * DEG2RAD;
    offsetVec.set(pose.position.x - target.x, pose.position.y - target.y, pose.position.z - target.z);
    spherical.setFromVector3(offsetVec);
    spherical.theta -= look.x * cfg.orbitSpeed;
    spherical.phi    = numberClamp(spherical.phi - look.y * cfg.orbitSpeed, minPhi, maxPhi);
    offsetVec.setFromSpherical(spherical);
    pose.position.x = target.x + offsetVec.x;
    pose.position.y = target.y + offsetVec.y;
    pose.position.z = target.z + offsetVec.z;
    setPoseLookAt(target);
  } else if (input.down(b.orbitPan)) {
    const q = poseQuat();
    tmpRight.set(1, 0, 0).applyQuaternion(q);
    tmpUp.set(0, 1, 0).applyQuaternion(q);
    const dist = target
      ? Math.max(cfg.minDistance, Math.hypot(pose.position.x - target.x, pose.position.y - target.y, pose.position.z - target.z))
      : cfg.fallbackPanDistance;
    const mult  = input.down(b.sprint) ? cfg.sprintMultiplier : 1;
    const scale = cfg.panSpeed * dist * mult;
    const dx = (-tmpRight.x * look.x + tmpUp.x * look.y) * scale;
    const dy = (-tmpRight.y * look.x + tmpUp.y * look.y) * scale;
    const dz = (-tmpRight.z * look.x + tmpUp.z * look.y) * scale;
    pose.position.x += dx;
    pose.position.y += dy;
    pose.position.z += dz;
    if (target && selectedObjects(ctx).length === 0) {
      target.x += dx;
      target.y += dy;
      target.z += dz;
    }
  }
}
