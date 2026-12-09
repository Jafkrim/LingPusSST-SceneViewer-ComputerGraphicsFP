// Stateful locomotion feel for hybrid Walk mode: acceleration/deceleration, turn-around braking boost,
// crouch eye-height easing, gait-keyframe head bob, inertia lean/head-lag, idle breathing, and landing spring.
import { numberClamp } from '../../../shared/math/numberClamp.js';

const DEG2RAD = Math.PI / 180;

export function sampleGait(gaits, ratio) {
  const list = Array.isArray(gaits) ? gaits : [];
  if (list.length === 0) return { stepsPerSecond: 0, amplitude: 0 };
  if (ratio <= list[0].speedRatio) {
    return { stepsPerSecond: list[0].stepsPerSecond, amplitude: list[0].amplitude };
  }
  for (let i = 1; i < list.length; i += 1) {
    const hi = list[i];
    if (ratio <= hi.speedRatio) {
      const lo = list[i - 1];
      const t  = (ratio - lo.speedRatio) / Math.max(1e-6, hi.speedRatio - lo.speedRatio);
      return {
        stepsPerSecond : lo.stepsPerSecond + (hi.stepsPerSecond - lo.stepsPerSecond) * t,
        amplitude      : lo.amplitude + (hi.amplitude - lo.amplitude) * t,
      };
    }
  }
  const last = list[list.length - 1];
  return { stepsPerSecond: last.stepsPerSecond, amplitude: last.amplitude };
}

function rotateXZ(x, z, yawDelta) {
  if (!yawDelta) return { x, z };
  const c = Math.cos(yawDelta);
  const s = Math.sin(yawDelta);
  return { x: x * c + z * s, z: -x * s + z * c };
}

