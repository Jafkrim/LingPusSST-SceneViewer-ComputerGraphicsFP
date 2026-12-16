// Entity builder for spawnable camera presets ({ type: 'camera', presetType: 'static'|'dolly'|'orbit', ... }) + preview/tour playback.
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';

const tmpPos    = new Vector3();
const tmpTarget = new Vector3();
const tmpStart  = new Vector3();
const tmpEnd    = new Vector3();
const tmpCur    = new Vector3();
const tmpQuat   = new Quaternion();
const tmpEuler  = new Euler(0, 0, 0, 'YXZ');
const tmpMat4   = new Matrix4();
const tmpUp     = new Vector3(0, 1, 0);

let activePlayback = null;
const helperGroups = new Set();

function createFrustumGeometry(fovDeg, depth, aspect = 1.6) {
  const halfH = Math.tan(((Number(fovDeg) || 60) * Math.PI) / 360) * depth;
  const halfW = halfH * aspect;
  const z = -depth;

  // Origin -> 4 corners + 4 far-plane edges + top orientation triangle
  const pts = [
    0, 0, 0, -halfW, -halfH, z,
    0, 0, 0,  halfW, -halfH, z,
    0, 0, 0,  halfW,  halfH, z,
    0, 0, 0, -halfW,  halfH, z,
    -halfW, -halfH, z,  halfW, -halfH, z,
     halfW, -halfH, z,  halfW,  halfH, z,
     halfW,  halfH, z, -halfW,  halfH, z,
    -halfW,  halfH, z, -halfW, -halfH, z,
    -halfW * 0.35, halfH * 1.05, z, 0, halfH * 1.45, z,
     halfW * 0.35, halfH * 1.05, z, 0, halfH * 1.45, z,
  ];
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return geo;
}

function applyPoseFromLookAt(cameraSvc, eyePos, lookPos, fov) {
  tmpMat4.lookAt(eyePos, lookPos, tmpUp);
  tmpEuler.setFromRotationMatrix(tmpMat4, 'YXZ');
  cameraSvc.pose.set({
    position : { x: eyePos.x, y: eyePos.y, z: eyePos.z },
    yaw      : tmpEuler.y,
    pitch    : tmpEuler.x,
    roll     : 0,
  });
  if (Number.isFinite(fov)) cameraSvc.setFov(fov);
}

function applyPoseFromObject(cameraSvc, obj, fov) {
  obj.updateMatrixWorld(true);
  obj.getWorldPosition(tmpPos);
  obj.getWorldQuaternion(tmpQuat);
  tmpEuler.setFromQuaternion(tmpQuat, 'YXZ');
  cameraSvc.pose.set({
    position : { x: tmpPos.x, y: tmpPos.y, z: tmpPos.z },
    yaw      : tmpEuler.y,
    pitch    : tmpEuler.x,
    roll     : tmpEuler.z,
  });
  if (Number.isFinite(fov)) cameraSvc.setFov(fov);
}

function syncHelperColors(ctx) {
  const normalCol = ctx.settings.get('frustumColor');
  const activeCol = ctx.settings.get('activeFrustumColor');
  for (const grp of helperGroups) {
    const isAct = activePlayback && activePlayback.entityId === grp.parent?.userData?.entityId;
    const hex   = isAct ? activeCol : normalCol;
    grp.traverse((child) => {
      if (child.material?.color) child.material.color.set(hex);
    });
  }
}

