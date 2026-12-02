import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';
import { splitDelta } from '@/utils/timestep.js';
import { BaseController } from './baseController.js';

const DRONE_DEFAULTS = cameraSettings.drone;

const DEFAULT_ACTIONS = {
  moveForward: 'camera.moveForward',
  moveBackward: 'camera.moveBackward',
  moveLeft: 'camera.moveLeft',
  moveRight: 'camera.moveRight',
  moveUp: 'camera.moveUp',
  moveDown: 'camera.moveDown',
  zoomIn: 'camera.zoomIn',
  zoomOut: 'camera.zoomOut',
  sprint: 'camera.sprint',
  slow: 'camera.slow',
  look: 'camera.look',
  select: 'tool.select',
  cancel: 'tool.cancel',
};

export class DroneController extends BaseController {
  constructor(options) {
    super(options);

    if (!options?.config) {
      throw new Error('DroneController requires options.config from cameraSettings.json.');
    }

    this.spatialIndex = options.spatialIndex ?? null;
    this.config = {
      ...DRONE_DEFAULTS,
      actions: { ...DEFAULT_ACTIONS, ...(options.config.actions ?? {}) },
      ...options.config,
      ...(options.config.actions ? { actions: { ...DEFAULT_ACTIONS, ...options.config.actions } } : {}),
    };

    this._targetYaw = 0;
    this._targetPitch = 0;
    this._yawVel = 0;
    this._pitchVel = 0;
    this._tiltPitch = 0;
    this._tiltRoll = 0;
    this._tiltPitchVel = 0;
    this._tiltRollVel = 0;
    this._speedScale = 1;
    this._velocity = new THREE.Vector3();
    this._currentThrust = new THREE.Vector3();

    this._syncAngles();
    this._bindPointerLookEvents();
    this._listen('settings:cameraChanged', (patch = {}) => {
      if (patch.drone) this.configure(patch.drone);
    });
  }

  _syncAngles() {
    super._syncAngles();
    this._targetYaw = this._yaw;
    this._targetPitch = this._pitch;
    this._yawVel = 0;
    this._pitchVel = 0;
    this._tiltPitch = 0;
    this._tiltRoll = 0;
    this._tiltPitchVel = 0;
    this._tiltRollVel = 0;
  }

  activate() {
    super.activate();
    this._syncAngles();
    this._velocity.set(0, 0, 0);
    this._currentThrust.set(0, 0, 0);
    this._speedScale = 1;
    this._lookHeld = false;
    this.inputManager.requestPointerLock();
    this._syncCursorState();
  }

  deactivate() {
    super.deactivate();
    this._lookHeld = false;
    this.inputManager.setCursorHidden(false);
    this.inputManager.exitPointerLock();
  }

  update(dt, ctx) {
    if (!this.active) return;

    this._updateFovZoom(dt);
    this._applyLook();

    // Frame-rate independence: integrate the flight model in equal sub-steps (<= physics step), so the
    // spring/thrust/drag response and collisions are the same at any fps and never blow up on slow frames.
    const { steps, stepDt } = splitDelta(dt, ctx?.physicsMaxStep, ctx?.maxPhysicsSteps);
    for (let i = 0; i < steps; i += 1) this._step(stepDt);
  }

  /** Mouse look (raw per-frame pixel delta) feeds the target angles once per frame, not per sub-step. */
  _applyLook() {

    const a = this.config.actions;
    const locked = Boolean(this.inputManager.isPointerLocked);
    const lookActive =
      locked || this._lookHeld || Boolean(this.inputManager.isActionActive(a.look));

    const minPitch = THREE.MathUtils.degToRad(this.config.minPitchDeg);
    const maxPitch = THREE.MathUtils.degToRad(this.config.maxPitchDeg);

    if (lookActive) {
      this.inputManager.setCursorHidden(true);
      const { moveX = 0, moveY = 0 } = this.inputManager.delta ?? {};
      this._targetYaw -= moveX * this.config.lookSpeed;
      this._targetPitch = clamp(
        this._targetPitch - moveY * this.config.lookSpeed,
        minPitch,
        maxPitch
      );
    } else {
      this.inputManager.setCursorHidden(locked);
    }

  }

