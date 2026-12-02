import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';
import { splitDelta } from '@/utils/timestep.js';
import { BaseController } from './baseController.js';

const _UP = new THREE.Vector3(0, 1, 0);
const WALK_DEFAULTS = cameraSettings.walk;
const BOB_DEFAULTS = WALK_DEFAULTS.bob ?? {};

/** Piecewise-linear lookup of `{ speedRatio, stepsPerSecond, amplitude }` gait keyframes (clamped at both ends). */
function sampleGait(gaits, ratio, out) {
  const list = Array.isArray(gaits) ? gaits : [];
  if (list.length === 0) {
    out.stepsPerSecond = 0;
    out.amplitude = 0;
    return out;
  }
  if (ratio <= list[0].speedRatio) {
    out.stepsPerSecond = list[0].stepsPerSecond;
    out.amplitude = list[0].amplitude;
    return out;
  }
  for (let i = 1; i < list.length; i += 1) {
    const hi = list[i];
    if (ratio <= hi.speedRatio) {
      const lo = list[i - 1];
      const t = (ratio - lo.speedRatio) / Math.max(1e-6, hi.speedRatio - lo.speedRatio);
      out.stepsPerSecond = lo.stepsPerSecond + (hi.stepsPerSecond - lo.stepsPerSecond) * t;
      out.amplitude = lo.amplitude + (hi.amplitude - lo.amplitude) * t;
      return out;
    }
  }
  const last = list[list.length - 1];
  out.stepsPerSecond = last.stepsPerSecond;
  out.amplitude = last.amplitude;
  return out;
}

const _gait = { stepsPerSecond: 0, amplitude: 0 };

const DEFAULT_ACTIONS = {
  moveForward: 'camera.moveForward',
  moveBackward: 'camera.moveBackward',
  moveLeft: 'camera.moveLeft',
  moveRight: 'camera.moveRight',
  zoomIn: 'camera.zoomIn',
  zoomOut: 'camera.zoomOut',
  jump: 'camera.jump',
  crouch: 'camera.crouch',
  sprint: 'camera.sprint',
  slow: 'camera.slow',
  look: 'camera.look',
  select: 'tool.select',
  cancel: 'tool.cancel',
};

export class WalkController extends BaseController {
  constructor(options) {
    super(options);

    if (!options?.config) {
      throw new Error('WalkController requires options.config from cameraSettings.json.');
    }

    this.spatialIndex = options.spatialIndex ?? null;
    this.config = {
      ...WALK_DEFAULTS,
      actions: { ...DEFAULT_ACTIONS },
      ...options.config,
      ...(options.config.actions ? { actions: { ...DEFAULT_ACTIONS, ...options.config.actions } } : {}),
    };

    this._verticalVel = 0;
    this._grounded = false;
    this._horizVel = new THREE.Vector3();
    this._jumpCooldown = 0;

    // Crouch is a toggled state; `_eyeHeight` eases between standing and crouched eye height.
    this._crouched = false;
    this._eyeHeight = Number(this.config.eyeHeight);

    // Head-bob state. The bob is a *visual* offset layered on top of the physics eye position:
    // it is removed before collision each frame and re-applied afterwards, so it never affects collision.
    this._bobPhase = 0;
    this._bobAmount = 0;
    this._bobOffset = new THREE.Vector3();
    this._kickY = 0;
    this._kickVel = 0;
    this._leanRoll = 0;
    this._idleTime = 0;
    this._prevPos = new THREE.Vector3();
    this._hasPrevPos = false;
    this._wasGrounded = false;
    this._airVel = 0;
    this._stepHz = 0;
    this._prevHorizVel = new THREE.Vector3();
    this._accelSmooth = new THREE.Vector3();
    this._leanPitch = 0;
    this._inertiaRoll = 0;

    this._syncAngles();
    this._bindPointerLookEvents({
      onJump: () => this._tryJump(),
    });
    this._listen('input:action:down', ({ action } = {}) => {
      if (!this.active) return;
      const crouch = this.config.actions.crouch;
      if (crouch && action === crouch) this._toggleCrouch();
    });
    this._listen('settings:cameraChanged', (patch = {}) => {
      if (patch.walk) this.configure(patch.walk);
    });
  }