export function activate(ctx, { store }) {
  const get = ctx.settings.get;

  const syncAllVisibility = () => {
    const show = ctx.mode.current === 'editing';
    for (const grp of helperGroups) {
      if (!grp.parent) { helperGroups.delete(grp); continue; }
      grp.visible = show;
    }
  };

  ctx.on('mode:changed', () => {
    syncAllVisibility();
    // Stop editor camera preview when switching modes unless explicitly triggered
    if (ctx.mode.current === 'paused') activePlayback = null;
  });

  ctx.on('world:entityRemoved', ({ id } = {}) => {
    if (activePlayback?.entityId === id) {
      activePlayback = null;
      ctx.emit('world:cameraPresetStateChanged', { activeId: null });
    }
    syncHelperColors(ctx);
  });

  ctx.on('world:sceneLoaded', () => {
    activePlayback = null;
    helperGroups.clear();
    ctx.emit('world:cameraPresetStateChanged', { activeId: null });
  });

  ctx.on('world:activateCameraPreset', ({ id = null } = {}) => {
    if (!id) {
      activePlayback = null;
      syncHelperColors(ctx);
      ctx.emit('world:cameraPresetStateChanged', { activeId: null });
      return;
    }

    const entry  = store.entities.get(id);
    const camera = ctx.service.get('camera');
    if (!entry?.object?.userData?.isCameraPreset || !camera) return;

    const cfg = entry.object.userData.cameraPreset;
    if (cfg.presetType === 'static') {
      activePlayback = null;
      applyPoseFromObject(camera, entry.object, cfg.fov);
      syncHelperColors(ctx);
      ctx.emit('world:cameraPresetStateChanged', { activeId: null });
      return;
    }

    activePlayback = {
      entityId : id,
      elapsed  : 0,
      angleRad : 0,
    };
    syncHelperColors(ctx);
    ctx.emit('world:cameraPresetStateChanged', { activeId: id });
  });

  ctx.scope.add(() => {
    activePlayback = null;
    helperGroups.clear();
  });

  return {
    catalog() {
      return get('catalog') ?? [];
    },
    defaultPosition() {
      return get('clickSpawnPosition') ?? [0, 2, 6];
    },
    build(entity) {
      const asset = entity.asset ?? {};
      const defs  = get('defaults');
      const presetType = ['static', 'dolly', 'orbit'].includes(asset.presetType) ? asset.presetType : 'static';

      const cameraPreset = {
        presetType,
        fov            : Number.isFinite(Number(asset.fov)) ? Number(asset.fov) : defs.fov,
        startOffset    : Array.isArray(asset.startOffset) && asset.startOffset.length >= 3 ? asset.startOffset.map(Number) : [...defs.dolly.startOffset],
        endOffset      : Array.isArray(asset.endOffset)   && asset.endOffset.length >= 3   ? asset.endOffset.map(Number)   : [...defs.dolly.endOffset],
        durationSec    : Number.isFinite(Number(asset.durationSec)) ? Math.max(0.2, Number(asset.durationSec)) : defs.dolly.durationSec,
        loop           : asset.loop !== undefined ? Boolean(asset.loop) : Boolean(defs.dolly.loop),
        pingPong       : asset.pingPong !== undefined ? Boolean(asset.pingPong) : Boolean(defs.dolly.pingPong),
        radius         : Number.isFinite(Number(asset.radius)) ? Math.max(0.2, Number(asset.radius)) : defs.orbit.radius,
        height         : Number.isFinite(Number(asset.height)) ? Number(asset.height) : defs.orbit.height,
        speedDegPerSec : Number.isFinite(Number(asset.speedDegPerSec)) ? Number(asset.speedDegPerSec) : defs.orbit.speedDegPerSec,
        lookAtTargetId : typeof asset.lookAtTargetId === 'string' ? asset.lookAtTargetId : '',
      };

      const group = new Group();
      group.rotation.order = get('rotationOrder') ?? 'YXZ';
      group.userData.isCameraPreset = true;
      group.userData.presetCategory = 'CameraPreset';
      group.userData.presetType     = presetType;
      group.userData.cameraPreset   = cameraPreset;

      const helper = new Group();
      helper.name = 'CameraHelperVisual';
      helper.visible = ctx.mode.current === 'editing';
      helper.userData.isCameraHelper = true;

      const color = new Color(get('frustumColor'));
      const [bw, bh, bd] = get('bodySize');
      const bodyMesh = new Mesh(
        new BoxGeometry(bw, bh, bd),
        new MeshBasicMaterial({ color, transparent: true, opacity: get('bodyOpacity'), depthWrite: false }),
      );
      bodyMesh.userData.isCameraHelper = true;

      const frustumLines = new LineSegments(
        createFrustumGeometry(cameraPreset.fov, get('frustumDepth')),
        new LineBasicMaterial({ color }),
      );
      frustumLines.userData.isCameraHelper = true;

      helper.add(bodyMesh, frustumLines);
      group.add(helper);
      helperGroups.add(helper);

      return group;
    },
  };
}

