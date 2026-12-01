import * as THREE from 'three';
import guideSettings from '@/config/guideSettings.json';
import { readThemeColor } from '@/utils/themeColors.js';

const GIZMO_CFG = guideSettings.gizmoGuides;
const GEOM_CFG = GIZMO_CFG.geometry;
const TOKEN_CFG = GIZMO_CFG.tokens;

export class GizmoGuides {
  constructor({ scene, eventBus, config = {} }) {
    if (!scene) throw new Error('GizmoGuides requires a THREE.Scene.');

    this.scene = scene;
    this.eventBus = eventBus ?? null;
    this.config = { ...GIZMO_CFG, ...config };

    this.root = new THREE.Group();
    this.root.name = this.config.rootName;
    this.root.visible = false;
    this.root.renderOrder = this.config.renderOrder;
    this.root.userData.isViewportGuide = true;
    this.root.userData.excludeFromHierarchy = true;
    this.scene.add(this.root);

    this._modeGroups = {
      translate: new THREE.Group(),
      rotate: new THREE.Group(),
      scale: new THREE.Group(),
    };
    this.root.add(
      this._modeGroups.translate,
      this._modeGroups.rotate,
      this._modeGroups.scale
    );

    this._tmpVec = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._pickables = [];
    this._handleMeshes = new Map();
    this._hoveredHandle = null;
    this._activeHandle = null;
    this._mode = 'none';

    this._colors = {
      x: readThemeColor(TOKEN_CFG.x),
      y: readThemeColor(TOKEN_CFG.y),
      z: readThemeColor(TOKEN_CFG.z),
      center: readThemeColor(TOKEN_CFG.center),
      hover: readThemeColor(TOKEN_CFG.hover),
    };

    this._buildAllHandles();
    this.syncThemeColors();

    this._unsubs = [
      this.eventBus?.on?.('theme:applied', () => this.syncThemeColors()),
    ].filter(Boolean);
  }

