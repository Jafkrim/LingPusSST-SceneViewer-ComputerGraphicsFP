import * as THREE from 'three';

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
    this.aspect = Math.max(0.01, aspect);

    const reversedZEnabled = config.reversedZ ?? true;
    const fallbackFar = config.far ?? 1000;
    const fov = config.fov ?? 60;
    const near = config.near ?? 0.3;
    const far = reversedZEnabled ? Infinity : fallbackFar;
    const initialPerspFar = Number.isFinite(far) ? far : 1e12;
    const initialOrthoDepth = Number.isFinite(far) ? Math.max(2000, far) : 1000000;
    const orthoHalf = config.defaultOrthoSize ?? 12;

    this.perspectiveCamera = new THREE.PerspectiveCamera(fov, this.aspect, near, initialPerspFar);
    this.orthographicCamera = new THREE.OrthographicCamera(
      -orthoHalf * this.aspect,
      orthoHalf * this.aspect,
      orthoHalf,
      -orthoHalf,
      -initialOrthoDepth,
      initialOrthoDepth
    );

    this._defaultConfig = {
      fov,
      near,
      far,
      fallbackFar,
      orthoHalf,
      position: new THREE.Vector3(
        config.initialPosition?.x ?? 5,
        config.initialPosition?.y ?? 3.5,
        config.initialPosition?.z ?? 5
      ),
      target: new THREE.Vector3(0, 0, 0),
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

    const origUpdateProj = this.perspectiveCamera.updateProjectionMatrix.bind(this.perspectiveCamera);
    this.perspectiveCamera.updateProjectionMatrix = () => {
      if (this._reversedZ && !Number.isFinite(this._perspFar)) {
        this.perspectiveCamera.far = 1e12;
      }
      origUpdateProj();
    };

    this.projection = 'perspective';
    this.camera = this.perspectiveCamera;

    this._controllers = new Map();
    this._activeController = null;
    this._activeMode = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.eventBus.on('input:action:down', ({ action } = {}) => {
      if (action === 'camera.mode.surveyor' || action === 'camera.mode.orbit') this.setMode('surveyor');
      else if (action === 'camera.mode.drone') this.setMode('drone');
      else if (action === 'camera.mode.walk') this.setMode('walk');
    });

    this.eventBus.on('pawn:setMode', ({ mode } = {}) => {
      if (mode) this.setMode(mode);
    });

    this.eventBus.on('camera:setProjection', ({ projection } = {}) => {
      if (projection) this.setProjection(projection);
    });

    this.eventBus.on('camera:setViewPreset', ({ view } = {}) => {
      if (view) this.setViewPreset(view);
    });

    this.eventBus.on('camera:updateLens', (patch = {}) => {
      this.updateLens(patch);
    });

    this.eventBus.on('render:reversedZChanged', ({ reversedZ } = {}) => {
      this._reversedZ = Boolean(reversedZ);
      if (this._reversedZ) {
        this._perspFar = Infinity;
        this.perspectiveCamera.far = 1e12;
      } else if (!Number.isFinite(this._perspFar) || this._perspFar > 100000) {
        this._perspFar = this._defaultConfig.fallbackFar;
        this.perspectiveCamera.far = this._perspFar;
      }
      const orthoDepth = Number.isFinite(this._perspFar) ? Math.max(2000, this._perspFar) : 1000000;
      this.orthographicCamera.near = -orthoDepth;
      this.orthographicCamera.far = orthoDepth;
      this.perspectiveCamera.updateProjectionMatrix();
      this._updateOrthoFrustum();
      this.eventBus.emit('camera:lensChanged', {
        fov: this.perspectiveCamera.fov,
        near: this.perspectiveCamera.near,
        far: this._perspFar,
        projection: this.projection,
      });
    });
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
    const pivot = this._activeController?.target ?? new THREE.Vector3(0, 0, 0);
    const dist = Math.max(0.5, prevCam.position.distanceTo(pivot));

    if (nextProj === 'orthographic') {
      const halfH = dist * Math.tan(THREE.MathUtils.degToRad(this.perspectiveCamera.fov * 0.5));
      this._orthoHalfHeight = Math.max(0.25, halfH);
      this.orthographicCamera.position.copy(prevCam.position);
      this.orthographicCamera.quaternion.copy(prevCam.quaternion);
      this.orthographicCamera.up.copy(prevCam.up);
      const orthoDepth = Math.max(2000, this.perspectiveCamera.far);
      this.orthographicCamera.near = -orthoDepth;
      this.orthographicCamera.far = orthoDepth;
      this.orthographicCamera.zoom = 1;
      this._updateOrthoFrustum();
      this.camera = this.orthographicCamera;
    } else {
      this.perspectiveCamera.position.copy(prevCam.position);
      this.perspectiveCamera.quaternion.copy(prevCam.quaternion);
      this.perspectiveCamera.up.copy(prevCam.up);
      this.perspectiveCamera.near = Math.max(0.001, this._perspNear ?? 0.05);
      this.perspectiveCamera.far = Math.max(50, this._perspFar ?? 2000);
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
    const pivot = hasSelected
      ? (ctrl._resolveSelectionCentroid?.() ?? ctrl.target)
      : null;

    this.camera.up.set(0, 1, 0);

    if (pivot) {
      // Jika ada objek terpilih: orbit ke lokasi gizmo/centroid dengan mempertahankan jarak saat ini
      ctrl.setTarget?.(pivot);
      const dist = Math.max(
        ctrl?.config?.minDistance ?? 0.5,
        this.camera.position.distanceTo(pivot)
      );
      this.camera.position.copy(pivot).addScaledVector(dir, dist);
      this.camera.lookAt(pivot);
    } else {
      // Jika tidak ada objek terpilih: pertahankan posisi kamera saat ini, hanya putar arah pandang
      const lookTarget = this.camera.position.clone().sub(dir);
      this.camera.lookAt(lookTarget);
    }

    // Sinkronkan kedua kamera agar posisi dan rotasi selalu selaras saat proyeksi diganti manual
    this.perspectiveCamera.position.copy(this.camera.position);
    this.perspectiveCamera.quaternion.copy(this.camera.quaternion);
    this.perspectiveCamera.up.copy(this.camera.up);

    this.orthographicCamera.position.copy(this.camera.position);
    this.orthographicCamera.quaternion.copy(this.camera.quaternion);
    this.orthographicCamera.up.copy(this.camera.up);

    if (ctrl?._syncAngles) {
      ctrl._syncAngles();
    }
  }

  updateLens({ fov, near, far } = {}) {
    if (typeof fov === 'number' && Number.isFinite(fov)) {
      this.perspectiveCamera.fov = fov;
    }
    if (typeof near === 'number' && Number.isFinite(near)) {
      this._perspNear = Math.max(0.001, near);
      this.perspectiveCamera.near = this._perspNear;
    }
    if (typeof far === 'number' && !Number.isNaN(far)) {
      const clamped = Math.max(50, far);
      if (this._reversedZ) {
        this._perspFar = clamped >= 1000000 ? Infinity : clamped;
      } else {
        this._perspFar = Math.min(100000, clamped);
      }
      this.perspectiveCamera.far = Number.isFinite(this._perspFar) ? this._perspFar : 1e12;
      const orthoDepth = Number.isFinite(this._perspFar) ? Math.max(2000, this._perspFar) : 1000000;
      this.orthographicCamera.near = -orthoDepth;
      this.orthographicCamera.far = orthoDepth;
    }
    this.perspectiveCamera.updateProjectionMatrix();
    this._updateOrthoFrustum();

    this.eventBus.emit('camera:lensChanged', {
      fov: this.perspectiveCamera.fov,
      near: this.perspectiveCamera.near,
      far: this._perspFar,
      projection: this.projection,
    });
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
    this.perspectiveCamera.near = def.near;
    this.perspectiveCamera.far = Number.isFinite(this._perspFar) ? this._perspFar : 1e12;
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

    this.eventBus.emit('camera:lensChanged', {
      fov: this.perspectiveCamera.fov,
      near: this.perspectiveCamera.near,
      far: this._perspFar,
      projection: this.projection,
    });
  }

  resize(width, height) {
    this.aspect = Math.max(0.01, width / Math.max(1, height));
    this.perspectiveCamera.aspect = this.aspect;
    this.perspectiveCamera.updateProjectionMatrix();
    this._updateOrthoFrustum();
  }

  update(dt, ctx) {
    this._activeController?.update?.(dt, ctx);
  }

  dispose() {
    for (const controller of this._controllers.values()) {
      controller.dispose?.();
    }
    this._controllers.clear();
    this._activeController = null;
  }
}
