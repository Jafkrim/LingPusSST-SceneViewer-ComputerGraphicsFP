// Drone camera mode: quadcopter rotational inertia, 3D thrust + drag + active braking,
// spring-damped pitch/roll banking tilt + yaw bank, sphere collision bounce, FOV zoom.
import { Euler, Quaternion, Vector3 } from 'three';
import { angleWrap }   from '../../../shared/math/angleWrap.js';
import { numberClamp } from '../../../shared/math/numberClamp.js';

export const appModes = ['editing'];

const DEG2RAD = Math.PI / 180;

let pose          = null;
let apiRef        = null;
let targetYaw     = 0;
let targetPitch   = 0;
let baseYaw       = 0;
let basePitch     = 0;
let yawVel        = 0;
let pitchVel      = 0;
let tiltPitch     = 0;
let tiltRoll      = 0;
let tiltPitchVel  = 0;
let tiltRollVel   = 0;
let speedScale    = 1;

const velocity      = new Vector3();
const currentThrust = new Vector3();
const aimQuat       = new Quaternion();
const tmpEuler      = new Euler(0, 0, 0, 'YXZ');
const fwdDir        = new Vector3();
const rightDir      = new Vector3();
const upDir         = new Vector3();
const desiredThrust = new Vector3();
const planarVel     = new Vector3();
const upVel         = new Vector3();

function solid(ctx) {
  const spatial = ctx.service.get('spatial');
  return spatial && !spatial.empty() ? spatial : null;
}

export function activate(ctx, api) {
  const input = ctx.service.require('input');
  pose        = api.pose;
  apiRef      = api;
  baseYaw     = targetYaw   = pose.yaw;
  basePitch   = targetPitch = pose.pitch;
  yawVel      = pitchVel    = 0;
  tiltPitch   = tiltRoll    = tiltPitchVel = tiltRollVel = 0;
  speedScale  = 1;
  velocity.set(0, 0, 0);
  currentThrust.set(0, 0, 0);
  input.look();

  ctx.on('input:click', (payload) => {
    if (!payload?.overUi) input.lock.request();
  });
  ctx.on('input:pointerDown', () => {
    if (input.down(ctx.settings.get('bindings').look)) {
      input.setCursorHidden(true);
      input.lock.request();
    }
  });
  ctx.on('input:pointerUp', () => {
    if (!input.down(ctx.settings.get('bindings').look)) input.setCursorHidden(false);
  });

  ctx.scope.add(() => {
    if (pose) {
      pose.yaw   = baseYaw;
      pose.pitch = basePitch;
      pose.roll  = 0;
    }
    input.setCursorHidden(false);
    input.lock.release();
    pose   = null;
    apiRef = null;
  });
}