  _step(clampedDt) {
    const a = this.config.actions;
    const minPitch = THREE.MathUtils.degToRad(this.config.minPitchDeg);
    const maxPitch = THREE.MathUtils.degToRad(this.config.maxPitchDeg);

    // Second-order rotational inertia (motor torque lag + angular damping)
    const damping = Math.max(1, Number(this.config.angularDamping ?? DRONE_DEFAULTS.angularDamping));
    const stiffness = damping * damping * this.config.stiffnessFactor;
    const yawAcc = (this._targetYaw - this._yaw) * stiffness - this._yawVel * damping;
    const pitchAcc = (this._targetPitch - this._pitch) * stiffness - this._pitchVel * damping;

    this._yawVel += yawAcc * clampedDt;
    this._pitchVel += pitchAcc * clampedDt;
    this._yaw += this._yawVel * clampedDt;
    this._pitch = clamp(this._pitch + this._pitchVel * clampedDt, minPitch, maxPitch);

    // Full 3D aim basis (excluding cosmetic banking tilt so thrust doesn't self-oscillate)
    const aimQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this._pitch, this._yaw, 0, 'YXZ')
    );
    const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(aimQuat).normalize();
    const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(aimQuat).normalize();
    const upDir = new THREE.Vector3(0, 1, 0).applyQuaternion(aimQuat).normalize();

    let forwardInput = 0;
    let strafeInput = 0;
    let verticalInput = 0;

    if (this.inputManager.isActionActive(a.moveForward)) forwardInput += 1;
    if (this.inputManager.isActionActive(a.moveBackward)) forwardInput -= 1;
    if (this.inputManager.isActionActive(a.moveRight)) strafeInput += 1;
    if (this.inputManager.isActionActive(a.moveLeft)) strafeInput -= 1;
    if (this.inputManager.isActionActive(a.moveUp)) verticalInput += 1;
    if (this.inputManager.isActionActive(a.moveDown)) verticalInput -= 1;

    const planarInput = new THREE.Vector2(strafeInput, forwardInput);
    if (planarInput.lengthSq() > 1) planarInput.normalize();

    // Sprint/slow are throttle changes, not switches: ease the multiplier so thrust, speed caps and
    // attitude never step when Shift/Alt is pressed or released.
    const targetScale = this._getMoveSpeedMultiplier(true);
    const scaleResponse = Number(this.config.speedScaleResponse ?? DRONE_DEFAULTS.speedScaleResponse ?? 3.5);
    this._speedScale += (targetScale - this._speedScale) * (1 - Math.exp(-scaleResponse * clampedDt));
    const speedScale = this._speedScale;
    const maxHoriz = this.config.maxHorizontalSpeed * speedScale;
    const maxVert = this.config.maxVerticalSpeed * speedScale;

    const desiredThrust = new THREE.Vector3()
      .addScaledVector(forwardDir, planarInput.y * this.config.horizontalAccel * speedScale)
      .addScaledVector(rightDir, planarInput.x * this.config.horizontalAccel * speedScale)
      .addScaledVector(upDir, verticalInput * this.config.verticalAccel * speedScale);

    const motorRate = Math.max(
      this.config.minMotorResponse,
      Number(this.config.tiltResponsiveness ?? DRONE_DEFAULTS.tiltResponsiveness) *
        this.config.motorResponseFactor
    );
    const motorResponse = 1 - Math.exp(-motorRate * clampedDt);
    this._currentThrust.lerp(desiredThrust, motorResponse);
    this._velocity.addScaledVector(this._currentThrust, clampedDt);

    const upSpeed = this._velocity.dot(upDir);
    const upVel = upDir.clone().multiplyScalar(upSpeed);
    const planarVel = this._velocity.clone().sub(upVel);

    // Flight-controller braking: with the stick released on an axis, the drone tips against its motion and stops
    // (extra damping on top of aerodynamic drag), instead of coasting.
    const brakeH = Number(this.config.brakeHorizontal ?? 0) * (1 - Math.min(1, planarInput.length()));
    const brakeV = Number(this.config.brakeVertical ?? 0) * (verticalInput === 0 ? 1 : 0);
    planarVel.multiplyScalar(Math.exp(-(this.config.horizontalDrag + brakeH) * clampedDt));
    upVel.multiplyScalar(Math.exp(-(this.config.verticalDrag + brakeV) * clampedDt));

    // Soft speed cap: excess speed bleeds off (like extra drag) instead of being clipped in one frame.
    const overspeedRate = Number(this.config.overspeedDamping ?? DRONE_DEFAULTS.overspeedDamping ?? 2.5);
    const overBlend = 1 - Math.exp(-overspeedRate * clampedDt);
    const planarSpeed = planarVel.length();
    if (planarSpeed > maxHoriz) {
      planarVel.setLength(planarSpeed + (maxHoriz - planarSpeed) * overBlend);
    }
    const upSpeedNow = upVel.dot(upDir);
    const upLimit = Math.abs(upSpeedNow) > maxVert ? upSpeedNow + (Math.sign(upSpeedNow) * maxVert - upSpeedNow) * overBlend : upSpeedNow;
    upVel.copy(upDir).multiplyScalar(upLimit);

    this._velocity.copy(planarVel).add(upVel);

    // Quadcopter attitude: a real drone tips toward its *acceleration* (thrust vector), then relaxes as
    // drag balances it. Tilt is normalised against fixed sprint-level references (never the live
    // Shift/Alt multiplier) and follows a damped spring, so speed changes read as smooth leans.
    const baseSprint = Math.max(1, Number(this.config.sprintMultiplier ?? 1));
    const accelRef = Math.max(0.01, this.config.horizontalAccel * baseSprint);
    const speedRef = Math.max(0.01, this.config.maxHorizontalSpeed * baseSprint);
    const maxTiltRad = THREE.MathUtils.degToRad(this.config.maxTiltDeg);
    const accelW = clamp(Number(this.config.tiltAccelWeight ?? DRONE_DEFAULTS.tiltAccelWeight ?? 0.7), 0, 1);

    const thrustFwd = this._currentThrust.dot(forwardDir) / accelRef;
    const thrustRight = this._currentThrust.dot(rightDir) / accelRef;
    const velFwd = planarVel.dot(forwardDir) / speedRef;
    const velRight = planarVel.dot(rightDir) / speedRef;

    const desiredTiltPitch = -clamp(thrustFwd * accelW + velFwd * (1 - accelW), -1, 1) * maxTiltRad;
    const yawBank =
      clamp(
        this._yawVel * this.config.yawBankFactor,
        -this.config.yawBankMaxRatio,
        this.config.yawBankMaxRatio
      ) * maxTiltRad;
    const desiredTiltRoll =
      -clamp(thrustRight * accelW + velRight * (1 - accelW), -1, 1) * maxTiltRad + yawBank;

    const omega = Math.max(1, Number(this.config.tiltResponsiveness ?? DRONE_DEFAULTS.tiltResponsiveness));
    const zeta = Number(this.config.tiltDamping ?? DRONE_DEFAULTS.tiltDamping ?? 0.8);
    const k = omega * omega;
    const c = 2 * zeta * omega;
    this._tiltPitchVel += ((desiredTiltPitch - this._tiltPitch) * k - this._tiltPitchVel * c) * clampedDt;
    this._tiltRollVel += ((desiredTiltRoll - this._tiltRoll) * k - this._tiltRollVel * c) * clampedDt;
    this._tiltPitch += this._tiltPitchVel * clampedDt;
    this._tiltRoll += this._tiltRollVel * clampedDt;

    this.camera.quaternion.setFromEuler(
      new THREE.Euler(this._pitch + this._tiltPitch, this._yaw, this._tiltRoll, 'YXZ')
    );

    const nextPos = this.camera.position.clone().addScaledVector(this._velocity, clampedDt);
    if (this.spatialIndex?.resolveSphere?.(nextPos, this.config.collisionRadius)) {
      this._velocity.multiplyScalar(this.config.collisionBounce);
    }
    this.camera.position.copy(nextPos);
  }
}