  _makeMat(color, opacity = 1) {
    return new THREE.MeshBasicMaterial({
      color: color.clone(),
      transparent: opacity < 1,
      opacity,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
  }

  _registerPart(group, mesh, handleId, baseOpacity = 1, isPlane = false) {
    mesh.renderOrder = this.config.renderOrder;
    mesh.userData.gizmoHandle = handleId;
    mesh.userData.isViewportGuide = true;
    mesh.userData.excludeFromHierarchy = true;
    group.add(mesh);
    this._pickables.push(mesh);

    if (!this._handleMeshes.has(handleId)) {
      this._handleMeshes.set(handleId, []);
    }
    this._handleMeshes.get(handleId).push({ mesh, baseOpacity, isPlane });
  }

  _buildAxisHandles(group, axes, shaftGeo, tipGeo, tipOffset, hitCylGeo) {
    for (const ax of axes) {
      const axisColor = this._colors[ax.id.toLowerCase()];

      const shaft = new THREE.Mesh(shaftGeo, this._makeMat(axisColor));
      shaft.rotation.copy(ax.rot);
      shaft.position.copy(ax.dir).multiplyScalar(GEOM_CFG.shaftOffset);
      this._registerPart(group, shaft, ax.id, 1);

      const tip = new THREE.Mesh(tipGeo, this._makeMat(axisColor));
      if (ax.rotateTip) tip.rotation.copy(ax.rot);
      tip.position.copy(ax.dir).multiplyScalar(tipOffset);
      this._registerPart(group, tip, ax.id, 1);

      const hit = new THREE.Mesh(hitCylGeo, this._makeMat(this._colors.center, this.config.hitProxyOpacity));
      hit.rotation.copy(ax.rot);
      hit.position.copy(ax.dir).multiplyScalar(GEOM_CFG.hitOffset);
      this._registerPart(group, hit, ax.id, this.config.hitProxyOpacity);
    }
  }

  _buildDualPlanes(group, planes, planeGeo, planeOpacity) {
    for (const pl of planes) {
      const mesh = new THREE.Mesh(planeGeo, this._makeMat(this._colors[pl.colorKey], planeOpacity));
      mesh.position.set(...pl.pos);
      mesh.rotation.set(...pl.rot);
      this._registerPart(group, mesh, pl.id, planeOpacity, true);
    }
  }

  _buildAllHandles() {
    const planeOpacity = Number(this.config.planeOpacity ?? GIZMO_CFG.planeOpacity);
    const pOff = GEOM_CFG.planeOffset;

    const axes = [
      { id: 'X', dir: new THREE.Vector3(1, 0, 0), rot: new THREE.Euler(0, 0, -Math.PI / 2), rotateTip: true },
      { id: 'Y', dir: new THREE.Vector3(0, 1, 0), rot: new THREE.Euler(0, 0, 0), rotateTip: true },
      { id: 'Z', dir: new THREE.Vector3(0, 0, 1), rot: new THREE.Euler(Math.PI / 2, 0, 0), rotateTip: true },
    ];
    const scaleAxes = axes.map((ax) => ({ ...ax, rotateTip: false }));

    const planes = [
      { id: 'XY', pos: [pOff, pOff, 0], rot: [0, 0, 0], colorKey: 'z' },
      { id: 'YZ', pos: [0, pOff, pOff], rot: [0, Math.PI / 2, 0], colorKey: 'x' },
      { id: 'XZ', pos: [pOff, 0, pOff], rot: [-Math.PI / 2, 0, 0], colorKey: 'y' },
    ];

    const shaftGeo = new THREE.CylinderGeometry(
      GEOM_CFG.shaftRadius,
      GEOM_CFG.shaftRadius,
      GEOM_CFG.shaftLength,
      GEOM_CFG.shaftSegments
    );
    const coneGeo = new THREE.ConeGeometry(
      GEOM_CFG.coneRadius,
      GEOM_CFG.coneHeight,
      GEOM_CFG.coneSegments
    );
    const hitCylGeo = new THREE.CylinderGeometry(
      GEOM_CFG.hitRadius,
      GEOM_CFG.hitRadius,
      GEOM_CFG.hitLength,
      GEOM_CFG.hitSegments
    );
    const planeGeo = new THREE.PlaneGeometry(GEOM_CFG.planeSize, GEOM_CFG.planeSize);

    // 1. Translate
    const tGroup = this._modeGroups.translate;
    this._buildAxisHandles(tGroup, axes, shaftGeo, coneGeo, GEOM_CFG.coneOffset, hitCylGeo);
    this._buildDualPlanes(tGroup, planes, planeGeo, planeOpacity);
    const centerSphere = new THREE.Mesh(
      new THREE.SphereGeometry(
        GEOM_CFG.centerSphereRadius,
        GEOM_CFG.centerSphereSegments,
        GEOM_CFG.centerSphereSegments
      ),
      this._makeMat(this._colors.center, this.config.centerSphereOpacity)
    );
    this._registerPart(tGroup, centerSphere, 'XYZ', this.config.centerSphereOpacity);
    this._registerCenterHitProxy(tGroup);

    // 2. Rotate
    const rGroup = this._modeGroups.rotate;
    const torusGeo = new THREE.TorusGeometry(
      GEOM_CFG.torusRadius,
      GEOM_CFG.torusTube,
      GEOM_CFG.torusRadialSegments,
      GEOM_CFG.torusTubularSegments
    );
    const torusHitGeo = new THREE.TorusGeometry(
      GEOM_CFG.torusRadius,
      GEOM_CFG.torusHitTube,
      GEOM_CFG.torusHitRadialSegments,
      GEOM_CFG.torusHitTubularSegments
    );
    const ringDefs = [
      { id: 'X', rot: [0, Math.PI / 2, 0] },
      { id: 'Y', rot: [Math.PI / 2, 0, 0] },
      { id: 'Z', rot: [0, 0, 0] },
    ];
    for (const rg of ringDefs) {
      const ring = new THREE.Mesh(torusGeo, this._makeMat(this._colors[rg.id.toLowerCase()]));
      ring.rotation.set(...rg.rot);
      this._registerPart(rGroup, ring, rg.id, 1);

      const hit = new THREE.Mesh(
        torusHitGeo,
        this._makeMat(this._colors.center, this.config.hitProxyOpacity)
      );
      hit.rotation.set(...rg.rot);
      this._registerPart(rGroup, hit, rg.id, this.config.hitProxyOpacity);
    }
    const freeBall = new THREE.Mesh(
      new THREE.SphereGeometry(
        GEOM_CFG.freeBallRadius,
        GEOM_CFG.freeBallSegments,
        GEOM_CFG.freeBallSegments
      ),
      this._makeMat(this._colors.center, this.config.rotateBallOpacity)
    );
    this._registerPart(rGroup, freeBall, 'XYZ', this.config.rotateBallOpacity);
    this._registerCenterHitProxy(rGroup);

    // 3. Scale
    const sGroup = this._modeGroups.scale;
    const tipSize = GEOM_CFG.scaleTipSize;
    const boxTipGeo = new THREE.BoxGeometry(tipSize, tipSize, tipSize);
    this._buildAxisHandles(sGroup, scaleAxes, shaftGeo, boxTipGeo, GEOM_CFG.scaleTipOffset, hitCylGeo);
    this._buildDualPlanes(sGroup, planes, planeGeo, planeOpacity);
    const cubeSize = GEOM_CFG.centerCubeSize;
    const centerCube = new THREE.Mesh(
      new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize),
      this._makeMat(this._colors.center, this.config.centerSphereOpacity)
    );
    this._registerPart(sGroup, centerCube, 'XYZ', this.config.centerSphereOpacity);
    this._registerCenterHitProxy(sGroup);
  }

  /** Oversized invisible sphere so the central free-transform handle is easy to hit from any angle. */
  _registerCenterHitProxy(group) {
    const radius = Number(GEOM_CFG.centerHitRadius ?? GEOM_CFG.centerSphereRadius * 2);
    const proxy = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 12, 12),
      this._makeMat(this._colors.center, this.config.hitProxyOpacity)
    );
    this._registerPart(group, proxy, 'XYZ', this.config.hitProxyOpacity);
  }

  syncThemeColors() {
    this._colors.x = readThemeColor(TOKEN_CFG.x);
    this._colors.y = readThemeColor(TOKEN_CFG.y);
    this._colors.z = readThemeColor(TOKEN_CFG.z);
    this._colors.center = readThemeColor(TOKEN_CFG.center);
    this._colors.hover = readThemeColor(TOKEN_CFG.hover);
    this._refreshHandleAppearance();
  }

  _getHandleBaseColor(handleId) {
    if (handleId === 'X' || handleId === 'YZ') return this._colors.x;
    if (handleId === 'Y' || handleId === 'XZ') return this._colors.y;
    if (handleId === 'Z' || handleId === 'XY') return this._colors.z;
    return this._colors.center;
  }

  _refreshHandleAppearance() {
    const hoverOpacity = Number(this.config.hoverOpacity ?? GIZMO_CFG.hoverOpacity);
    const active = this._activeHandle ?? this._hoveredHandle;

    for (const [handleId, entries] of this._handleMeshes.entries()) {
      const isHighlighted = active === handleId;
      const baseColor = isHighlighted ? this._colors.hover : this._getHandleBaseColor(handleId);

      for (const { mesh, baseOpacity, isPlane } of entries) {
        if (baseOpacity <= this.config.hitProxyCutoff) continue;
        mesh.material.color.copy(baseColor);
        mesh.material.opacity = isHighlighted && isPlane ? hoverOpacity : baseOpacity;
        mesh.material.transparent = mesh.material.opacity < 1;
      }
    }
  }

  setMode(mode) {
    this._mode = mode;
    this._modeGroups.translate.visible = mode === 'translate';
    this._modeGroups.rotate.visible = mode === 'rotate';
    this._modeGroups.scale.visible = mode === 'scale';
  }

  setHighlightedHandle(hoveredHandle, activeHandle = null) {
    if (this._hoveredHandle === hoveredHandle && this._activeHandle === activeHandle) return;
    this._hoveredHandle = hoveredHandle;
    this._activeHandle = activeHandle;
    this._refreshHandleAppearance();
  }

  getActivePickables() {
    if (!this.root.visible || !this._modeGroups[this._mode]) return [];
    return this._pickables.filter((m) => m.parent === this._modeGroups[this._mode]);
  }

  /** World-units-per-gizmo-unit so the gizmo keeps a constant on-screen size at any distance. */
  _computeScreenSpaceScale(camera) {
    const cfg = this.config.screenSpace ?? GIZMO_CFG.screenSpace ?? {};
    if (!camera || cfg.enabled === false) return null;

    let worldHeight;
    if (camera.isOrthographicCamera) {
      worldHeight = Math.abs(camera.top - camera.bottom) / Math.max(camera.zoom, 1e-6);
    } else if (camera.isPerspectiveCamera) {
      camera.getWorldDirection(this._tmpDir);
      this._tmpVec.copy(this.root.position).sub(camera.position);
      const depth = Math.max(this._tmpVec.dot(this._tmpDir), Number(cfg.minDepth ?? 0.001));
      worldHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    } else {
      return null;
    }

    const fraction = Number(cfg.heightFraction ?? 0.16);
    return worldHeight * fraction;
  }

  updateTransform(targetObj, camera, space = 'global') {
    if (!targetObj || this._mode === 'none') {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    targetObj.updateWorldMatrix(true, false);
    targetObj.getWorldPosition(this.root.position);

    if (space === 'local') {
      targetObj.getWorldQuaternion(this.root.quaternion);
    } else {
      this.root.quaternion.identity();
    }

    const screenScale = this._computeScreenSpaceScale(camera);
    const baseSize = screenScale ?? Number(this.config.size ?? GIZMO_CFG.size);
    this.root.scale.setScalar(baseSize);
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.root.traverse((node) => {
      if (node.isMesh) {
        node.geometry?.dispose?.();
        node.material?.dispose?.();
      }
    });
    this.scene.remove(this.root);
  }
}