  _tryJump() {
    if (!this._grounded || this._jumpCooldown > 0) return false;
    this._verticalVel = this.config.jumpSpeed;
    this._grounded = false;
    this._kickVel += Number(this._bob().jumpTakeoffImpulse ?? BOB_DEFAULTS.jumpTakeoffImpulse ?? 0);
    return true;
  }

  /** Standing eye height minus the crouch drop (`crouchEyeHeightRatio` x `eyeHeight`). */
  _targetEyeHeight() {
    const stand = Number(this.config.eyeHeight);
    return this._crouched ? stand * Number(this.config.crouchEyeHeightRatio ?? 0.6) : stand;
  }

  /** Toggle crouch. Standing up is refused while something solid is overhead. */
  _toggleCrouch() {
    if (this._crouched && !this._canStandUp()) return false;
    this._crouched = !this._crouched;
    return this._crouched;
  }

  _canStandUp() {
    if (!this.spatialIndex?.collisionRaycast) return true;
    const room = Number(this.config.eyeHeight) - this._eyeHeight;
    if (room <= 1e-3) return true;
    const head = this.camera.position.clone();
    const hit = this.spatialIndex.collisionRaycast(head, new THREE.Vector3(0, 1, 0), room + 0.1);
    return !hit;
  }

  _bob() {
    return { ...BOB_DEFAULTS, ...(this.config.bob ?? {}) };
  }

  _clearBob() {
    if (this._bobOffset.lengthSq() > 0) {
      this.camera.position.sub(this._bobOffset);
      this._bobOffset.set(0, 0, 0);
    }
  }

  _resetBobState() {
    this._bobPhase = 0;
    this._bobAmount = 0;
    this._bobOffset.set(0, 0, 0);
    this._kickY = 0;
    this._kickVel = 0;
    this._leanRoll = 0;
    this._hasPrevPos = false;
    this._wasGrounded = false;
    this._airVel = 0;
    this._stepHz = 0;
    this._prevHorizVel.set(0, 0, 0);
    this._accelSmooth.set(0, 0, 0);
    this._leanPitch = 0;
    this._inertiaRoll = 0;
  }

  activate() {
    super.activate();
    this._syncAngles();
    this._lastYaw = this._yaw;
    this._resetBobState();
    this._verticalVel = 0;
    this._grounded = false;
    this._horizVel.set(0, 0, 0);
    this._jumpCooldown = 0;
    this._crouched = false;
    this._eyeHeight = Number(this.config.eyeHeight);
    this._lookHeld = false;
    this.inputManager.requestPointerLock();
    this._syncCursorState();
  }

  deactivate() {
    this._clearBob();
    this._resetBobState();
    super.deactivate();
    this._lookHeld = false;
    this.inputManager.setCursorHidden(false);
    this.inputManager.exitPointerLock();
  }

  update(dt, ctx) {
    if (!this.active) return;

    this._clearBob();
    this._updateFovZoom(dt);
    this._applyLook();

    // Frame-rate independence: simulate in equal sub-steps no longer than the physics step, so jump height,
    // acceleration, collision and head bob behave the same at 20 fps and 240 fps (and never tunnel on slow frames).
    const { steps, stepDt } = splitDelta(dt, ctx?.physicsMaxStep, ctx?.maxPhysicsSteps);
    for (let i = 0; i < steps; i += 1) this._step(stepDt);
  }

  /** Mouse look is raw pixel delta for this frame: applied exactly once per frame, never per sub-step. */
  _applyLook() {
    const a = this.config.actions;
    const locked = Boolean(this.inputManager.isPointerLocked);
    const lookActive =
      locked || this._lookHeld || Boolean(this.inputManager.isActionActive(a.look));

    if (lookActive) {
      this.inputManager.setCursorHidden(true);
      const { moveX = 0, moveY = 0 } = this.inputManager.delta ?? {};
      const minPitch = THREE.MathUtils.degToRad(this.config.minPitchDeg);
      const maxPitch = THREE.MathUtils.degToRad(this.config.maxPitchDeg);
      this._yaw -= moveX * this.config.lookSpeed;
      this._pitch = clamp(this._pitch - moveY * this.config.lookSpeed, minPitch, maxPitch);
    } else {
      this.inputManager.setCursorHidden(locked);
    }
  }