export function walkFeelCreate({ eyeHeight = 1.7 } = {}) {
  const state = {
    vx            : 0,
    vz            : 0,
    prevVx        : 0,
    prevVz        : 0,
    accelX        : 0,
    accelZ        : 0,
    crouched      : false,
    eyeHeight     : eyeHeight,
    jumpCooldown  : 0,
    wasGrounded   : false,
    airMinVy      : 0,
    kickY         : 0,
    kickVel       : 0,
    bobPhase      : 0,
    bobAmount     : 0,
    stepHz        : 0,
    idleTime      : 0,
    leanRoll      : 0,
    leanPitch     : 0,
    inertiaRoll   : 0,
    lastYaw       : null,
  };

  function reset(nextEyeHeight = eyeHeight) {
    state.vx = state.vz = state.prevVx = state.prevVz = 0;
    state.accelX = state.accelZ = 0;
    state.crouched = false;
    state.eyeHeight = nextEyeHeight;
    state.jumpCooldown = 0;
    state.wasGrounded = false;
    state.airMinVy = 0;
    state.kickY = state.kickVel = 0;
    state.bobPhase = state.bobAmount = state.stepHz = 0;
    state.leanRoll = state.leanPitch = state.inertiaRoll = 0;
    state.lastYaw = null;
  }

  function advanceVelocity({ dt, yaw, wishX, wishZ, speedCap, grounded, config }) {
    const yawDelta = state.lastYaw === null ? 0 : yaw - state.lastYaw;
    state.lastYaw  = yaw;

    // Carry horizontal momentum around with mouse yaw on the ground so smooth turns don't trigger fake braking.
    if (grounded && yawDelta !== 0) {
      const hv = rotateXZ(state.vx, state.vz, yawDelta);
      const pv = rotateXZ(state.prevVx, state.prevVz, yawDelta);
      const av = rotateXZ(state.accelX, state.accelZ, yawDelta);
      state.vx = hv.x;     state.vz = hv.z;
      state.prevVx = pv.x; state.prevVz = pv.z;
      state.accelX = av.x; state.accelZ = av.z;
    }

    const crouchTarget = state.crouched
      ? config.eyeHeight * (config.crouchEyeHeightRatio ?? 0.55)
      : config.eyeHeight;
    const eyeBlend = 1 - Math.exp(-(config.crouchSpeed ?? 12) * Math.min(dt, 0.05));
    state.eyeHeight += (crouchTarget - state.eyeHeight) * eyeBlend;
    if (Math.abs(crouchTarget - state.eyeHeight) < 1e-4) state.eyeHeight = crouchTarget;

    const crouchMult = state.crouched ? (config.crouchSpeedMultiplier ?? 0.55) : 1;
    const targetVx   = wishX * speedCap * crouchMult;
    const targetVz   = wishZ * speedCap * crouchMult;
    const hasInput   = Math.hypot(wishX, wishZ) > 0;
    const air        = grounded ? 1 : (config.airControl ?? 0.45);
    const opposing   = hasInput && (state.vx * targetVx + state.vz * targetVz < 0);
    const turnBoost  = opposing ? (config.turnAroundBoost ?? 1.7) : 1;
    const rate       = (hasInput ? (config.acceleration ?? 40) : (config.deceleration ?? 48)) * turnBoost * air;
    const maxStep    = rate * Math.min(dt, 0.05);

    const dvx = targetVx - state.vx;
    const dvz = targetVz - state.vz;
    const dlen = Math.hypot(dvx, dvz);
    if (dlen > maxStep && dlen > 1e-6) {
      const k = maxStep / dlen;
      state.vx += dvx * k;
      state.vz += dvz * k;
    } else {
      state.vx = targetVx;
      state.vz = targetVz;
    }

    state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);
    return { vx: state.vx, vz: state.vz, eyeHeight: state.eyeHeight };
  }

  function finishStep({ dt, yaw, actualVx, actualVz, actualSpeed, wishX, wishZ, grounded, vy, tookJump, config }) {
    const clampedDt = Math.min(dt, 0.05);
    const bob       = config.bob ?? {};

    // Bleed blocked wall velocity so sliding against walls doesn't accumulate hidden momentum.
    if (clampedDt > 0 && actualSpeed + 1e-3 < Math.hypot(state.vx, state.vz)) {
      state.vx = actualVx;
      state.vz = actualVz;
    }

    if (tookJump) {
      state.kickVel += bob.jumpTakeoffImpulse ?? -2.2;
    }

    if (!grounded) state.airMinVy = Math.min(state.airMinVy, vy);
    if (grounded && !state.wasGrounded) {
      state.jumpCooldown = config.jumpCooldown ?? 0.5;
      if (state.airMinVy < -1) {
        const maxImpulse = bob.maxLandImpulse ?? 1.6;
        const impulse    = Math.min(Math.abs(state.airMinVy) * (bob.landImpulseScale ?? 0.3), maxImpulse);
        state.kickVel -= impulse;
        const loss = numberClamp(impulse / Math.max(1e-6, maxImpulse), 0, 1) * (bob.landSpeedLoss ?? 0.35);
        state.vx *= 1 - loss;
        state.vz *= 1 - loss;
      }
    }
    if (grounded) state.airMinVy = 0;
    state.wasGrounded = grounded;

    // Damped spring vertical eye kick.
    const omega = bob.springFrequency ?? 13;
    const zeta  = bob.springDamping ?? 0.55;
    state.kickVel += (-state.kickY * omega * omega - 2 * zeta * omega * state.kickVel) * clampedDt;
    state.kickY   += state.kickVel * clampedDt;
    const maxOff  = bob.maxOffset ?? 0.14;
    state.kickY   = numberClamp(state.kickY, -maxOff, maxOff * 0.4);

    // Gait-driven cadence + amplitude lookup by speed ratio relative to walk base speed.
    const ratio = grounded && bob.enabled !== false ? actualSpeed / Math.max(0.01, config.speed ?? 4.5) : 0;
    const gait  = sampleGait(bob.gaits, ratio);
    const ampBlend     = 1 - Math.exp(-(bob.blendSpeed ?? 7) * clampedDt);
    const cadenceBlend = 1 - Math.exp(-(bob.cadenceSmoothing ?? 9) * clampedDt);
    state.bobAmount += (gait.amplitude - state.bobAmount) * ampBlend;
    state.stepHz    += (gait.stepsPerSecond - state.stepHz) * cadenceBlend;

    if (grounded) state.bobPhase += state.stepHz * Math.PI * clampedDt;
    const amp = state.bobAmount;

    const vert     = -(0.5 - 0.5 * Math.cos(state.bobPhase * 2)) * (bob.verticalAmplitude ?? 0.016) * amp;
    const sway     = Math.sin(state.bobPhase) * (bob.lateralAmplitude ?? 0.009) * amp;
    const rollBob  = Math.sin(state.bobPhase) * (bob.rollAmplitudeDeg ?? 0.16) * DEG2RAD * amp;
    const pitchBob = Math.cos(state.bobPhase * 2) * (bob.pitchAmplitudeDeg ?? 0.07) * DEG2RAD * amp;

    state.idleTime += clampedDt;
    const idleW  = 1 - numberClamp(state.bobAmount, 0, 1);
    const breath = Math.sin(state.idleTime * Math.PI * 2 * (bob.idleBreathHz ?? 0.22)) * (bob.idleBreathAmplitude ?? 0.0035) * idleW;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX   = -Math.sin(yaw);
    const fwdZ   = -Math.cos(yaw);

    const strafe     = grounded ? numberClamp(wishX * rightX + wishZ * rightZ, -1, 1) : 0;
    const leanTarget = -strafe * (bob.strafeLeanDeg ?? 0.6) * DEG2RAD * (bob.enabled === false ? 0 : 1);
    state.leanRoll  += (leanTarget - state.leanRoll) * (1 - Math.exp(-(bob.leanSpeed ?? 6) * clampedDt));

    let lagX = 0;
    let lagZ = 0;
    if (clampedDt > 0 && bob.enabled !== false) {
      const ax = (state.vx - state.prevVx) / clampedDt;
      const az = (state.vz - state.prevVz) / clampedDt;
      const ab = 1 - Math.exp(-(bob.inertiaResponse ?? 12) * clampedDt);
      state.accelX += (ax - state.accelX) * ab;
      state.accelZ += (az - state.accelZ) * ab;

      const weight   = grounded ? 1 : (bob.airInertiaScale ?? 0.3);
      const accelFwd = state.accelX * fwdX + state.accelZ * fwdZ;
      const accelRgt = state.accelX * rightX + state.accelZ * rightZ;
      const maxLean  = (bob.maxInertiaLeanDeg ?? 1.6) * DEG2RAD;
      const pTarget  = numberClamp(-accelFwd * (bob.inertiaPitchDegPerAccel ?? 0.05) * DEG2RAD, -maxLean, maxLean) * weight;
      const rTarget  = numberClamp(-accelRgt * (bob.inertiaRollDegPerAccel ?? 0.04) * DEG2RAD, -maxLean, maxLean) * weight;
      const ib       = 1 - Math.exp(-(bob.inertiaLeanSpeed ?? 10) * clampedDt);
      state.leanPitch   += (pTarget - state.leanPitch) * ib;
      state.inertiaRoll += (rTarget - state.inertiaRoll) * ib;

      const lag    = (bob.inertiaHeadLagMeters ?? 0.0018) * weight;
      const maxLag = bob.maxHeadLag ?? 0.05;
      lagX = numberClamp(-state.accelX * lag, -maxLag, maxLag);
      lagZ = numberClamp(-state.accelZ * lag, -maxLag, maxLag);
    }
    state.prevVx = state.vx;
    state.prevVz = state.vz;

    if (bob.enabled === false) {
      return { offsetX: 0, offsetY: 0, offsetZ: 0, pitchOffset: 0, rollOffset: 0, eyeHeight: state.eyeHeight };
    }

    const pitchKick = state.kickY * (bob.landPitchPerMeter ?? 0.4);
    return {
      offsetX     : lagX + rightX * sway,
      offsetY     : vert + state.kickY + breath,
      offsetZ     : lagZ + rightZ * sway,
      pitchOffset : pitchBob + pitchKick + state.leanPitch,
      rollOffset  : rollBob + state.leanRoll + state.inertiaRoll,
      eyeHeight   : state.eyeHeight,
    };
  }

  return {
    state,
    reset,
    canJump      : (grounded) => Boolean(grounded && state.jumpCooldown <= 0),
    setCrouched  : (v) => { state.crouched = Boolean(v); },
    isCrouched   : () => state.crouched,
    advanceVelocity,
    finishStep,
  };
}
