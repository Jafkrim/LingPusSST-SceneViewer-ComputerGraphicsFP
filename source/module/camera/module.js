// Host of the camera feature. Plugin folder: mode (walk, surveyor, drone).
// Owns PerspectiveCamera and OrthographicCamera plus the neutral pose { position, yaw, pitch, roll }.
// Provides the "camera" service.
import { Box3, OrthographicCamera, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { nameHumanize }  from '../../shared/naming/nameHumanize.js';
import { numberClamp }   from '../../shared/math/numberClamp.js';
import { pluginTrack }   from '../../shared/plugin/pluginTrack.js';
import { poseCopy, poseCreate, poseSame, poseSet } from './lib/poseKeep.js';

const VIEW_DIRECTIONS = {
  top    : new Vector3(0, 1, 0),
  bottom : new Vector3(0, -1, 0),
  front  : new Vector3(0, 0, 1),
  back   : new Vector3(0, 0, -1),
  right  : new Vector3(1, 0, 0),
  left   : new Vector3(-1, 0, 0),
};

let hostCtx          = null;
let perspCam         = null;
let orthoCam         = null;
let activeCam        = null;
let projection       = 'perspective';
let aspect           = 1.7778;
let perspNear        = 0.1;
let perspFar         = 1000;
let orthoHalfHeight  = 12;
let fitOrthoDepth    = null;
let fovTarget        = 60;
let reversedZ        = true;
let gizmoDragging    = false;
let boundsDirty      = true;
let boundsTimer      = 0;
let tracker          = null;
let owner            = null;
let ready            = false;
let kept             = null;
let waited           = 0;

const pose        = poseCreate();
const binds       = new Map();
const sceneSphere = new Sphere();
const tmpBox      = new Box3();
const tmpDir      = new Vector3();

const chosen     = (ctx) => ctx.settings.get('modeFor')[ctx.mode.current] ?? null;
const ownerValue = () => tracker?.entries().find(({ handle }) => handle === owner)?.value ?? null;
const sceneOf = (ctx) => ctx.service.get('world')?.sceneId() ?? ctx.settings.get('sceneFallback');
const keyOf   = (ctx, file) => ctx.settings.get('sessionKey').replace('{scene}', sceneOf(ctx)).replace('{mode}', file);

function keep(ctx) {
  if (!owner) return;
  ctx.session.set(keyOf(ctx, owner.file), {
    pose  : poseCopy(pose),
    state : owner.has('serializeState') ? owner.serializeState() : null,
  });
  kept   = poseCopy(pose);
  waited = 0;
}

function bindKeys(ctx) {
  const input = ctx.service.require('input');
  const live  = new Set(ctx.plugins('mode').map((h) => h.id));
  for (const [id, unbind] of binds) {
    if (!live.has(id)) { unbind(); binds.delete(id); }
  }
  for (const handle of ctx.plugins('mode')) {
    const keys = handle.ctx.settings.get('keys') ?? [];
    if (binds.has(handle.id) || !keys.length) continue;
    binds.set(handle.id, input.bind(handle.ctx.settings.get('action'), keys));
  }
}

function computeOrthoDepth(ctx, far) {
  const get = ctx.settings.get;
  const cap = Number.isFinite(far) ? Math.max(get('minOrthoDepth'), far) : get('infiniteOrthoDepth');
  const maxD = get('maxOrthoDepth') ?? cap;
  const fit  = fitOrthoDepth ?? cap;
  return Math.min(cap, maxD, Math.max(get('minOrthoDepth'), fit));
}

function updateOrthoFrustum() {
  if (!orthoCam) return;
  const halfW = orthoHalfHeight * aspect;
  orthoCam.left   = -halfW;
  orthoCam.right  = halfW;
  orthoCam.top    = orthoHalfHeight;
  orthoCam.bottom = -orthoHalfHeight;
  orthoCam.updateProjectionMatrix();
}

function syncPoseToCameras() {
  for (const cam of [perspCam, orthoCam]) {
    if (!cam) continue;
    cam.position.set(pose.position.x, pose.position.y, pose.position.z);
    cam.rotation.set(pose.pitch, pose.yaw, pose.roll ?? 0, 'YXZ');
    cam.up.set(0, 1, 0);
    cam.updateMatrixWorld(true);
  }
}

function emitLensChanged(ctx) {
  ctx?.emit('camera:lensChanged', {
    fov        : perspCam.fov,
    near       : perspCam.near,
    far        : perspFar,
    projection,
  });
}

function applyFov(ctx, nextFov) {
  const get = ctx.settings.get;
  const clamped = numberClamp(nextFov, get('minFov'), get('maxFov'));
  if (Math.abs(clamped - perspCam.fov) <= get('fovEpsilon')) return;
  perspCam.fov = clamped;
  perspCam.updateProjectionMatrix();
  emitLensChanged(ctx);
}

export default {
  init(ctx) {
    hostCtx = ctx;
    const get = ctx.settings.get;
    aspect          = Math.max(get('minAspect'), get('aspect'));
    perspNear       = get('near');
    perspFar        = get('far');
    orthoHalfHeight = get('defaultOrthoSize');
    fovTarget       = get('fov');
    projection      = get('projection') === 'orthographic' ? 'orthographic' : 'perspective';

    const initPerspFar = reversedZ ? get('infinitePerspFar') : perspFar;
    perspCam = new PerspectiveCamera(get('fov'), aspect, perspNear, initPerspFar);
    const origUpdateProj = perspCam.updateProjectionMatrix.bind(perspCam);
    perspCam.updateProjectionMatrix = () => {
      if (reversedZ && !Number.isFinite(perspFar)) {
        perspCam.far = get('infinitePerspFar');
      }
      origUpdateProj();
    };

    const orthoDepth = computeOrthoDepth(ctx, perspFar);
    orthoCam = new OrthographicCamera(
      -orthoHalfHeight * aspect,
      orthoHalfHeight * aspect,
      orthoHalfHeight,
      -orthoHalfHeight,
      -orthoDepth,
      orthoDepth
    );
    activeCam = projection === 'orthographic' ? orthoCam : perspCam;

    ctx.settings.onChange((val, key) => {
      if (key === 'fov') fovTarget = numberClamp(val, get('minFov'), get('maxFov'));
      if (key === 'near') perspNear = Math.max(get('minNear'), val);
      if (key === 'far') perspFar = val;
      perspCam.fov  = fovTarget;
      perspCam.near = perspNear;
      if (!reversedZ || Number.isFinite(perspFar)) perspCam.far = perspFar;
      perspCam.updateProjectionMatrix();
      updateOrthoFrustum();
      emitLensChanged(ctx);
    });

    const api = {
      get object()             { return activeCam; },
      get perspectiveCamera()  { return perspCam; },
      get orthographicCamera() { return orthoCam; },
      get projection()         { return projection; },
      get fovTarget()          { return fovTarget; },
      get mode()               { return chosen(ctx); },
      get orthoHalfHeight()    { return orthoHalfHeight; },
      setOrthoHalfHeight(next) {
        orthoHalfHeight = Math.max(get('minOrthoHalfHeight'), next);
        updateOrthoFrustum();
      },
      modes: () => ctx.plugins('mode').map((h) => ({
        id     : h.file,
        label  : nameHumanize(h.file),
        action : h.ctx.settings.get('action'),
      })),
      pose: {
        get : () => poseCopy(pose),
        set : (partial) => { poseSet(pose, partial); syncPoseToCameras(); },
      },
      lens: () => ({
        fov        : perspCam.fov,
        near       : perspCam.near,
        far        : perspFar,
        projection,
      }),
      requestFov(next) {
        if (Number.isFinite(next)) fovTarget = numberClamp(next, get('minFov'), get('maxFov'));
      },
      setFov(next) {
        if (!Number.isFinite(next)) return;
        fovTarget = numberClamp(next, get('minFov'), get('maxFov'));
        applyFov(ctx, fovTarget);
      },
      resetFov() {
        fovTarget = get('fov');
      },
      updateLens({ fov, near, far } = {}) {
        if (typeof fov === 'number' && Number.isFinite(fov)) {
          fovTarget    = numberClamp(fov, get('minFov'), get('maxFov'));
          perspCam.fov = fovTarget;
        }
        if (typeof near === 'number' && Number.isFinite(near)) {
          perspNear     = Math.max(get('minNear'), near);
          perspCam.near = perspNear;
        }
        if (typeof far === 'number' && !Number.isNaN(far)) {
          const clamped = Math.max(get('minFar'), far);
          perspFar = reversedZ
            ? (clamped >= get('infiniteFarThreshold') ? Infinity : clamped)
            : Math.min(get('maxStandardFar'), clamped);
          perspCam.far = Number.isFinite(perspFar) ? perspFar : get('infinitePerspFar');
          const d = computeOrthoDepth(ctx, perspFar);
          orthoCam.near = -d;
          orthoCam.far  = d;
        }
        perspCam.updateProjectionMatrix();
        updateOrthoFrustum();
        emitLensChanged(ctx);
      },
      setProjection(next) {
        const nextProj = next === 'orthographic' ? 'orthographic' : 'perspective';
        if (projection === nextProj) return;
        syncPoseToCameras();
        const pivot = ownerValue()?.getTarget?.() ?? null;
        const px = pivot?.x ?? 0;
        const py = pivot?.y ?? 0;
        const pz = pivot?.z ?? 0;
        const dist = Math.max(
          get('minSwitchDistance'),
          Math.hypot(pose.position.x - px, pose.position.y - py, pose.position.z - pz)
        );
        if (nextProj === 'orthographic') {
          const halfH = dist * Math.tan((perspCam.fov * 0.5 * Math.PI) / 180);
          orthoHalfHeight = Math.max(get('minOrthoHalfHeight'), halfH);
          boundsDirty = true;
          const d = computeOrthoDepth(ctx, perspFar);
          orthoCam.near = -d;
          orthoCam.far  = d;
          orthoCam.zoom = 1;
          updateOrthoFrustum();
          activeCam = orthoCam;
        } else {
          perspCam.near = Math.max(get('minNear'), perspNear ?? get('fallbackPerspNear'));
          perspCam.far  = Number.isFinite(perspFar) ? Math.max(get('minFar'), perspFar) : get('infinitePerspFar');
          perspCam.updateProjectionMatrix();
          activeCam = perspCam;
        }
        projection = nextProj;
        ctx.emit('camera:activeCameraChanged', { camera: activeCam, projection });
        emitLensChanged(ctx);
      },
      toggleProjection() {
        api.setProjection(projection === 'perspective' ? 'orthographic' : 'perspective');
      },
      setMode(file) {
        if (!ctx.plugins('mode').some((h) => h.file === file)) return false;
        if (file === chosen(ctx)) return true;
        keep(ctx);
        ctx.settings.set('modeFor', { ...get('modeFor'), [ctx.mode.current]: file });
        tracker?.sync();
        ctx.emit('camera:modeChanged', { mode: file });
        return true;
      },
      setViewPreset(view) {
        const dir = VIEW_DIRECTIONS[view];
        if (!dir) return false;
        if (chosen(ctx) !== 'surveyor') api.setMode('surveyor');

        const pivot = ownerValue()?.getTarget?.() ?? null;
        if (pivot) {
          const dist = Math.max(
            get('minSwitchDistance'),
            Math.hypot(pose.position.x - pivot.x, pose.position.y - pivot.y, pose.position.z - pivot.z)
          );
          pose.position.x = pivot.x + dir.x * dist;
          pose.position.y = pivot.y + dir.y * dist;
          pose.position.z = pivot.z + dir.z * dist;
          perspCam.position.set(pose.position.x, pose.position.y, pose.position.z);
          perspCam.lookAt(pivot.x, pivot.y, pivot.z);
        } else {
          perspCam.position.set(pose.position.x, pose.position.y, pose.position.z);
          perspCam.lookAt(pose.position.x - dir.x, pose.position.y - dir.y, pose.position.z - dir.z);
        }
        perspCam.rotation.order = 'YXZ';
        pose.yaw   = perspCam.rotation.y;
        pose.pitch = perspCam.rotation.x;
        pose.roll  = 0;
        syncPoseToCameras();
        ownerValue()?.onExternalPose?.();
        return true;
      },
      setGizmoDragging : (v) => { gizmoDragging = Boolean(v); },
      isGizmoDragging  : () => gizmoDragging,
      isNavigating     : () => Boolean(ownerValue()?.isNavigating?.()),
    };

    ctx.service.provide('camera', api);
  },

  async activate(ctx) {
    const camService = ctx.service.get('camera');
    tracker = pluginTrack(ctx, 'mode', {
      api: {
        pose,
        orthoHalfHeight : { get: () => orthoHalfHeight, set: (v) => camService.setOrthoHalfHeight(v) },
        gizmoDragging   : () => gizmoDragging,
        requestFov      : (fov) => camService.requestFov(fov),
        fovTarget       : () => fovTarget,
        projection      : () => projection,
        lens            : () => camService.lens(),
      },
      pick: (handle) => handle.file === chosen(ctx),
      before: (handle) => {
        const mine   = ctx.session.get(keyOf(ctx, handle.file));
        const policy = handle.ctx.settings.get('onSwitchFrom');
        if (mine?.state != null && handle.has('restoreState')) handle.restoreState(mine.state);
        const spawn = handle.ctx.settings.get('useSpawn') ? ctx.service.get('world')?.spawn() : null;
        if (policy === 'restore-own' || !ready) poseSet(pose, mine?.pose ?? spawn ?? handle.ctx.settings.get('start'));
        syncPoseToCameras();
        owner = handle;
        ready = true;
        kept  = poseCopy(pose);
        ctx.emit('camera:modeChanged', { mode: handle.file });
      },
    });

    ctx.on('mode:changed', () => {
      keep(ctx);
      if (ctx.mode.current === 'playing' && projection !== 'perspective') {
        camService.setProjection('perspective');
      }
    });
    ctx.on('app:flush', () => keep(ctx));
    ctx.on('world:changed', () => { boundsDirty = true; });
    ctx.on('world:sceneLoaded', () => { boundsDirty = true; });

    ctx.on('input:action', ({ action }) => {
      const handle = ctx.plugins('mode').find((item) => item.ctx.settings.get('action') === action);
      if (handle) { camService.setMode(handle.file); return; }
      if (action === 'camera.projectionToggle' && ctx.mode.current === 'editing') {
        camService.toggleProjection();
      } else if (action === 'camera.zoomReset') {
        const val = ownerValue();
        const can = typeof val?.canResetFov === 'function' ? val.canResetFov() : true;
        if (can) camService.resetFov();
      }
    });

    ctx.on('rendering:resized', ({ aspect: nextAspect }) => {
      aspect = Math.max(ctx.settings.get('minAspect'), nextAspect);
      perspCam.aspect = aspect;
      perspCam.updateProjectionMatrix();
      updateOrthoFrustum();
    });

    ctx.on('rendering:reversedZChanged', ({ reversedZ: nextRevZ }) => {
      reversedZ = Boolean(nextRevZ);
      const get = ctx.settings.get;
      if (reversedZ) {
        perspFar     = Infinity;
        perspCam.far = get('infinitePerspFar');
      } else if (!Number.isFinite(perspFar) || perspFar > get('maxStandardFar')) {
        perspFar     = get('fallbackPerspFar');
        perspCam.far = perspFar;
      }
      const d = computeOrthoDepth(ctx, perspFar);
      orthoCam.near = -d;
      orthoCam.far  = d;
      perspCam.updateProjectionMatrix();
      updateOrthoFrustum();
      emitLensChanged(ctx);
    });

    // Pull initial Reversed-Z state from rendering if available
    const depthState = ctx.service.get('rendering')?.depthState?.();
    if (depthState) {
      reversedZ = Boolean(depthState.reversedZ);
      perspFar  = reversedZ ? Infinity : ctx.settings.get('far');
      perspCam.far = Number.isFinite(perspFar) ? perspFar : ctx.settings.get('infinitePerspFar');
      perspCam.updateProjectionMatrix();
    }

    await tracker.start(() => bindKeys(ctx));
  },

  update(frame) {
    tracker?.update(frame);

    // Smooth FOV easing toward target
    const get  = hostCtx.settings.get;
    const diff = fovTarget - perspCam.fov;
    if (Math.abs(diff) > 1e-6) {
      if (Math.abs(diff) <= get('fovSnapEpsilon')) applyFov(hostCtx, fovTarget);
      else applyFov(hostCtx, perspCam.fov + diff * (1 - Math.exp(-Math.max(0.1, get('fovSmoothSpeed')) * frame.rawDt)));
    }

    // Fit orthographic clip depth periodically
    if (projection === 'orthographic') {
      boundsTimer += frame.rawDt;
      if (boundsDirty && boundsTimer > 0.25) {
        boundsTimer = 0;
        boundsDirty = false;
        const world = hostCtx.service.get('world');
        const root  = world?.roots?.()?.entities ?? world?.scene;
        tmpBox.makeEmpty();
        if (root) tmpBox.setFromObject(root);
        if (tmpBox.isEmpty()) sceneSphere.set(tmpDir.set(0, 0, 0), 0);
        else tmpBox.getBoundingSphere(sceneSphere);
      }
      const dist = orthoCam.position.distanceTo(sceneSphere.center);
      const fit  = (sceneSphere.radius + dist) * get('orthoDepthPadding');
      const prev = fitOrthoDepth ?? 0;
      if (prev === 0 || Math.abs(fit - prev) / prev >= 0.1) {
        fitOrthoDepth = fit;
        const d = computeOrthoDepth(hostCtx, perspFar);
        if (Math.abs(orthoCam.far - d) >= 1e-3) {
          orthoCam.near = -d;
          orthoCam.far  = d;
          orthoCam.updateProjectionMatrix();
        }
      }
    }

    if (owner?.active) {
      if (poseSame(pose, kept)) waited = 0;
      else if ((waited += frame.rawDt) >= get('saveInterval')) keep(hostCtx);
    }

    syncPoseToCameras();
  },

  deactivate(ctx) {
    keep(ctx);
    for (const unbind of binds.values()) unbind();
    binds.clear();
    tracker?.clear();
  },

  dispose() {
    hostCtx       = null;
    owner         = null;
    ready         = false;
    gizmoDragging = false;
  },
};
