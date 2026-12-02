import * as THREE from 'three';
import cameraSettings from '@/config/cameraSettings.json';

const CAM_CFG = cameraSettings.camera;

const VIEW_DIRECTIONS = {
  top: new THREE.Vector3(0, 1, 0),
  bottom: new THREE.Vector3(0, -1, 0),
  front: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(0, 0, -1),
  right: new THREE.Vector3(1, 0, 0),
  left: new THREE.Vector3(-1, 0, 0),
};

export class PawnManager {
  constructor({ eventBus, inputManager, aspect = 1, config = {} }) {
    if (!eventBus || !inputManager) {
      throw new Error('PawnManager requires eventBus and inputManager.');
    }

    this.eventBus = eventBus;
    this.inputManager = inputManager;
    this._camCfg = { ...CAM_CFG, ...config };
    this.aspect = Math.max(this._camCfg.minAspect, aspect);

    const reversedZEnabled = config.reversedZ ?? true;
    const fallbackFar = config.far ?? this._camCfg.far;
    const fov = config.fov ?? this._camCfg.fov;
    const near = config.near ?? this._camCfg.near;
    const far = reversedZEnabled ? Infinity : fallbackFar;
    const initialPerspFar = Number.isFinite(far) ? far : this._camCfg.infinitePerspFar;
    const initialOrthoDepth = this._computeOrthoDepth(far);
    const orthoHalf = config.defaultOrthoSize ?? this._camCfg.defaultOrthoSize;

    this.perspectiveCamera = new THREE.PerspectiveCamera(fov, this.aspect, near, initialPerspFar);
    this.orthographicCamera = new THREE.OrthographicCamera(
      -orthoHalf * this.aspect,
      orthoHalf * this.aspect,
      orthoHalf,
      -orthoHalf,
      -initialOrthoDepth,
      initialOrthoDepth
    );

    const initPosCfg = config.initialPosition ?? this._camCfg.initialPosition;
    const initTargetCfg = config.initialTarget ?? this._camCfg.initialTarget;

    this._defaultConfig = {
      fov,
      near,
      far,
      fallbackFar,
      orthoHalf,
      position: new THREE.Vector3(initPosCfg.x, initPosCfg.y, initPosCfg.z),
      target: new THREE.Vector3(initTargetCfg.x, initTargetCfg.y, initTargetCfg.z),
    };

    const initPos = this._defaultConfig.position.clone();
    this.perspectiveCamera.position.copy(initPos);
    this.perspectiveCamera.lookAt(this._defaultConfig.target);

    this.orthographicCamera.position.copy(initPos);
    this.orthographicCamera.quaternion.copy(this.perspectiveCamera.quaternion);
    this._orthoHalfHeight = orthoHalf;
    this._perspNear = near;
    this._perspFar = far;
    this._reversedZ = Boolean(reversedZEnabled);
    this._fovTarget = fov;

    const origUpdateProj = this.perspectiveCamera.updateProjectionMatrix.bind(this.perspectiveCamera);
    this.perspectiveCamera.updateProjectionMatrix = () => {
      if (this._reversedZ && !Number.isFinite(this._perspFar)) {
        this.perspectiveCamera.far = this._camCfg.infinitePerspFar;
      }
      origUpdateProj();
    };

    this.projection = 'perspective';
    this.camera = this.perspectiveCamera;

    this._controllers = new Map();
    this._activeController = null;
    this._activeMode = null;

    this._unsubs = this._bindEvents();
    this.eventBus.on('scene:changed', () => {
      this._boundsDirty = true;
    });
    this.eventBus.on('entity:transformUpdated', () => {
      this._boundsDirty = true;
    });
  }

  /**
   * Half-depth of the orthographic volume. Orthographic depth is linear, so a huge range only wastes
   * precision (z-fighting / vanishing meshes). It is fitted to the scene and capped by the far plane.
   */
  _computeOrthoDepth(far) {
    const cap = Number.isFinite(far)
      ? Math.max(this._camCfg.minOrthoDepth, far)
      : this._camCfg.infiniteOrthoDepth;
    const maxDepth = this._camCfg.maxOrthoDepth ?? cap;
    const fit = this._fitOrthoDepth ?? cap;
    return Math.min(cap, maxDepth, Math.max(this._camCfg.minOrthoDepth, fit));
  }

  /** Lets the pawn fit its orthographic depth to the scene (`() => Object3D`). */
  setSceneBoundsProvider(provider) {
    this._boundsProvider = typeof provider === 'function' ? provider : null;
    this._boundsDirty = true;
  }

