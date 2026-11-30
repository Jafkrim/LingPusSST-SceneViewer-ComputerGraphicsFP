import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';
import { clamp } from '@/utils/math.js';
import { BaseController } from './baseController.js';

const WALK_DEFAULTS = cameraSettings.walk;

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

    this._syncAngles();
    this._bindPointerLookEvents({
      onJump: () => {
        if (this._grounded) {
          this._verticalVel = this.config.jumpSpeed;
          this._grounded = false;
        }
      },
    });
    this._listen('settings:cameraChanged', (patch = {}) => {
      if (patch.walk) this.configure(patch.walk);
    });
  }

  activate() {
    super.activate();
    this._syncAngles();
    this._verticalVel = 0;
    this._grounded = false;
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
    this._applyRotation();

    const forward = new THREE.Vector3(-Math.sin(this._yaw), 0, -Math.cos(this._yaw));
    const right = new THREE.Vector3(Math.cos(this._yaw), 0, -Math.sin(this._yaw));

    const move = new THREE.Vector3();
    if (this.inputManager.isActionActive(a.moveForward)) move.add(forward);
    if (this.inputManager.isActionActive(a.moveBackward)) move.sub(forward);
    if (this.inputManager.isActionActive(a.moveRight)) move.add(right);
    if (this.inputManager.isActionActive(a.moveLeft)) move.sub(right);
    if (move.lengthSq() > 0) move.normalize();

    const speed = this.config.moveSpeed * this._getMoveSpeedMultiplier(true);
    this.camera.position.addScaledVector(move, speed * dt);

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
        this._grounded = true;
      }
    } else {
      this._grounded = false;
    }
  }
}