  _step(dt) {
    this._clearBob();
    const a = this.config.actions;

    // Turning the view while moving: carry the ground velocity (and the inertia history derived from it) around
    // with the yaw, so mouse turns never register as sudden acceleration (that is what made turning jaggy).
    const yawDelta = this._yaw - (this._lastYaw ?? this._yaw);
    this._lastYaw = this._yaw;
    if (this._grounded && yawDelta !== 0) {
      this._horizVel.applyAxisAngle(_UP, yawDelta);
      this._prevHorizVel.applyAxisAngle(_UP, yawDelta);
      this._accelSmooth.applyAxisAngle(_UP, yawDelta);
    }

    this._recoverRoll(dt);

    const forward = new THREE.Vector3(-Math.sin(this._yaw), 0, -Math.cos(this._yaw));
    const right = new THREE.Vector3(Math.cos(this._yaw), 0, -Math.sin(this._yaw));

    const move = new THREE.Vector3();
    if (this.inputManager.isActionActive(a.moveForward)) move.add(forward);
    if (this.inputManager.isActionActive(a.moveBackward)) move.sub(forward);
    if (this.inputManager.isActionActive(a.moveRight)) move.add(right);
    if (this.inputManager.isActionActive(a.moveLeft)) move.sub(right);
    if (move.lengthSq() > 0) move.normalize();

    // Smooth locomotion: velocity accelerates toward the wanted speed (and eases to a stop) instead of snapping.
    const crouchMult = this._crouched ? Number(this.config.crouchSpeedMultiplier ?? 0.55) : 1;
    const speed = this.config.moveSpeed * this._getMoveSpeedMultiplier(true) * crouchMult;

    // Ease the eye height toward the standing/crouched target (a stuck-under-ceiling stand-up stays crouched).
    const eyeTarget = this._targetEyeHeight();
    const eyeBlend = 1 - Math.exp(-Number(this.config.crouchSpeed ?? 12) * Math.min(dt, 0.05));
    this._eyeHeight += (eyeTarget - this._eyeHeight) * eyeBlend;
    if (Math.abs(eyeTarget - this._eyeHeight) < 1e-4) this._eyeHeight = eyeTarget;
    const hasInput = move.lengthSq() > 0;
    const air = this._grounded ? 1 : Number(this.config.airControl ?? 0.35);
    const target = move.multiplyScalar(speed);
    // Reversing against current momentum brakes harder, so a turn-back reads as a firm stop instead of a slide.
    const opposing = hasInput && this._horizVel.dot(target) < 0;
    const turnBoost = opposing ? Number(this.config.turnAroundBoost ?? 1.6) : 1;
    const rate =
      (hasInput ? Number(this.config.acceleration ?? 14) : Number(this.config.deceleration ?? 18)) *
      turnBoost *
      air;
    const diff = target.clone().sub(this._horizVel);
    const maxStep = rate * Math.min(dt, 0.05);
    if (diff.length() > maxStep) diff.setLength(maxStep);
    this._horizVel.add(diff);

    const beforeX = this.camera.position.x;
    const beforeZ = this.camera.position.z;
    this.camera.position.addScaledVector(this._horizVel, dt);
    this._jumpCooldown = Math.max(0, this._jumpCooldown - dt);
    // Holding jump keeps re-jumping, one jump per landing + cooldown.
    if (this.config.actions.jump && this.inputManager.isActionActive(this.config.actions.jump)) {
      this._tryJump();
    }

    this._verticalVel -= this.config.gravity * dt;
    this.camera.position.y += this._verticalVel * dt;

    const walkGrounded = this.spatialIndex?.resolveWalk?.(
        this.camera.position,
        this.config.radius,
        this._eyeHeight
      );
    if (this.spatialIndex?.ceilingHit && this._verticalVel > 0) this._verticalVel = 0;
    if (walkGrounded) {
      if (this._verticalVel <= 0) {
        this._verticalVel = 0;
        if (!this._grounded) this._jumpCooldown = Number(this.config.jumpCooldown ?? 0.5);
        this._grounded = true;
      }
    } else {
      this._grounded = false;
    }

    // Bleed off velocity blocked by collision so walls don't leave stored speed behind.
    if (dt > 0) {
      const ax = (this.camera.position.x - beforeX) / dt;
      const az = (this.camera.position.z - beforeZ) / dt;
      if (Math.hypot(ax, az) < this._horizVel.length()) this._horizVel.set(ax, 0, az);
    }

    this._updateBob(dt, move);
  }

