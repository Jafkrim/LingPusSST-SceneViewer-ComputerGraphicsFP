// Builds 3D Translate/Rotate/Scale gizmo handle meshes and invisible raycast hit proxies styled from --lp-* theme tokens.
import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { readTokenColor } from '../../../ui-kit/style/tokenRead.js';

export function gizmoMeshCreate(overlayScene, cfg) {
  const g      = cfg.geometry;
  const root   = new Group();
  root.name    = cfg.rootName ?? 'TransformGizmoRoot';
  root.visible = false;
  root.renderOrder = cfg.renderOrder ?? 999;
  overlayScene.add(root);

  const modeGroups = {
    translate : new Group(),
    rotate    : new Group(),
    scale     : new Group(),
  };
  root.add(modeGroups.translate, modeGroups.rotate, modeGroups.scale);

  const pickables     = [];
  const handleMeshes  = new Map();
  let hoveredHandle   = null;
  let activeHandle    = null;
  let mode            = 'none';
  const tmpVec        = new Vector3();
  const tmpDir        = new Vector3();

  const colors = {
    x      : new Color(),
    y      : new Color(),
    z      : new Color(),
    center : new Color(),
    hover  : new Color(),
  };

  function readColors() {
    colors.x.set(readTokenColor('--lp-axis-x', 'red'));
    colors.y.set(readTokenColor('--lp-axis-y', 'lime'));
    colors.z.set(readTokenColor('--lp-axis-z', 'blue'));
    colors.center.set(readTokenColor('--lp-color-text', 'white'));
    colors.hover.set(readTokenColor('--lp-status-warning', 'orange'));
  }

  function makeMat(color, opacity = 1) {
    return new MeshBasicMaterial({
      color       : color.clone(),
      transparent : opacity < 1,
      opacity,
      depthTest   : false,
      depthWrite  : false,
      side        : DoubleSide,
      toneMapped  : false,
      fog         : false,
    });
  }

  function registerPart(group, mesh, handleId, baseOpacity = 1, isPlane = false) {
    mesh.renderOrder = cfg.renderOrder ?? 999;
    mesh.userData.gizmoHandle = handleId;
    mesh.userData.isGizmo     = true;
    group.add(mesh);
    pickables.push(mesh);
    if (!handleMeshes.has(handleId)) handleMeshes.set(handleId, []);
    handleMeshes.get(handleId).push({ mesh, baseOpacity, isPlane });
  }

  function baseColorOf(handleId) {
    if (handleId === 'X' || handleId === 'YZ') return colors.x;
    if (handleId === 'Y' || handleId === 'XZ') return colors.y;
    if (handleId === 'Z' || handleId === 'XY') return colors.z;
    return colors.center;
  }

  function refreshAppearance() {
    const hoverOpacity = Number(cfg.hoverOpacity ?? 0.92);
    const active       = activeHandle ?? hoveredHandle;
    for (const [handleId, entries] of handleMeshes.entries()) {
      const hi   = active === handleId;
      const base = hi ? colors.hover : baseColorOf(handleId);
      for (const { mesh, baseOpacity, isPlane } of entries) {
        if (baseOpacity <= cfg.hitProxyCutoff) continue;
        mesh.material.color.copy(base);
        mesh.material.opacity     = hi && isPlane ? hoverOpacity : baseOpacity;
        mesh.material.transparent = mesh.material.opacity < 1;
      }
    }
  }

  function addCenterHitProxy(group) {
    const proxy = new Mesh(new SphereGeometry(g.centerHitRadius, 12, 12), makeMat(colors.center, cfg.hitProxyOpacity));
    registerPart(group, proxy, 'XYZ', cfg.hitProxyOpacity);
  }

  readColors();

  const axes = [
    { id: 'X', dir: new Vector3(1, 0, 0), rot: new Euler(0, 0, -Math.PI / 2), rotateTip: true },
    { id: 'Y', dir: new Vector3(0, 1, 0), rot: new Euler(0, 0, 0), rotateTip: true },
    { id: 'Z', dir: new Vector3(0, 0, 1), rot: new Euler(Math.PI / 2, 0, 0), rotateTip: true },
  ];
  const planes = [
    { id: 'XY', pos: [g.planeOffset, g.planeOffset, 0], rot: [0, 0, 0], colorKey: 'z' },
    { id: 'YZ', pos: [0, g.planeOffset, g.planeOffset], rot: [0, Math.PI / 2, 0], colorKey: 'x' },
    { id: 'XZ', pos: [g.planeOffset, 0, g.planeOffset], rot: [-Math.PI / 2, 0, 0], colorKey: 'y' },
  ];

  const shaftGeo  = new CylinderGeometry(g.shaftRadius, g.shaftRadius, g.shaftLength, g.shaftSegments);
  const coneGeo   = new ConeGeometry(g.coneRadius, g.coneHeight, g.coneSegments);
  const hitCylGeo = new CylinderGeometry(g.hitRadius, g.hitRadius, g.hitLength, g.hitSegments);
  const planeGeo  = new PlaneGeometry(g.planeSize, g.planeSize);

  const buildLinearGroup = (group, tipGeo, tipOffset, rotateTip) => {
    for (const ax of axes) {
      const col   = colors[ax.id.toLowerCase()];
      const shaft = new Mesh(shaftGeo, makeMat(col));
      shaft.rotation.copy(ax.rot);
      shaft.position.copy(ax.dir).multiplyScalar(g.shaftOffset);
      registerPart(group, shaft, ax.id, 1);

      const tip = new Mesh(tipGeo, makeMat(col));
      if (rotateTip) tip.rotation.copy(ax.rot);
      tip.position.copy(ax.dir).multiplyScalar(tipOffset);
      registerPart(group, tip, ax.id, 1);

      const hit = new Mesh(hitCylGeo, makeMat(colors.center, cfg.hitProxyOpacity));
      hit.rotation.copy(ax.rot);
      hit.position.copy(ax.dir).multiplyScalar(g.hitOffset);
      registerPart(group, hit, ax.id, cfg.hitProxyOpacity);
    }
    for (const pl of planes) {
      const plMesh = new Mesh(planeGeo, makeMat(colors[pl.colorKey], cfg.planeOpacity));
      plMesh.position.set(...pl.pos);
      plMesh.rotation.set(...pl.rot);
      registerPart(group, plMesh, pl.id, cfg.planeOpacity, true);
    }
  };

  // 1. Translate
  buildLinearGroup(modeGroups.translate, coneGeo, g.coneOffset, true);
  registerPart(modeGroups.translate, new Mesh(new SphereGeometry(g.centerSphereRadius, g.centerSphereSegments, g.centerSphereSegments), makeMat(colors.center, cfg.centerSphereOpacity)), 'XYZ', cfg.centerSphereOpacity);
  addCenterHitProxy(modeGroups.translate);

  // 2. Rotate
  const torusGeo    = new TorusGeometry(g.torusRadius, g.torusTube, g.torusRadialSegments, g.torusTubularSegments);
  const torusHitGeo = new TorusGeometry(g.torusRadius, g.torusHitTube, g.torusHitRadialSegments, g.torusHitTubularSegments);
  for (const rg of [{ id: 'X', rot: [0, Math.PI / 2, 0] }, { id: 'Y', rot: [Math.PI / 2, 0, 0] }, { id: 'Z', rot: [0, 0, 0] }]) {
    const ring = new Mesh(torusGeo, makeMat(colors[rg.id.toLowerCase()]));
    ring.rotation.set(...rg.rot);
    registerPart(modeGroups.rotate, ring, rg.id, 1);

    const hit = new Mesh(torusHitGeo, makeMat(colors.center, cfg.hitProxyOpacity));
    hit.rotation.set(...rg.rot);
    registerPart(modeGroups.rotate, hit, rg.id, cfg.hitProxyOpacity);
  }
  registerPart(modeGroups.rotate, new Mesh(new SphereGeometry(g.freeBallRadius, g.freeBallSegments, g.freeBallSegments), makeMat(colors.center, cfg.rotateBallOpacity)), 'XYZ', cfg.rotateBallOpacity);
  addCenterHitProxy(modeGroups.rotate);

  // 3. Scale
  const boxTipGeo = new BoxGeometry(g.scaleTipSize, g.scaleTipSize, g.scaleTipSize);
  buildLinearGroup(modeGroups.scale, boxTipGeo, g.scaleTipOffset, false);
  registerPart(modeGroups.scale, new Mesh(new BoxGeometry(g.centerCubeSize, g.centerCubeSize, g.centerCubeSize), makeMat(colors.center, cfg.centerSphereOpacity)), 'XYZ', cfg.centerSphereOpacity);
  addCenterHitProxy(modeGroups.scale);

  refreshAppearance();

  return {
    root,
    syncTheme() {
      readColors();
      refreshAppearance();
    },
    setMode(next) {
      mode = next;
      modeGroups.translate.visible = next === 'translate';
      modeGroups.rotate.visible    = next === 'rotate';
      modeGroups.scale.visible     = next === 'scale';
    },
    setHighlighted(hovered, active = null) {
      if (hoveredHandle === hovered && activeHandle === active) return;
      hoveredHandle = hovered;
      activeHandle  = active;
      refreshAppearance();
    },
    pickables() {
      if (!root.visible || !modeGroups[mode]) return [];
      return pickables.filter((m) => m.parent === modeGroups[mode]);
    },
    updateTransform({ position, quaternion, camera, visible }) {
      if (!visible || mode === 'none' || !position) {
        root.visible = false;
        return;
      }
      root.visible = true;
      root.position.set(position.x, position.y, position.z);
      if (quaternion) root.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
      else root.quaternion.identity();

      let worldHeight = null;
      const ss = cfg.screenSpace ?? {};
      if (camera && ss.enabled !== false) {
        if (camera.isOrthographicCamera) {
          worldHeight = Math.abs(camera.top - camera.bottom) / Math.max(camera.zoom, 1e-6);
        } else if (camera.isPerspectiveCamera) {
          camera.getWorldDirection(tmpDir);
          tmpVec.copy(root.position).sub(camera.position);
          const depth = Math.max(tmpVec.dot(tmpDir), Number(ss.minDepth ?? 0.001));
          worldHeight = 2 * depth * Math.tan((camera.fov * 0.5 * Math.PI) / 180);
        }
      }
      const scale = worldHeight !== null ? worldHeight * Number(ss.heightFraction ?? 0.16) : Number(cfg.size ?? 1.15);
      root.scale.setScalar(scale);
    },
    dispose() {
      root.traverse((node) => {
        if (node.isMesh) {
          node.geometry?.dispose?.();
          node.material?.dispose?.();
        }
      });
      overlayScene.remove(root);
    },
  };
}
