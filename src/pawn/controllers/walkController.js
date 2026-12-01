import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';
import { BaseController } from './baseController.js';

const WALK_DEFAULTS = cameraSettings.walk;
const BOB_DEFAULTS = WALK_DEFAULTS.bob ?? {};

const DEFAULT_ACTIONS = {
  moveForward: 'camera.moveForward',
  moveBackward: 'camera.moveBackward',
  moveLeft: 'camera.moveLeft',
  moveRight: 'camera.moveRight',
  zoomIn: 'camera.zoomIn',
  zoomOut: 'camera.zoomOut',
  jump: 'camera.jump',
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

    this._syncAngles();
    this._bindPointerLookEvents({
      onJump: () => this._tryJump(),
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
  }

  activate() {
    super.activate();
    this._syncAngles();
    this._resetBobState();
    this._verticalVel = 0;
    this._grounded = false;
    this._horizVel.set(0, 0, 0);
    this._jumpCooldown = 0;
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

  update(dt) {
    if (!this.active) return;

    this._clearBob();
    this._updateFovZoom(dt);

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
    const speed = this.config.moveSpeed * this._getMoveSpeedMultiplier(true);
    const hasInput = move.lengthSq() > 0;
    const air = this._grounded ? 1 : Number(this.config.airControl ?? 0.35);
    const rate = (hasInput ? Number(this.config.acceleration ?? 14) : Number(this.config.deceleration ?? 18)) * air;
    const target = move.multiplyScalar(speed);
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

    if (
      this.spatialIndex?.resolveWalk?.(
        this.camera.position,
        this.config.radius,
        this.config.eyeHeight
      )
    ) {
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

  /** Realistic head bob: stride-synced vertical bounce + sway, strafe lean, landing/takeoff spring. */
  _updateBob(dt, move) {
    const bob = this._bob();
    const clampedDt = Math.min(dt, 0.05);

    // Landing impact: remember downward speed while airborne, kick the eye down on touchdown.
    if (!this._grounded) this._airVel = Math.min(this._airVel, this._verticalVel);
    if (this._grounded && !this._wasGrounded && this._airVel < -1) {
      const impulse = Math.min(
        Math.abs(this._airVel) * Number(bob.landImpulseScale ?? 0.45),
        Number(bob.maxLandImpulse ?? 2.6)
      );
      this._kickVel -= impulse;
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

    const base = Math.max(0.01, this.config.moveSpeed);
    const walking = this._grounded && bob.enabled !== false ? clamp(speed / base, 0, 2.2) : 0;
    const blend = 1 - Math.exp(-Number(bob.blendSpeed ?? 7) * clampedDt);
    this._bobAmount += (Math.min(walking, 1) - this._bobAmount) * blend;

    // One full left-right stride per `strideLength` metres; vertical bounce runs at 2x (each footfall).
    const strideLen = Math.max(0.2, Number(bob.strideLength ?? 1.5));
    if (this._grounded) this._bobPhase += (speed / strideLen) * Math.PI * 2 * clampedDt;
    const sprintScale =
      walking > 1.05 ? 1 + (Number(bob.sprintAmplitudeScale ?? 1.25) - 1) * clamp(walking - 1, 0, 1) : 1;
    const amp = this._bobAmount * sprintScale;

    const vert = -(0.5 - 0.5 * Math.cos(this._bobPhase * 2)) * Number(bob.verticalAmplitude ?? 0.032) * amp;
    const sway = Math.sin(this._bobPhase) * Number(bob.lateralAmplitude ?? 0.022) * amp;
    const rollBob = Math.sin(this._bobPhase) * THREE.MathUtils.degToRad(Number(bob.rollAmplitudeDeg ?? 0.35)) * amp;
    const pitchBob =
      Math.cos(this._bobPhase * 2) * THREE.MathUtils.degToRad(Number(bob.pitchAmplitudeDeg ?? 0.18)) * amp;

    // Idle breathing keeps the camera subtly alive while standing still.
    this._idleTime += clampedDt;
    const idleWeight = 1 - this._bobAmount;
    const breath =
      Math.sin(this._idleTime * Math.PI * 2 * Number(bob.idleBreathHz ?? 0.22)) *
      Number(bob.idleBreathAmplitude ?? 0.0035) *
      idleWeight;

    // Strafe lean: roll slightly into sideways movement, eased in/out.
    const rightX = Math.cos(this._yaw);
    const rightZ = -Math.sin(this._yaw);
    const strafe = this._grounded ? clamp(move.x * rightX + move.z * rightZ, -1, 1) : 0;
    const leanTarget = -strafe * THREE.MathUtils.degToRad(Number(bob.strafeLeanDeg ?? 0.8)) * (bob.enabled === false ? 0 : 1);
    this._leanRoll += (leanTarget - this._leanRoll) * (1 - Math.exp(-Number(bob.leanSpeed ?? 6) * clampedDt));

    if (bob.enabled === false) {
      this._euler.set(this._pitch, this._yaw, this._roll, 'YXZ');
      this.camera.quaternion.setFromEuler(this._euler);
      return;
    }

    const rightVec = new THREE.Vector3(rightX, 0, rightZ);
    this._bobOffset.set(0, vert + this._kickY + breath, 0).addScaledVector(rightVec, sway);
    this.camera.position.add(this._bobOffset);

    const pitchKick = this._kickY * Number(bob.landPitchPerMeter ?? 0.35);
    this._euler.set(
      clamp(this._pitch + pitchBob + pitchKick, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01),
      this._yaw,
      this._roll + rollBob + this._leanRoll,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(this._euler);
  }
}