export function update(ctx, frame) {
  if (!activePlayback) return;
  const world  = ctx.service.get('world');
  const camera = ctx.service.get('camera');
  if (!world || !camera) return;

  // Yield automatically if user starts manually navigating the viewport camera.
  if (camera.isNavigating?.()) {
    activePlayback = null;
    syncHelperColors(ctx);
    ctx.emit('world:cameraPresetStateChanged', { activeId: null });
    return;
  }

  const entry = world.entity(activePlayback.entityId);
  if (!entry?.object?.userData?.isCameraPreset) {
    activePlayback = null;
    ctx.emit('world:cameraPresetStateChanged', { activeId: null });
    return;
  }

  const obj = entry.object;
  const cfg = obj.userData.cameraPreset;
  const dt  = frame.rawDt ?? 0;

  obj.updateMatrixWorld(true);
  obj.getWorldPosition(tmpPos);

  const lookEntry = cfg.lookAtTargetId ? world.entity(cfg.lookAtTargetId) : null;

  if (cfg.presetType === 'dolly') {
    activePlayback.elapsed += dt;
    const dur = Math.max(0.2, Number(cfg.durationSec) || 6);
    let u = activePlayback.elapsed / dur;
    if (cfg.loop) {
      if (cfg.pingPong) {
        const cycle = u % 2;
        u = cycle <= 1 ? cycle : 2 - cycle;
      } else {
        u = u % 1;
      }
    } else if (u >= 1) {
      u = 1;
      activePlayback = null;
      syncHelperColors(ctx);
      ctx.emit('world:cameraPresetStateChanged', { activeId: null });
    }
    // Smoothstep easing for cinematic rail motion
    const t = u * u * (3 - 2 * u);
    tmpStart.set(tmpPos.x + cfg.startOffset[0], tmpPos.y + cfg.startOffset[1], tmpPos.z + cfg.startOffset[2]);
    tmpEnd.set(tmpPos.x + cfg.endOffset[0], tmpPos.y + cfg.endOffset[1], tmpPos.z + cfg.endOffset[2]);
    tmpCur.lerpVectors(tmpStart, tmpEnd, t);

    if (lookEntry?.object) {
      lookEntry.object.getWorldPosition(tmpTarget);
      applyPoseFromLookAt(camera, tmpCur, tmpTarget, cfg.fov);
    } else {
      obj.getWorldQuaternion(tmpQuat);
      tmpEuler.setFromQuaternion(tmpQuat, 'YXZ');
      camera.pose.set({
        position : { x: tmpCur.x, y: tmpCur.y, z: tmpCur.z },
        yaw      : tmpEuler.y,
        pitch    : tmpEuler.x,
        roll     : tmpEuler.z,
      });
      if (Number.isFinite(cfg.fov)) camera.setFov(cfg.fov);
    }
  } else if (cfg.presetType === 'orbit') {
    activePlayback.angleRad += ((Number(cfg.speedDegPerSec) || 25) * Math.PI / 180) * dt;
    if (lookEntry?.object) lookEntry.object.getWorldPosition(tmpTarget);
    else tmpTarget.copy(tmpPos);

    const r = Math.max(0.2, Number(cfg.radius) || 6);
    const h = Number(cfg.height) || 0;
    tmpCur.set(
      tmpTarget.x + Math.sin(activePlayback.angleRad) * r,
      tmpTarget.y + h,
      tmpTarget.z + Math.cos(activePlayback.angleRad) * r,
    );
    applyPoseFromLookAt(camera, tmpCur, tmpTarget, cfg.fov);
  }
}