  _refreshOrthoDepth(dt) {
    if (this.projection !== 'orthographic' || !this._boundsProvider) return;

    this._boundsTimer = (this._boundsTimer ?? 0) + dt;
    if (this._boundsDirty && this._boundsTimer > 0.25) {
      this._boundsTimer = 0;
      this._boundsDirty = false;
      const root = this._boundsProvider();
      this._sceneSphere = this._sceneSphere ?? new THREE.Sphere();
      const box = new THREE.Box3();
      if (root) box.setFromObject(root);
      if (box.isEmpty()) this._sceneSphere.set(new THREE.Vector3(), 0);
      else box.getBoundingSphere(this._sceneSphere);
    }

    const sphere = this._sceneSphere;
    const dist = sphere ? this.orthographicCamera.position.distanceTo(sphere.center) : 0;
    const fit = ((sphere?.radius ?? 0) + dist) * (this._camCfg.orthoDepthPadding ?? 2.5);
    const prev = this._fitOrthoDepth ?? 0;
    // Only touch the projection when the fitted depth moved noticeably.
    if (prev > 0 && Math.abs(fit - prev) / prev < 0.1) return;
    this._fitOrthoDepth = fit;

    const depth = this._computeOrthoDepth(this._perspFar);
    if (Math.abs(this.orthographicCamera.far - depth) < 1e-3) return;
    this.orthographicCamera.near = -depth;
    this.orthographicCamera.far = depth;
    this.orthographicCamera.updateProjectionMatrix();
  }

  _emitLensChanged() {
    this.eventBus.emit('camera:lensChanged', {
      fov: this.perspectiveCamera.fov,
      near: this.perspectiveCamera.near,
      far: this._perspFar,
      projection: this.projection,
    });
  }

  _syncCameraPairTransform(sourceCam) {
    for (const cam of [this.perspectiveCamera, this.orthographicCamera]) {
      if (cam === sourceCam) continue;
      cam.position.copy(sourceCam.position);
      cam.quaternion.copy(sourceCam.quaternion);
      cam.up.copy(sourceCam.up);
    }
  }