function stepFlight(ctx, cfg, input, dt) {
  const b        = cfg.bindings;
  const minPitch = cfg.minPitchDeg * DEG2RAD;
  const maxPitch = cfg.maxPitchDeg * DEG2RAD;

  const damping   = Math.max(1, cfg.angularDamping);
  const stiffness = damping * damping * cfg.stiffnessFactor;
  const yawAcc    = (targetYaw - baseYaw) * stiffness - yawVel * damping;
  const pitchAcc  = (targetPitch - basePitch) * stiffness - pitchVel * damping;
  yawVel   += yawAcc * dt;
  pitchVel += pitchAcc * dt;
  baseYaw   = angleWrap(baseYaw + yawVel * dt);
  targetYaw = baseYaw + angleWrap(targetYaw - baseYaw);
  basePitch = numberClamp(basePitch + pitchVel * dt, minPitch, maxPitch);

  tmpEuler.set(basePitch, baseYaw, 0, 'YXZ');
  aimQuat.setFromEuler(tmpEuler);
  fwdDir.set(0, 0, -1).applyQuaternion(aimQuat).normalize();
  rightDir.set(1, 0, 0).applyQuaternion(aimQuat).normalize();
  upDir.set(0, 1, 0).applyQuaternion(aimQuat).normalize();

  const fwdIn  = input.axis(b.back, b.forward);
  const strIn  = input.axis(b.left, b.right);
  const vertIn = input.axis(b.down, b.up);
  const pLen   = Math.hypot(strIn, fwdIn);
  const pX     = pLen > 1 ? strIn / pLen : strIn;
  const pY     = pLen > 1 ? fwdIn / pLen : fwdIn;

  let targetMult = 1;
  if (input.down(b.sprint)) targetMult *= cfg.sprintMultiplier;
  if (input.down(b.slow))   targetMult *= cfg.slowMultiplier;
  speedScale += (targetMult - speedScale) * (1 - Math.exp(-cfg.speedScaleResponse * dt));

  const maxH = cfg.maxHorizontalSpeed * speedScale;
  const maxV = cfg.maxVerticalSpeed * speedScale;

  desiredThrust.set(0, 0, 0)
    .addScaledVector(fwdDir, pY * cfg.horizontalAccel * speedScale)
    .addScaledVector(rightDir, pX * cfg.horizontalAccel * speedScale)
    .addScaledVector(upDir, vertIn * cfg.verticalAccel * speedScale);

  const motorRate = Math.max(cfg.minMotorResponse, cfg.tiltResponsiveness * cfg.motorResponseFactor);
  currentThrust.lerp(desiredThrust, 1 - Math.exp(-motorRate * dt));
  velocity.addScaledVector(currentThrust, dt);

  const upSpd = velocity.dot(upDir);
  upVel.copy(upDir).multiplyScalar(upSpd);
  planarVel.copy(velocity).sub(upVel);

  const brakeH = cfg.brakeHorizontal * (1 - Math.min(1, pLen));
  const brakeV = cfg.brakeVertical * (vertIn === 0 ? 1 : 0);
  planarVel.multiplyScalar(Math.exp(-(cfg.horizontalDrag + brakeH) * dt));
  upVel.multiplyScalar(Math.exp(-(cfg.verticalDrag + brakeV) * dt));

  const overBlend = 1 - Math.exp(-cfg.overspeedDamping * dt);
  const pSpd = planarVel.length();
  if (pSpd > maxH) planarVel.setLength(pSpd + (maxH - pSpd) * overBlend);
  const curUp = upVel.dot(upDir);
  if (Math.abs(curUp) > maxV) {
    const nxtUp = curUp + (Math.sign(curUp) * maxV - curUp) * overBlend;
    upVel.copy(upDir).multiplyScalar(nxtUp);
  }
  velocity.copy(planarVel).add(upVel);

  // Quadcopter attitude tilt + yaw bank
  const baseSprint = Math.max(1, cfg.sprintMultiplier);
  const accelRef   = Math.max(0.01, cfg.horizontalAccel * baseSprint);
  const speedRef   = Math.max(0.01, cfg.maxHorizontalSpeed * baseSprint);
  const maxTiltRad = cfg.maxTiltDeg * DEG2RAD;
  const accelW     = numberClamp(cfg.tiltAccelWeight, 0, 1);

  const tFwd = currentThrust.dot(fwdDir) / accelRef;
  const tRgt = currentThrust.dot(rightDir) / accelRef;
  const vFwd = planarVel.dot(fwdDir) / speedRef;
  const vRgt = planarVel.dot(rightDir) / speedRef;

  const desiredTPitch = -numberClamp(tFwd * accelW + vFwd * (1 - accelW), -1, 1) * maxTiltRad;
  const yawBank       = numberClamp(yawVel * cfg.yawBankFactor, -cfg.yawBankMaxRatio, cfg.yawBankMaxRatio) * maxTiltRad;
  const desiredTRoll  = -numberClamp(tRgt * accelW + vRgt * (1 - accelW), -1, 1) * maxTiltRad + yawBank;

  const omega = Math.max(1, cfg.tiltResponsiveness);
  const k     = omega * omega;
  const c     = 2 * cfg.tiltDamping * omega;
  tiltPitchVel += ((desiredTPitch - tiltPitch) * k - tiltPitchVel * c) * dt;
  tiltRollVel  += ((desiredTRoll - tiltRoll) * k - tiltRollVel * c) * dt;
  tiltPitch    += tiltPitchVel * dt;
  tiltRoll     += tiltRollVel * dt;

  pose.position.x += velocity.x * dt;
  pose.position.y += velocity.y * dt;
  pose.position.z += velocity.z * dt;

  const spatial = solid(ctx);
  if (spatial) {
    const r = cfg.collisionRadius;
    const pushed = spatial.pushOut(pose.position, { radius: r, low: 0, high: 0 });
    if (pushed.hit) {
      pose.position.x = pushed.x;
      pose.position.y = pushed.y;
      pose.position.z = pushed.z;
      velocity.multiplyScalar(cfg.collisionBounce);
    }
  }

  pose.yaw   = baseYaw;
  pose.pitch = numberClamp(basePitch + tiltPitch, -Math.PI * 0.495, Math.PI * 0.495);
  pose.roll  = tiltRoll;
}

export function update(ctx, frame) {
  const input = ctx.service.require('input');
  const cfg   = ctx.settings.all();
  const b     = cfg.bindings;

  // FOV zoom
  const zoomIn  = input.down(b.zoomIn);
  const zoomOut = input.down(b.zoomOut);
  if (zoomIn !== zoomOut && apiRef.projection() === 'perspective') {
    apiRef.requestFov((apiRef.fovTarget() ?? 60) + cfg.fovZoomSpeed * frame.rawDt * (zoomIn ? -1 : 1));
  }

  // Mouse look
  const lookActive = input.lock.active || input.down(b.look);
  const look       = input.look();
  if (lookActive) {
    const minPitch = cfg.minPitchDeg * DEG2RAD;
    const maxPitch = cfg.maxPitchDeg * DEG2RAD;
    targetYaw   -= look.x * cfg.lookSpeed;
    targetPitch  = numberClamp(targetPitch - look.y * cfg.lookSpeed, minPitch, maxPitch);
  }
  input.setCursorHidden(lookActive);

  // Frame-rate independent substeps
  const dt       = Math.min(frame.rawDt, 0.05);
  const distEst  = velocity.length() * dt;
  const substeps = Math.min(cfg.maxSubsteps, Math.max(1, Math.ceil(distEst / Math.max(0.05, cfg.maxStepLength))));
  const stepDt   = dt / substeps;
  for (let i = 0; i < substeps; i += 1) stepFlight(ctx, cfg, input, stepDt);
}
