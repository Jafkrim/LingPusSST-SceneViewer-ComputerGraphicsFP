import * as THREE from 'three';
import defaultUiSettings from '@/config/uiSettings.json';
import guideSettings from '@/config/guideSettings.json';
import { clamp } from '@/utils/math.js';
import { readThemeColor, readThemeNumber, readThemeToken } from '@/utils/themeColors.js';

const GUIDE_CFG = guideSettings.viewportGuides;
const TOKEN_CFG = GUIDE_CFG.tokens;

const WORLD_POS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GRID_LINE_GLSL = /* glsl */ `
  float gridLineFactor(vec2 coord, float scale) {
    vec2 p = coord * scale;
    vec2 fw = max(fwidth(p), vec2(1e-5));
    vec2 grid = abs(fract(p - 0.5) - 0.5) / fw;
    float line = min(grid.x, grid.y);
    return 1.0 - min(line, 1.0);
  }
`;

const FLOOR_GRID_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;

  uniform vec3 uCameraPos;
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uOpacity;
  uniform float uMinorScale;
  uniform float uMajorScale;
  uniform float uFadeStart;
  uniform float uFadeEnd;
  uniform float uPlaneMode;
  uniform float uMinorWeight;
  uniform float uMajorWeight;

  ${GRID_LINE_GLSL}

  void main() {
    vec2 planeCoord = uPlaneMode < 0.5
      ? vWorldPos.xz
      : (uPlaneMode < 1.5 ? vWorldPos.xy : vWorldPos.yz);

    float dist = length(vWorldPos - uCameraPos);
    float distFade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);
    if (distFade <= 0.001) discard;

    float minor = gridLineFactor(planeCoord, uMinorScale);
    float major = gridLineFactor(planeCoord, uMajorScale);

    vec3 col = mix(uMinorColor, uMajorColor, major);
    float alpha = max(minor * uMinorWeight, major * uMajorWeight);

    float finalAlpha = alpha * distFade * uOpacity;
    if (finalAlpha <= 0.002) discard;

    gl_FragColor = vec4(col, finalAlpha);
  }
