import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';

const CAM_DEFAULTS = cameraSettings.camera;

export class BaseController {
  constructor({ manager, camera, inputManager, eventBus }) {
    this.manager = manager;
    this.camera = camera;
    this.inputManager = inputManager;
    this.eventBus = eventBus;
    this.active = false;
    this.config = {};
    this._targetFov = null;
    this._yaw = 0;
    this._pitch = 0;
    this._roll = 0;
    this._lookHeld = false;
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._unsubs = [];
  }

  _listen(event, handler) {
    if (!this.eventBus) return;
    const unsub = this.eventBus.on(event, handler);
    this._unsubs.push(unsub);
    return unsub;
  }

  configure(patch = {}) {
    Object.assign(this.config, patch);
  }

  _syncAngles() {
    this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this._yaw = this._euler.y;
    this._pitch = this._euler.x;
    this._roll = this._euler.z;
  }

  _applyRotation() {
    this._euler.set(this._pitch, this._yaw, this._roll, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
  }

  _recoverRoll(dt) {
    if (Math.abs(this._roll) <= CAM_DEFAULTS.rollEpsilon) return false;
    this._roll *= Math.exp(-this.config.rollRecoverySpeed * dt);
    if (Math.abs(this._roll) <= CAM_DEFAULTS.rollEpsilon) {
      this._roll = 0;
    }
    return true;
  }

  _getMoveSpeedMultiplier(includeSlow = true) {
    const a = this.config.actions;
    let mult = 1;
    if (this.inputManager.isActionActive(a.sprint)) mult *= this.config.sprintMultiplier;
    if (includeSlow && this.inputManager.isActionActive(a.slow)) mult *= this.config.slowMultiplier;
    return mult;
  }

  _syncCursorState() {
    const locked = Boolean(this.inputManager.isPointerLocked);
    this.inputManager.setCursorHidden(locked || this._lookHeld);
  }

  _bindPointerLookEvents({ onCancel = null, onJump = null } = {}) {
    this._listen('input:action:down', ({ action } = {}) => {
      if (!this.active) return;
      const { cancel, select, look, jump } = this.config.actions;

      if (action === cancel) {
        this._lookHeld = false;
        if (this.inputManager.isPointerLocked) {
          this.inputManager.exitPointerLock();
        }
        onCancel?.();
        this._syncCursorState();
      } else if (action === look) {
        this._lookHeld = true;
        if (!this.inputManager.isPointerLocked && this.inputManager.pointer.inside) {
          this.inputManager.requestPointerLock();
        }
        this._syncCursorState();
      } else if (action === select) {
        if (!this.inputManager.isPointerLocked && this.inputManager.pointer.inside) {
          this.inputManager.requestPointerLock();
        }
        this._syncCursorState();
      } else if (jump && action === jump) {
        onJump?.();
      }
    });

    this._listen('input:action:up', ({ action } = {}) => {
      if (!this.active) return;
      if (action === this.config.actions.look) {
        this._lookHeld = false;
        this._syncCursorState();
      }
    });

    this._listen('input:pointerlockchange', ({ locked } = {}) => {
      if (this.active) {
        if (locked) this._lookHeld = false;
        this.inputManager.setCursorHidden(Boolean(locked) || this._lookHeld);
      }
    });
  }

  activate() {
    this.active = true;
    this._targetFov = this.config.defaultFov ?? this.camera.fov;
  }

  deactivate() {
    this.active = false;
  }

  _updateFovZoom(dt, holdReturn = false) {
    if (!this.camera?.isPerspectiveCamera) return;

    const defaultFov = this.config.defaultFov ?? CAM_DEFAULTS.fov;
    if (this._targetFov === null) {
      this._targetFov = defaultFov;
    }

    const zoomInAction = this.config.actions?.zoomIn ?? 'camera.zoomIn';
    const zoomOutAction = this.config.actions?.zoomOut ?? 'camera.zoomOut';

    const zoomIn = Boolean(this.inputManager.isActionActive(zoomInAction));
    const zoomOut = Boolean(this.inputManager.isActionActive(zoomOutAction));

    let rate = this.config.fovRecoverySpeed;

    if (zoomIn && !zoomOut) {
      this._targetFov = clamp(
        this._targetFov - this.config.fovZoomSpeed * dt,
        this.config.minFov,
        this.config.maxFov
      );
      rate = this.config.fovZoomSpeed;
    } else if (zoomOut && !zoomIn) {
      this._targetFov = clamp(
        this._targetFov + this.config.fovZoomSpeed * dt,
        this.config.minFov,
        this.config.maxFov
      );
      rate = this.config.fovZoomSpeed;
    } else if (!holdReturn) {
      this._targetFov = defaultFov;
    }

    const eps = CAM_DEFAULTS.fovEpsilon;
    const diff = this._targetFov - this.camera.fov;
    if (Math.abs(diff) > eps) {
      if (rate <= 0) {
        this.camera.fov = this._targetFov;
      } else {
        const blend = 1 - Math.exp(-rate * dt);
        this.camera.fov += diff * blend;
        if (Math.abs(this._targetFov - this.camera.fov) <= eps) {
          this.camera.fov = this._targetFov;
        }
      }
      this.camera.updateProjectionMatrix();
    }
  }

  // eslint-disable-next-line no-unused-vars
  update(dt) {}

  dispose() {
    this.active = false;
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