  /** Gait-driven head bob: cadence/amplitude follow walk -> run -> sprint keyframes, plus inertia lean and landing reaction. */
  _updateBob(dt, move) {
    const bob = this._bob();
    const clampedDt = Math.min(dt, 0.05);

    // Landing impact: remember downward speed while airborne, kick the eye down and shed forward speed on touchdown.
    if (!this._grounded) this._airVel = Math.min(this._airVel, this._verticalVel);
    if (this._grounded && !this._wasGrounded && this._airVel < -1) {
      const maxImpulse = Number(bob.maxLandImpulse ?? 2.6);
      const impulse = Math.min(Math.abs(this._airVel) * Number(bob.landImpulseScale ?? 0.45), maxImpulse);
      this._kickVel -= impulse;
      const loss = clamp(impulse / Math.max(1e-6, maxImpulse), 0, 1) * Number(bob.landSpeedLoss ?? 0);
      this._horizVel.multiplyScalar(1 - loss);
    }
    if (this._grounded) this._airVel = 0;
    this._wasGrounded = this._grounded;

    // Damped spring for vertical eye kick (landing / takeoff).
    const omega = Number(bob.springFrequency ?? 13);
    const zeta = Number(bob.springDamping ?? 0.55);
    this._kickVel += (-this._kickY * omega * omega - 2 * zeta * omega * this._kickVel) * clampedDt;
    this._kickY += this._kickVel * clampedDt;
    const maxOff = Number(bob.maxOffset ?? 0.14);
    this._kickY = clamp(this._kickY, -maxOff, maxOff * 0.4);

    // Actual (post-collision) horizontal speed, so walking into a wall does not keep bobbing.
    let speed = 0;
    if (this._hasPrevPos && clampedDt > 0) {
      const dx = this.camera.position.x - this._prevPos.x;
      const dz = this.camera.position.z - this._prevPos.z;
      speed = Math.hypot(dx, dz) / clampedDt;
    }
    this._prevPos.copy(this.camera.position);
    this._hasPrevPos = true;

    // Gait lookup: cadence (steps/s) and amplitude come from speed-ratio keyframes, not raw distance,
    // so walking is not slowed-down jogging and sprinting is not a fast-forwarded run.
    const base = Math.max(0.01, this.config.moveSpeed);
    const ratio = this._grounded && bob.enabled !== false ? speed / base : 0;
    sampleGait(bob.gaits, ratio, _gait);
    const blend = 1 - Math.exp(-Number(bob.blendSpeed ?? 7) * clampedDt);
    const cadenceBlend = 1 - Math.exp(-Number(bob.cadenceSmoothing ?? 9) * clampedDt);
    this._bobAmount += (_gait.amplitude - this._bobAmount) * blend;
    this._stepHz += (_gait.stepsPerSecond - this._stepHz) * cadenceBlend;

    // One full left-right stride = 2 footfalls; vertical bounce runs at 2x phase (each footfall).
    if (this._grounded) this._bobPhase += this._stepHz * Math.PI * clampedDt;
    const amp = this._bobAmount;

    const vert = -(0.5 - 0.5 * Math.cos(this._bobPhase * 2)) * Number(bob.verticalAmplitude ?? 0.032) * amp;
    const sway = Math.sin(this._bobPhase) * Number(bob.lateralAmplitude ?? 0.022) * amp;
    const rollBob = Math.sin(this._bobPhase) * THREE.MathUtils.degToRad(Number(bob.rollAmplitudeDeg ?? 0.35)) * amp;
    const pitchBob =
      Math.cos(this._bobPhase * 2) * THREE.MathUtils.degToRad(Number(bob.pitchAmplitudeDeg ?? 0.18)) * amp;

    // Idle breathing keeps the camera subtly alive while standing still.
    this._idleTime += clampedDt;
    const idleWeight = 1 - clamp(this._bobAmount, 0, 1);
    const breath =
      Math.sin(this._idleTime * Math.PI * 2 * Number(bob.idleBreathHz ?? 0.22)) *
      Number(bob.idleBreathAmplitude ?? 0.0035) *
      idleWeight;

    // Strafe lean: roll slightly into sideways movement, eased in/out.
    const rightX = Math.cos(this._yaw);
    const rightZ = -Math.sin(this._yaw);
    const fwdX = -Math.sin(this._yaw);
    const fwdZ = -Math.cos(this._yaw);
    const strafe = this._grounded ? clamp(move.x * rightX + move.z * rightZ, -1, 1) : 0;
    const leanTarget = -strafe * THREE.MathUtils.degToRad(Number(bob.strafeLeanDeg ?? 0.8)) * (bob.enabled === false ? 0 : 1);
    this._leanRoll += (leanTarget - this._leanRoll) * (1 - Math.exp(-Number(bob.leanSpeed ?? 6) * clampedDt));

    // Inertia: body acceleration pushes the head the opposite way (pitch back when braking / turning around,
    // pitch forward when pushing off, roll into lateral acceleration).
    let lagX = 0;
    let lagZ = 0;
    if (clampedDt > 0 && bob.enabled !== false) {
      const ax = (this._horizVel.x - this._prevHorizVel.x) / clampedDt;
      const az = (this._horizVel.z - this._prevHorizVel.z) / clampedDt;
      const accelBlend = 1 - Math.exp(-Number(bob.inertiaResponse ?? 12) * clampedDt);
      this._accelSmooth.x += (ax - this._accelSmooth.x) * accelBlend;
      this._accelSmooth.z += (az - this._accelSmooth.z) * accelBlend;

      const groundedWeight = this._grounded ? 1 : Number(bob.airInertiaScale ?? 0.3);
      const accelFwd = this._accelSmooth.x * fwdX + this._accelSmooth.z * fwdZ;
      const accelRight = this._accelSmooth.x * rightX + this._accelSmooth.z * rightZ;
      const maxLean = THREE.MathUtils.degToRad(Number(bob.maxInertiaLeanDeg ?? 1.6));
      const pitchTarget =
        clamp(-accelFwd * THREE.MathUtils.degToRad(Number(bob.inertiaPitchDegPerAccel ?? 0.05)), -maxLean, maxLean) *
        groundedWeight;
      const rollTarget =
        clamp(-accelRight * THREE.MathUtils.degToRad(Number(bob.inertiaRollDegPerAccel ?? 0.04)), -maxLean, maxLean) *
        groundedWeight;
      const inertiaBlend = 1 - Math.exp(-Number(bob.inertiaLeanSpeed ?? 10) * clampedDt);
      this._leanPitch += (pitchTarget - this._leanPitch) * inertiaBlend;
      this._inertiaRoll += (rollTarget - this._inertiaRoll) * inertiaBlend;

      const lag = Number(bob.inertiaHeadLagMeters ?? 0.002) * groundedWeight;
      const maxLag = Number(bob.maxHeadLag ?? 0.05);
      lagX = clamp(-this._accelSmooth.x * lag, -maxLag, maxLag);
      lagZ = clamp(-this._accelSmooth.z * lag, -maxLag, maxLag);
    }
    this._prevHorizVel.copy(this._horizVel);

    if (bob.enabled === false) {
      this._euler.set(this._pitch, this._yaw, this._roll, 'YXZ');
      this.camera.quaternion.setFromEuler(this._euler);
      return;
    }

    const rightVec = new THREE.Vector3(rightX, 0, rightZ);
    this._bobOffset.set(lagX, vert + this._kickY + breath, lagZ).addScaledVector(rightVec, sway);
    this.camera.position.add(this._bobOffset);

    const pitchKick = this._kickY * Number(bob.landPitchPerMeter ?? 0.35);
    this._euler.set(
      clamp(this._pitch + pitchBob + pitchKick + this._leanPitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01),
      this._yaw,
      this._roll + rollBob + this._leanRoll + this._inertiaRoll,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(this._euler);
  }
}