`;

const ORTHO_GRID_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;

  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uOpacity;
  uniform float uMinorScale;
  uniform float uMajorScale;
  uniform float uPlaneMode;
  uniform float uMinorWeight;
  uniform float uMajorWeight;

  ${GRID_LINE_GLSL}

  void main() {
    vec2 planeCoord = uPlaneMode < 1.5 ? vWorldPos.xy : vWorldPos.yz;
    float minor = gridLineFactor(planeCoord, uMinorScale);
    float major = gridLineFactor(planeCoord, uMajorScale);

    vec3 col = mix(uMinorColor, uMajorColor, major);
    float alpha = max(minor * uMinorWeight, major * uMajorWeight) * uOpacity;
    if (alpha <= 0.002) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const AXIS_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;

  uniform vec3 uColor;
  uniform vec3 uCameraPos;
  uniform float uOpacity;
  uniform float uFadeStart;
  uniform float uFadeEnd;

  void main() {
    float dist = distance(vWorldPos, uCameraPos);
    float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);
    float alpha = fade * uOpacity;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export class ViewportGuides {
  constructor({ scene, camera = null, eventBus, config = {} }) {
    if (!scene || !eventBus) {
      throw new Error('ViewportGuides requires scene and eventBus.');
    }

    this.scene = scene;
    this.camera = camera;
    this.eventBus = eventBus;
    this.visible = config.visible ?? true;

    this._guideFlags = {
      ...defaultUiSettings.viewportGuides,
      ...(config.viewportGuides ?? {}),
    };

    this.group = new THREE.Group();
    this.group.name = GUIDE_CFG.groupName;
    this._applyVisibility();

    this._minorSpacing = config.minorSpacing ?? GUIDE_CFG.minorSpacing;
    this._majorEvery = config.majorEvery ?? GUIDE_CFG.majorEvery;
    this._fadeStart = config.fadeStart ?? GUIDE_CFG.fadeStart;
    this._fadeEnd = config.fadeEnd ?? GUIDE_CFG.fadeEnd;
    this._axisExtent = config.axisExtent ?? GUIDE_CFG.axisExtent;

    const initialMinor = config.minorColor
      ? new THREE.Color(config.minorColor)
      : readThemeColor(TOKEN_CFG.minor);
    const initialMajor = config.majorColor
      ? new THREE.Color(config.majorColor)
      : readThemeColor(TOKEN_CFG.major);
    const initialAxisX = config.axisXColor ?? readThemeToken(TOKEN_CFG.axisX);
    const initialAxisY = config.axisYColor ?? readThemeToken(TOKEN_CFG.axisY);
    const initialAxisZ = config.axisZColor ?? readThemeToken(TOKEN_CFG.axisZ);
    const rawOpacity = config.opacity ?? readThemeNumber(TOKEN_CFG.opacity) ?? GUIDE_CFG.defaultOpacity;
    const initialOpacity = clamp(rawOpacity, 0, 1);

    this._gridUniforms = {
      uCameraPos: { value: new THREE.Vector3() },
      uMinorColor: { value: initialMinor },
      uMajorColor: { value: initialMajor },
      uOpacity: { value: initialOpacity },
      uMinorScale: { value: 1 / this._minorSpacing },
      uMajorScale: { value: 1 / (this._minorSpacing * this._majorEvery) },
      uFadeStart: { value: this._fadeStart },
      uFadeEnd: { value: this._fadeEnd },
      uPlaneMode: { value: 0 },
      uMinorWeight: { value: GUIDE_CFG.minorLineWeight },
      uMajorWeight: { value: GUIDE_CFG.majorLineWeight },
    };

    this.gridMesh = this._createInfiniteGridPlane();
    this.orthoGridXY = this._createOrthoAxisGridPlane('xy', GUIDE_CFG.orthoGridXYName);
    this.orthoGridYZ = this._createOrthoAxisGridPlane('yz', GUIDE_CFG.orthoGridYZName);
    this.axesGroup = this._createInfiniteAxes({
      x: initialAxisX,
      y: initialAxisY,
      z: initialAxisZ,
      opacity: initialOpacity,
    });

    this.group.add(this.gridMesh, this.orthoGridXY, this.orthoGridYZ, this.axesGroup);
    this.scene.add(this.group);

    this._applyGuideFlags();

    this._unsubs = [
      this.eventBus.on('camera:activeCameraChanged', ({ camera: nextCam } = {}) => {
        if (nextCam) this.camera = nextCam;
      }),
      this.eventBus.on('theme:applied', () => this.syncThemeTokens()),
      this.eventBus.on('viewport:guidesChanged', (patch = {}) => {
        this._guideFlags = { ...this._guideFlags, ...patch };
        this._applyGuideFlags();
      }),
      this.eventBus.on('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'uiSettings.json' && data?.viewportGuides) {
          this._guideFlags = { ...this._guideFlags, ...data.viewportGuides };
          this._applyGuideFlags();
        }
      }),
      this.eventBus.on('guides:setVisible', ({ visible } = {}) => {
        if (typeof visible === 'boolean') {
          this.visible = visible;
          this._applyVisibility();
        }
      }),
      this.eventBus.on('settings:guidesChanged', (patch = {}) => this._applyGuideSettings(patch)),
    ];

    this.syncThemeTokens();
  }

  _applyGuideSettings(patch) {
    if (typeof patch.minorSpacing === 'number' && patch.minorSpacing > 0) {
      this._minorSpacing = patch.minorSpacing;
      this._gridUniforms.uMinorScale.value = 1 / this._minorSpacing;
      this._gridUniforms.uMajorScale.value = 1 / (this._minorSpacing * this._majorEvery);
    }
    if (typeof patch.majorEvery === 'number' && patch.majorEvery > 0) {
      this._majorEvery = patch.majorEvery;
      this._gridUniforms.uMajorScale.value = 1 / (this._minorSpacing * this._majorEvery);
    }
    if (typeof patch.fadeStart === 'number') {
      this._fadeStart = patch.fadeStart;
      this._gridUniforms.uFadeStart.value = patch.fadeStart;
      for (const mat of Object.values(this._axisMaterials)) {
        mat.uniforms.uFadeStart.value = patch.fadeStart;
      }
    }
    if (typeof patch.fadeEnd === 'number') {
      this._fadeEnd = patch.fadeEnd;
      this._gridUniforms.uFadeEnd.value = patch.fadeEnd;
      for (const mat of Object.values(this._axisMaterials)) {
        mat.uniforms.uFadeEnd.value = patch.fadeEnd;
      }
    }
  }

  resetToDefault() {
    this._guideFlags = { ...defaultUiSettings.viewportGuides };
    this._applyGuideFlags();
  }

  _applyVisibility() {
    this.group.visible = this.visible;
  }

  _applyGuideFlags() {
    if (this.gridMesh) this.gridMesh.visible = Boolean(this._guideFlags.grid);
    if (this.axisXLine) this.axisXLine.visible = Boolean(this._guideFlags.axisX);
    if (this.axisYLine) this.axisYLine.visible = Boolean(this._guideFlags.axisY);
    if (this.axisZLine) this.axisZLine.visible = Boolean(this._guideFlags.axisZ);
    this._syncGridOrientation(this.camera);
  }

  _createInfiniteGridPlane() {
    const planeSize = Math.max(
      GUIDE_CFG.floorPlaneMinSize,
      this._fadeEnd * GUIDE_CFG.floorPlaneFadeMultiplier
    );
    const geometry = new THREE.PlaneGeometry(planeSize, planeSize, 1, 1);

    const material = new THREE.ShaderMaterial({
      uniforms: this._gridUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      vertexShader: WORLD_POS_VERTEX_SHADER,
      fragmentShader: FLOOR_GRID_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.set(-Math.PI * 0.5, 0, 0);
    mesh.name = GUIDE_CFG.floorGridName;
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    return mesh;
  }

  _createOrthoAxisGridPlane(plane, name) {
    const planeSize = Math.max(
      GUIDE_CFG.orthoPlaneMinSize,
      this._fadeEnd * GUIDE_CFG.orthoPlaneFadeMultiplier
    );
    const geometry = new THREE.PlaneGeometry(planeSize, planeSize, 1, 1);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uMinorColor: this._gridUniforms.uMinorColor,
        uMajorColor: this._gridUniforms.uMajorColor,
        uOpacity: this._gridUniforms.uOpacity,
        uMinorScale: this._gridUniforms.uMinorScale,
        uMajorScale: this._gridUniforms.uMajorScale,
        uPlaneMode: { value: plane === 'xy' ? 1 : 2 },
        uMinorWeight: this._gridUniforms.uMinorWeight,
        uMajorWeight: this._gridUniforms.uMajorWeight,
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      vertexShader: WORLD_POS_VERTEX_SHADER,
      fragmentShader: ORTHO_GRID_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geometry, material);
    if (plane === 'yz') {
      mesh.rotation.set(0, Math.PI * 0.5, 0);
    }
    mesh.name = name;
    mesh.visible = false;
    mesh.renderOrder = -2;
    mesh.frustumCulled = false;
    return mesh;
  }

  _createAxisLine(points, colorValue, opacity, name) {
    const curve = new THREE.LineCurve3(points[0], points[1]);
    const sampled = curve.getPoints(GUIDE_CFG.axisSampleSegments);
    const geo = new THREE.BufferGeometry().setFromPoints(sampled);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorValue) },
        uCameraPos: this._gridUniforms.uCameraPos,
        uOpacity: { value: opacity },
        uFadeStart: { value: this._fadeStart },
        uFadeEnd: { value: this._fadeEnd },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: WORLD_POS_VERTEX_SHADER,
      fragmentShader: AXIS_FRAGMENT_SHADER,
    });

    const line = new THREE.Line(geo, mat);
    line.name = name;
    line.frustumCulled = false;
    return { line, geo, mat };
  }

  _createInfiniteAxes({ x, y, z, opacity }) {
    const group = new THREE.Group();
    group.name = GUIDE_CFG.axesGroupName;
    const ext = this._axisExtent;

    const xAxis = this._createAxisLine(
      [new THREE.Vector3(-ext, 0, 0), new THREE.Vector3(ext, 0, 0)],
      x,
      opacity,
      GUIDE_CFG.axisXName
    );
    const yAxis = this._createAxisLine(
      [new THREE.Vector3(0, -ext, 0), new THREE.Vector3(0, ext, 0)],
      y,
      opacity,
      GUIDE_CFG.axisYName
    );
    const zAxis = this._createAxisLine(
      [new THREE.Vector3(0, 0, -ext), new THREE.Vector3(0, 0, ext)],
      z,
      opacity,
      GUIDE_CFG.axisZName
    );

    this.axisXLine = xAxis.line;
    this.axisYLine = yAxis.line;
    this.axisZLine = zAxis.line;

    this._axisMaterials = { x: xAxis.mat, y: yAxis.mat, z: zAxis.mat };
    this._axisGeometries = [xAxis.geo, yAxis.geo, zAxis.geo];

    group.add(xAxis.line, yAxis.line, zAxis.line);
    return group;
  }

  syncThemeTokens() {
    const minor = readThemeToken(TOKEN_CFG.minor);
    const major = readThemeToken(TOKEN_CFG.major);
    const opacity = readThemeNumber(TOKEN_CFG.opacity);
    const axX = readThemeToken(TOKEN_CFG.axisX);
    const axY = readThemeToken(TOKEN_CFG.axisY);
    const axZ = readThemeToken(TOKEN_CFG.axisZ);

    if (minor) this._gridUniforms.uMinorColor.value.setStyle(minor);
    if (major) this._gridUniforms.uMajorColor.value.setStyle(major);
    if (opacity !== null) {
      const clamped = clamp(opacity, 0, 1);
      this._gridUniforms.uOpacity.value = clamped;
      for (const mat of Object.values(this._axisMaterials)) {
        mat.uniforms.uOpacity.value = clamped;
      }
    }
    if (axX) this._axisMaterials.x.uniforms.uColor.value.setStyle(axX);
    if (axY) this._axisMaterials.y.uniforms.uColor.value.setStyle(axY);
    if (axZ) this._axisMaterials.z.uniforms.uColor.value.setStyle(axZ);
  }

  _syncGridOrientation(camera) {
    if (!camera || !this.gridMesh) return;

    const gridEnabled = Boolean(this._guideFlags.grid);
    const isOrtho = Boolean(camera.isOrthographicCamera);
    const tol = Number(this._guideFlags.orthoAxisTolerance ?? defaultUiSettings.viewportGuides.orthoAxisTolerance);
    const forward = this._tmpForward ?? (this._tmpForward = new THREE.Vector3());
    camera.getWorldDirection(forward);

    const ax = Math.abs(forward.x);
    const ay = Math.abs(forward.y);
    const az = Math.abs(forward.z);

    let mode = 'floor';
    if (isOrtho) {
      if (ay >= tol) mode = 'xz';
      else if (az >= tol) mode = 'xy';
      else if (ax >= tol) mode = 'yz';
    }

    this._activeGridPlane = mode;
    this.gridMesh.visible = gridEnabled && (mode === 'floor' || mode === 'xz');
    if (this.orthoGridXY) this.orthoGridXY.visible = gridEnabled && mode === 'xy';
    if (this.orthoGridYZ) this.orthoGridYZ.visible = gridEnabled && mode === 'yz';

    const isTopBottomOrtho = isOrtho && mode === 'xz';
    this._gridUniforms.uFadeStart.value = isTopBottomOrtho
      ? GUIDE_CFG.orthoInfiniteFadeStart
      : this._fadeStart;
    this._gridUniforms.uFadeEnd.value = isTopBottomOrtho
      ? GUIDE_CFG.orthoInfiniteFadeEnd
      : this._fadeEnd;
  }

  update(_dt, ctx) {
    if (!this.group.visible) return;
    const cam = ctx?.camera ?? this.camera;
    const camPos = ctx?.cameraPosition ?? cam?.position;

    this._syncGridOrientation(cam);

    if (camPos) {
      this._gridUniforms.uCameraPos.value.copy(camPos);
      const step = this._minorSpacing * this._majorEvery;
      const snappedX = Math.round(camPos.x / step) * step;
      const snappedY = Math.round(camPos.y / step) * step;
      const snappedZ = Math.round(camPos.z / step) * step;

      this.gridMesh.position.set(snappedX, 0, snappedZ);
      if (this.orthoGridXY?.visible) {
        this.orthoGridXY.position.set(snappedX, snappedY, 0);
      }
      if (this.orthoGridYZ?.visible) {
        this.orthoGridYZ.position.set(0, snappedY, snappedZ);
      }
    }
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.scene.remove(this.group);
    this.gridMesh.geometry?.dispose?.();
    this.gridMesh.material?.dispose?.();
    this.orthoGridXY?.geometry?.dispose?.();
    this.orthoGridXY?.material?.dispose?.();
    this.orthoGridYZ?.geometry?.dispose?.();
    this.orthoGridYZ?.material?.dispose?.();
    for (const geo of this._axisGeometries) geo?.dispose?.();
    for (const mat of Object.values(this._axisMaterials)) mat?.dispose?.();
  }
}
