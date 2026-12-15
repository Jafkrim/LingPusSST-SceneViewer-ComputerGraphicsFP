// Infinite anti-aliased editor floor grid (with automatic Ortho XY/YZ switching) and world XYZ axis lines.
import { BufferGeometry, Color, DoubleSide, Group, Line, LineCurve3, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { readTokenColorAlpha } from '../../../ui-kit/style/tokenRead.js';

export const appModes = ['editing'];

const WORLD_POS_VERT = /* glsl */ `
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

const FLOOR_GRID_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;
  uniform vec3 uCameraPos;
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uMinorAlpha;
  uniform float uMajorAlpha;
  uniform float uMinorScale;
  uniform float uMajorScale;
  uniform float uFadeStart;
  uniform float uFadeEnd;
  uniform float uPlaneMode;
  uniform float uMinorWeight;
  uniform float uMajorWeight;
  ${GRID_LINE_GLSL}
  void main() {
    vec2 planeCoord = uPlaneMode < 0.5 ? vWorldPos.xz : (uPlaneMode < 1.5 ? vWorldPos.xy : vWorldPos.yz);
    float dist = length(vWorldPos - uCameraPos);
    float distFade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);
    if (distFade <= 0.001) discard;
    float minor = gridLineFactor(planeCoord, uMinorScale);
    float major = gridLineFactor(planeCoord, uMajorScale);
    vec3 col = mix(uMinorColor, uMajorColor, major);
    float alpha = max(minor * uMinorWeight * uMinorAlpha, major * uMajorWeight * uMajorAlpha) * distFade;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const ORTHO_GRID_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uMinorAlpha;
  uniform float uMajorAlpha;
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
    float alpha = max(minor * uMinorWeight * uMinorAlpha, major * uMajorWeight * uMajorAlpha);
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const AXIS_FRAG = /* glsl */ `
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

let tick = null;

export function update() {
  tick?.();
}

export function activate(ctx, { scene, store }) {
  const get = ctx.settings.get;
  const group = new Group();
  group.name = 'ViewportGuides';
  group.visible = Boolean(get('visible'));
  group.userData.isViewportGuide = true;
  group.userData.excludeFromHierarchy = true;

  const readRGBA = (token) => {
    const parsed = readTokenColorAlpha(token, '', 0.8);
    return { color: parsed.hex ? new Color(parsed.hex) : new Color(), alpha: parsed.alpha };
  };

  let minorSpacing = get('minorSpacing');
  let majorEvery   = get('majorEvery');
  let fadeStart    = get('fadeStart');
  let fadeEnd      = get('fadeEnd');

  const initMinor = readRGBA('--lp-viewport-grid-minor');
  const initMajor = readRGBA('--lp-viewport-grid-major');
  const gridUniforms = {
    uCameraPos   : { value: new Vector3() },
    uMinorColor  : { value: initMinor.color },
    uMajorColor  : { value: initMajor.color },
    uMinorAlpha  : { value: initMinor.alpha },
    uMajorAlpha  : { value: initMajor.alpha },
    uMinorScale  : { value: 1 / minorSpacing },
    uMajorScale  : { value: 1 / (minorSpacing * majorEvery) },
    uFadeStart   : { value: fadeStart },
    uFadeEnd     : { value: fadeEnd },
    uPlaneMode   : { value: 0 },
    uMinorWeight : { value: get('minorLineWeight') },
    uMajorWeight : { value: get('majorLineWeight') },
  };

  const floorSize = Math.max(get('floorPlaneMinSize'), fadeEnd * get('floorPlaneFadeMultiplier'));
  const floorMesh = new Mesh(
    new PlaneGeometry(floorSize, floorSize, 1, 1),
    new ShaderMaterial({
      uniforms: gridUniforms, transparent: true, depthWrite: false, depthTest: true, side: DoubleSide,
      vertexShader: WORLD_POS_VERT, fragmentShader: FLOOR_GRID_FRAG,
    })
  );
  floorMesh.rotation.set(-Math.PI * 0.5, 0, 0);
  floorMesh.name = 'InfiniteFloorGrid';
  floorMesh.renderOrder = -1;
  floorMesh.frustumCulled = false;

  const orthoSize = Math.max(get('orthoPlaneMinSize'), fadeEnd * get('orthoPlaneFadeMultiplier'));
  const makeOrthoPlane = (plane, name) => {
    const mesh = new Mesh(
      new PlaneGeometry(orthoSize, orthoSize, 1, 1),
      new ShaderMaterial({
        uniforms: {
          uMinorColor : gridUniforms.uMinorColor,
          uMajorColor : gridUniforms.uMajorColor,
          uMinorAlpha : gridUniforms.uMinorAlpha,
          uMajorAlpha : gridUniforms.uMajorAlpha,
          uMinorScale : gridUniforms.uMinorScale,
          uMajorScale : gridUniforms.uMajorScale,
          uPlaneMode  : { value: plane === 'xy' ? 1 : 2 },
          uMinorWeight: gridUniforms.uMinorWeight,
          uMajorWeight: gridUniforms.uMajorWeight,
        },
        transparent: true, depthWrite: false, depthTest: false, side: DoubleSide,
        vertexShader: WORLD_POS_VERT, fragmentShader: ORTHO_GRID_FRAG,
      })
    );
    if (plane === 'yz') mesh.rotation.set(0, Math.PI * 0.5, 0);
    mesh.name = name;
    mesh.visible = false;
    mesh.renderOrder = -2;
    mesh.frustumCulled = false;
    return mesh;
  };
  const orthoXY = makeOrthoPlane('xy', 'OrthoGridXY');
  const orthoYZ = makeOrthoPlane('yz', 'OrthoGridYZ');

  const ext = get('axisExtent');
  const segs = get('axisSampleSegments');
  const makeAxis = (p0, p1, token, name) => {
    const rgba = readRGBA(token);
    const geo  = new BufferGeometry().setFromPoints(new LineCurve3(p0, p1).getPoints(segs));
    const mat  = new ShaderMaterial({
      uniforms: {
        uColor     : { value: rgba.color },
        uCameraPos : gridUniforms.uCameraPos,
        uOpacity   : { value: rgba.alpha },
        uFadeStart : { value: fadeStart },
        uFadeEnd   : { value: fadeEnd },
      },
      transparent: true, depthWrite: false, vertexShader: WORLD_POS_VERT, fragmentShader: AXIS_FRAG,
    });
    const line = new Line(geo, mat);
    line.name = name;
    line.frustumCulled = false;
    return line;
  };

  const axisX = makeAxis(new Vector3(-ext, 0, 0), new Vector3(ext, 0, 0), '--lp-viewport-axis-x', 'WorldAxisX');
  const axisY = makeAxis(new Vector3(0, -ext, 0), new Vector3(0, ext, 0), '--lp-viewport-axis-y', 'WorldAxisY');
  const axisZ = makeAxis(new Vector3(0, 0, -ext), new Vector3(0, 0, ext), '--lp-viewport-axis-z', 'WorldAxisZ');

  const axesGroup = new Group();
  axesGroup.name = 'InfiniteWorldAxes';
  axesGroup.add(axisX, axisY, axisZ);
  group.add(floorMesh, orthoXY, orthoYZ, axesGroup);
  for (const child of [floorMesh, orthoXY, orthoYZ, axesGroup, axisX, axisY, axisZ]) {
    child.userData.isViewportGuide = true;
    child.userData.excludeFromHierarchy = true;
  }
  scene.add(group);

  const syncTheme = () => {
    const minor = readRGBA('--lp-viewport-grid-minor');
    const major = readRGBA('--lp-viewport-grid-major');
    gridUniforms.uMinorColor.value.copy(minor.color);
    gridUniforms.uMinorAlpha.value = minor.alpha;
    gridUniforms.uMajorColor.value.copy(major.color);
    gridUniforms.uMajorAlpha.value = major.alpha;
    for (const [line, token] of [
      [axisX, '--lp-viewport-axis-x'],
      [axisY, '--lp-viewport-axis-y'],
      [axisZ, '--lp-viewport-axis-z'],
    ]) {
      const c = readRGBA(token);
      line.material.uniforms.uColor.value.copy(c.color);
      line.material.uniforms.uOpacity.value = c.alpha;
    }
  };

  const forward = new Vector3();
  const syncVisibility = (camera = null) => {
    group.visible = Boolean(get('visible'));
    axisX.visible = Boolean(get('axisX'));
    axisY.visible = Boolean(get('axisY'));
    axisZ.visible = Boolean(get('axisZ'));

    const gridOn  = Boolean(get('grid'));
    const isOrtho = Boolean(camera?.isOrthographicCamera);
    let mode = 'floor';
    if (isOrtho && camera) {
      camera.getWorldDirection(forward);
      const tol = get('orthoAxisTolerance');
      if (Math.abs(forward.y) >= tol) mode = 'xz';
      else if (Math.abs(forward.z) >= tol) mode = 'xy';
      else if (Math.abs(forward.x) >= tol) mode = 'yz';
    }
    floorMesh.visible = gridOn && (mode === 'floor' || mode === 'xz');
    orthoXY.visible   = gridOn && mode === 'xy';
    orthoYZ.visible   = gridOn && mode === 'yz';

    const topBottomOrtho = isOrtho && mode === 'xz';
    gridUniforms.uFadeStart.value = topBottomOrtho ? get('orthoInfiniteFadeStart') : fadeStart;
    gridUniforms.uFadeEnd.value   = topBottomOrtho ? get('orthoInfiniteFadeEnd') : fadeEnd;
  };

  syncVisibility(ctx.service.get('camera')?.object ?? null);

  ctx.on('theme:applied', syncTheme);
  ctx.settings.onChange(() => {
    minorSpacing = Math.max(0.05, Number(get('minorSpacing')) || 1);
    majorEvery   = Math.max(2, Number(get('majorEvery')) || 10);
    fadeStart    = Number(get('fadeStart')) || 80;
    fadeEnd      = Number(get('fadeEnd')) || 350;
    gridUniforms.uMinorScale.value = 1 / minorSpacing;
    gridUniforms.uMajorScale.value = 1 / (minorSpacing * majorEvery);
    for (const line of [axisX, axisY, axisZ]) {
      line.material.uniforms.uFadeStart.value = fadeStart;
      line.material.uniforms.uFadeEnd.value   = fadeEnd;
    }
    syncVisibility(ctx.service.get('camera')?.object ?? null);
  });

  store.guides = {
    getVisible      : () => group.visible,
    callsOffset     : () => (group.visible ? get('callsOffset') : 0),
    trianglesOffset : () => (group.visible ? get('trianglesOffset') : 0),
  };

  tick = () => {
    const camera = ctx.service.get('camera')?.object ?? null;
    syncVisibility(camera);
    if (!group.visible || !camera) return;
    const camPos = camera.position;
    gridUniforms.uCameraPos.value.copy(camPos);
    const step = minorSpacing * majorEvery;
    const sx = Math.round(camPos.x / step) * step;
    const sy = Math.round(camPos.y / step) * step;
    const sz = Math.round(camPos.z / step) * step;
    floorMesh.position.set(sx, 0, sz);
    if (orthoXY.visible) orthoXY.position.set(sx, sy, 0);
    if (orthoYZ.visible) orthoYZ.position.set(0, sy, sz);
  };

  ctx.scope.add(() => {
    tick = null;
    store.guides = null;
    scene.remove(group);
    floorMesh.geometry.dispose();
    floorMesh.material.dispose();
    orthoXY.geometry.dispose();
    orthoXY.material.dispose();
    orthoYZ.geometry.dispose();
    orthoYZ.material.dispose();
    for (const line of [axisX, axisY, axisZ]) {
      line.geometry.dispose();
      line.material.dispose();
    }
  });
}
