import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';
import { BaseController } from './baseController.js';

const CAM_DEFAULTS = cameraSettings.camera;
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
  }

  activate() {
    super.activate();
    this._syncAngles();
    this._velocity.set(0, 0, 0);
    this._currentThrust.set(0, 0, 0);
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

  update(dt) {
    if (!this.active) return;
    const clampedDt = Math.min(dt, CAM_DEFAULTS.maxDt);

    this._updateFovZoom(clampedDt);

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

    const speedScale = this._getMoveSpeedMultiplier(true);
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

    planarVel.multiplyScalar(Math.exp(-this.config.horizontalDrag * clampedDt));
    upVel.multiplyScalar(Math.exp(-this.config.verticalDrag * clampedDt));

    if (planarVel.length() > maxHoriz) {
      planarVel.setLength(maxHoriz);
    }
    const clampedUpSpeed = clamp(upVel.dot(upDir), -maxVert, maxVert);
    upVel.copy(upDir).multiplyScalar(clampedUpSpeed);

    this._velocity.copy(planarVel).add(upVel);

    // Quadcopter pitch/roll attitude from translational thrust + subtle yaw-turn bank
    const localForwardSpeed = planarVel.dot(forwardDir);
    const localRightSpeed = planarVel.dot(rightDir);
    const maxTiltRad = THREE.MathUtils.degToRad(this.config.maxTiltDeg);

    const desiredTiltPitch =
      -clamp(localForwardSpeed / Math.max(maxHoriz, 0.01), -1, 1) * maxTiltRad;
    const yawBank =
      clamp(
        this._yawVel * this.config.yawBankFactor,
        -this.config.yawBankMaxRatio,
        this.config.yawBankMaxRatio
      ) * maxTiltRad;
    const desiredTiltRoll =
      -clamp(localRightSpeed / Math.max(maxHoriz, 0.01), -1, 1) * maxTiltRad + yawBank;

    const tiltBlend = 1 - Math.exp(-this.config.tiltResponsiveness * clampedDt);
    this._tiltPitch += (desiredTiltPitch - this._tiltPitch) * tiltBlend;
    this._tiltRoll += (desiredTiltRoll - this._tiltRoll) * tiltBlend;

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