  _bindEvents() {
    return [
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (action === 'camera.mode.surveyor' || action === 'camera.mode.orbit') {
          this.setMode('surveyor');
        } else if (action === 'camera.mode.drone') {
          this.setMode('drone');
        } else if (action === 'camera.mode.walk') {
          this.setMode('walk');
        } else if (action === 'camera.projection.toggle') {
          this.setProjection(this.projection === 'perspective' ? 'orthographic' : 'perspective');
        }
      }),
      this.eventBus.on('pawn:setMode', ({ mode } = {}) => {
        if (mode) this.setMode(mode);
      }),
      this.eventBus.on('camera:setProjection', ({ projection } = {}) => {
        if (projection) this.setProjection(projection);
      }),
      this.eventBus.on('camera:setViewPreset', ({ view } = {}) => {
        if (view) this.setViewPreset(view);
      }),
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (action !== this._camCfg.resetFovAction) return;
        // Like the C / Z zoom keys: only while flying (Surveyor RMB fly), Drone or Walk. In Surveyor orbit the key is
        // free for other tools (e.g. section cut).
        const ctrl = this._activeController;
        const canReset =
          this._activeMode === 'drone' ||
          this._activeMode === 'walk' ||
          (this._activeMode === 'surveyor' && Boolean(ctrl?._isFlyActive?.()));
        if (canReset) this.resetFov();
      }),
      this.eventBus.on('camera:updateLens', (patch = {}) => {
        this.updateLens(patch);
      }),
      this.eventBus.on('render:reversedZChanged', ({ reversedZ } = {}) => {
        this._reversedZ = Boolean(reversedZ);
        if (this._reversedZ) {
          this._perspFar = Infinity;
          this.perspectiveCamera.far = this._camCfg.infinitePerspFar;
        } else if (!Number.isFinite(this._perspFar) || this._perspFar > this._camCfg.maxStandardFar) {
          this._perspFar = this._defaultConfig.fallbackFar;
          this.perspectiveCamera.far = this._perspFar;
        }
        const orthoDepth = this._computeOrthoDepth(this._perspFar);
        this.orthographicCamera.near = -orthoDepth;
        this.orthographicCamera.far = orthoDepth;
        this.perspectiveCamera.updateProjectionMatrix();
        this._updateOrthoFrustum();
        this._emitLensChanged();
      }),
    ];
  }

  registerController(mode, controller) {
    this._controllers.set(mode, controller);
    return controller;
  }

  get activeMode() {
    return this._activeMode;
  }

  get activeController() {
    return this._activeController;
  }

  setMode(mode) {
    const next = this._controllers.get(mode);
    if (!next || this._activeMode === mode) return;

    this._activeController?.deactivate?.();
    this._activeMode = mode;
    this._activeController = next;
    this._activeController.activate?.();

    this.eventBus.emit('pawn:modeChanged', { mode });
  }

  setProjection(projection) {
    const nextProj = projection === 'orthographic' ? 'orthographic' : 'perspective';
    if (this.projection === nextProj) return;

    const prevCam = this.camera;
    const pivot = this._activeController?.target ?? this._defaultConfig.target;
    const dist = Math.max(this._camCfg.minSwitchDistance, prevCam.position.distanceTo(pivot));

    if (nextProj === 'orthographic') {
      const halfH = dist * Math.tan(THREE.MathUtils.degToRad(this.perspectiveCamera.fov * 0.5));
      this._orthoHalfHeight = Math.max(this._camCfg.minOrthoHalfHeight, halfH);
      this.orthographicCamera.position.copy(prevCam.position);
      this.orthographicCamera.quaternion.copy(prevCam.quaternion);
      this.orthographicCamera.up.copy(prevCam.up);
      this._boundsDirty = true;
      const orthoDepth = this._computeOrthoDepth(this._perspFar);
      this.orthographicCamera.near = -orthoDepth;
      this.orthographicCamera.far = orthoDepth;
      this.orthographicCamera.zoom = 1;
      this._updateOrthoFrustum();
      this.camera = this.orthographicCamera;
    } else {
      this.perspectiveCamera.position.copy(prevCam.position);
      this.perspectiveCamera.quaternion.copy(prevCam.quaternion);
      this.perspectiveCamera.up.copy(prevCam.up);
      this.perspectiveCamera.near = Math.max(
        this._camCfg.minNear,
        this._perspNear ?? this._camCfg.fallbackPerspNear
      );
      this.perspectiveCamera.far = Math.max(
        this._camCfg.minFar,
        this._perspFar ?? this._camCfg.fallbackPerspFar
      );
      this.perspectiveCamera.updateProjectionMatrix();
      this.camera = this.perspectiveCamera;
    }

    this.projection = nextProj;
    for (const ctrl of this._controllers.values()) {
      ctrl.camera = this.camera;
    }

    this.eventBus.emit('camera:activeCameraChanged', {
      camera: this.camera,
      projection: this.projection,
    });
  }

  setViewPreset(view) {
    const dir = VIEW_DIRECTIONS[view];
    if (!dir) return;

    if (this._activeMode !== 'surveyor') {
      this.setMode('surveyor');
    }

    const ctrl = this._activeController;
    const hasSelected =
      Array.isArray(ctrl?._selectedObjects) && ctrl._selectedObjects.length > 0;
    const pivot = hasSelected ? (ctrl._resolveSelectionCentroid?.() ?? ctrl.target) : null;

    this.camera.up.set(0, 1, 0);

    if (pivot) {
      // Orbit around the active selection centroid while preserving current distance
      ctrl.setTarget?.(pivot);
      const dist = Math.max(
        ctrl?.config?.minDistance ?? this._camCfg.minSwitchDistance,
        this.camera.position.distanceTo(pivot)
      );
      this.camera.position.copy(pivot).addScaledVector(dir, dist);
      this.camera.lookAt(pivot);
    } else {
      // Without a selection, rotate orientation in place from the current camera position
      const lookTarget = this.camera.position.clone().sub(dir);
      this.camera.lookAt(lookTarget);
    }

    // Keep perspective and orthographic cameras synchronized across manual projection switches
    this._syncCameraPairTransform(this.camera);
    ctrl?._syncAngles?.();
  }

  get fovTarget() {
    return this._fovTarget;
  }

  /** Applies a FOV to the lens immediately (no easing) and emits `camera:lensChanged`. */
  _applyFov(fov) {
    const next = Math.min(this._camCfg.maxFov, Math.max(this._camCfg.minFov, fov));
    if (Math.abs(next - this.perspectiveCamera.fov) <= this._camCfg.fovEpsilon) return;
    this.perspectiveCamera.fov = next;
    this.perspectiveCamera.updateProjectionMatrix();
    this._emitLensChanged();
  }

  /** Instant FOV (toolbar sliders, resets). Also moves the smoothing target so nothing drifts back. */
  setFov(fov) {
    if (!Number.isFinite(fov)) return;
    this._fovTarget = Math.min(this._camCfg.maxFov, Math.max(this._camCfg.minFov, fov));
    this._applyFov(this._fovTarget);
  }

  /** Smooth FOV: sets the goal; `update()` eases the real lens toward it (zoom keys, reset key). */
  requestFov(fov) {
    if (!Number.isFinite(fov)) return;
    this._fovTarget = Math.min(this._camCfg.maxFov, Math.max(this._camCfg.minFov, fov));
  }

  _updateFovSmoothing(dt) {
    const current = this.perspectiveCamera.fov;
    const diff = this._fovTarget - current;
    if (Math.abs(diff) <= 1e-6) return;
    const snap = this._camCfg.fovSnapEpsilon ?? 0.01;
    if (Math.abs(diff) <= snap) {
      this._applyFov(this._fovTarget);
      this.perspectiveCamera.fov = this._fovTarget;
      this.perspectiveCamera.updateProjectionMatrix();
      return;
    }
    const speed = Math.max(0.1, Number(this._camCfg.fovSmoothSpeed ?? 9));
    this._applyFov(current + diff * (1 - Math.exp(-speed * Math.min(dt, 0.1))));
  }

  resetFov() {
    this.requestFov(this._defaultConfig.fov);
  }

  updateLens({ fov, near, far } = {}) {
    if (typeof fov === 'number' && Number.isFinite(fov)) {
      this.perspectiveCamera.fov = Math.min(this._camCfg.maxFov, Math.max(this._camCfg.minFov, fov));
      this._fovTarget = this.perspectiveCamera.fov;
    }
    if (typeof near === 'number' && Number.isFinite(near)) {
      this._perspNear = Math.max(this._camCfg.minNear, near);
      this.perspectiveCamera.near = this._perspNear;
    }
    if (typeof far === 'number' && !Number.isNaN(far)) {
      const clamped = Math.max(this._camCfg.minFar, far);
      if (this._reversedZ) {
        this._perspFar = clamped >= this._camCfg.infiniteFarThreshold ? Infinity : clamped;
      } else {
        this._perspFar = Math.min(this._camCfg.maxStandardFar, clamped);
      }
      this.perspectiveCamera.far = Number.isFinite(this._perspFar)
        ? this._perspFar
        : this._camCfg.infinitePerspFar;
      const orthoDepth = this._computeOrthoDepth(this._perspFar);
      this.orthographicCamera.near = -orthoDepth;
      this.orthographicCamera.far = orthoDepth;
    }
    this.perspectiveCamera.updateProjectionMatrix();
    this._updateOrthoFrustum();
    this._emitLensChanged();
  }

  _updateOrthoFrustum() {
    const halfH = this._orthoHalfHeight;
    const halfW = halfH * this.aspect;
    this.orthographicCamera.left = -halfW;
    this.orthographicCamera.right = halfW;
    this.orthographicCamera.top = halfH;
    this.orthographicCamera.bottom = -halfH;
    this.orthographicCamera.updateProjectionMatrix();
  }

  resetToDefault() {
    const def = this._defaultConfig;
    if (!def) return;

    this.setMode('surveyor');
    this.setProjection('perspective');

    this._perspNear = def.near;
    this._perspFar = this._reversedZ ? Infinity : def.fallbackFar;
    this._orthoHalfHeight = def.orthoHalf;

    this.perspectiveCamera.fov = def.fov;
    this._fovTarget = def.fov;
    this.perspectiveCamera.near = def.near;
    this.perspectiveCamera.far = Number.isFinite(this._perspFar)
      ? this._perspFar
      : this._camCfg.infinitePerspFar;
    this.perspectiveCamera.up.set(0, 1, 0);
    this.perspectiveCamera.position.copy(def.position);
    this.perspectiveCamera.lookAt(def.target);
    this.perspectiveCamera.updateProjectionMatrix();

    this.orthographicCamera.up.set(0, 1, 0);
    this.orthographicCamera.position.copy(def.position);
    this.orthographicCamera.quaternion.copy(this.perspectiveCamera.quaternion);
    this.orthographicCamera.zoom = 1;
    this._updateOrthoFrustum();

    const ctrl = this._activeController;
    if (ctrl) {
      ctrl.clearTarget?.();
      ctrl._focusGoal = null;
      ctrl._orbitGoal = null;
      ctrl._syncAngles?.();
    }

    this._emitLensChanged();
  }

  resize(width, height) {
    this.aspect = Math.max(this._camCfg.minAspect, width / Math.max(1, height));
    this.perspectiveCamera.aspect = this.aspect;
    this.perspectiveCamera.updateProjectionMatrix();
    this._updateOrthoFrustum();
  }

  update(dt, ctx) {
    this._activeController?.update?.(dt, ctx);
    this._updateFovSmoothing(dt);
    this._refreshOrthoDepth(dt);
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
    for (const controller of this._controllers.values()) {
      controller.dispose?.();
    }
    this._controllers.clear();
    this._activeController = null;
  }
}
