// Screen-space silhouette outline post-process pass for selected editor entities.
import { Color, DoubleSide, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { readTokenColor, readTokenNumber } from '../../../ui-kit/style/tokenRead.js';

export const appModes = ['editing'];
export const index    = 10;

const OUTLINE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const OUTLINE_FRAG = /* glsl */ `
  uniform sampler2D tMask;
  uniform vec2 uTexelSize;
  uniform vec3 uOutlineColor;
  uniform float uThickness;
  uniform float uCenterCutoff;
  uniform float uEdgeMin;
  uniform float uEdgeMax;
  varying vec2 vUv;
  void main() {
    float center = texture2D(tMask, vUv).r;
    if (center > uCenterCutoff) discard;
    vec2 stepUv = uTexelSize * uThickness;
    float maxN = 0.0;
    maxN = max(maxN, texture2D(tMask, vUv + vec2(-stepUv.x, 0.0)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2( stepUv.x, 0.0)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2(0.0, -stepUv.y)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2(0.0,  stepUv.y)).r);
    vec2 diagUv = stepUv * 0.70710678;
    maxN = max(maxN, texture2D(tMask, vUv + vec2(-diagUv.x, -diagUv.y)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2( diagUv.x, -diagUv.y)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2(-diagUv.x,  diagUv.y)).r);
    maxN = max(maxN, texture2D(tMask, vUv + vec2( diagUv.x,  diagUv.y)).r);
    if (maxN <= uEdgeMin) discard;
    gl_FragColor = vec4(uOutlineColor, smoothstep(uEdgeMin, uEdgeMax, maxN));
  }
`;

export function activate(ctx, api) {
  const get = ctx.settings.get;
  const readStyle = () => ({
    color : readTokenColor('--lp-selection-outline'),
    width : readTokenNumber('--lp-selection-outline-width', get('defaultWidth')),
  });

  const style      = readStyle();
  const maskTarget = new WebGLRenderTarget(
    Math.max(1, api.renderer.domElement.width || 1),
    Math.max(1, api.renderer.domElement.height || 1),
    { minFilter: LinearFilter, magFilter: LinearFilter, format: RGBAFormat, depthBuffer: false, stencilBuffer: false }
  );

  const outlineMat = new ShaderMaterial({
    uniforms: {
      tMask         : { value: maskTarget.texture },
      uTexelSize    : { value: new Vector2(1 / Math.max(1, maskTarget.width), 1 / Math.max(1, maskTarget.height)) },
      uOutlineColor : { value: new Color(style.color) },
      uThickness    : { value: style.width > 0 ? style.width : get('defaultWidth') },
      uCenterCutoff : { value: get('centerCutoff') },
      uEdgeMin      : { value: get('edgeMin') },
      uEdgeMax      : { value: get('edgeMax') },
    },
    vertexShader: OUTLINE_VERT, fragmentShader: OUTLINE_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
  });

  const quad         = new Mesh(new PlaneGeometry(2, 2), outlineMat);
  quad.frustumCulled = false;
  const outlineScene = new Scene();
  outlineScene.add(quad);
  const outlineCam   = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const maskScene = new Scene();
  const maskMat   = new MeshBasicMaterial({
    color: get('maskColor'), side: DoubleSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
  });
  const maskPool  = [];
  const clearCol  = new Color(get('clearColor'));
  const prevClear = new Color();

  function acquireProxy(idx, geometry, worldMatrix) {
    let mesh = maskPool[idx];
    if (!mesh) {
      mesh = new Mesh(geometry, maskMat);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled    = false;
      maskPool[idx]         = mesh;
      maskScene.add(mesh);
    } else {
      mesh.geometry = geometry;
      mesh.visible  = true;
    }
    mesh.matrixWorld.copy(worldMatrix);
    mesh.matrix.copy(worldMatrix);
  }

  ctx.on('theme:applied', () => {
    const next = readStyle();
    outlineMat.uniforms.uOutlineColor.value.set(next.color);
    outlineMat.uniforms.uThickness.value = next.width > 0 ? next.width : get('defaultWidth');
  });

  ctx.scope.add(() => {
    maskTarget.dispose();
    quad.geometry.dispose();
    outlineMat.dispose();
    maskMat.dispose();
    maskPool.length = 0;
  });

  return {
    id : 'selectionOutline',
    resize(physW, physH) {
      maskTarget.setSize(Math.max(1, physW), Math.max(1, physH));
      outlineMat.uniforms.uTexelSize.value.set(1 / Math.max(1, physW), 1 / Math.max(1, physH));
    },
    render() {
      const editor = ctx.service.get('editor');
      const world  = ctx.service.get('world');
      const ids    = editor?.selection?.get?.() ?? [];
      if (!ids.length || !world) return;

      const batchPool = world.batchPool?.();
      let used = 0;
      for (const id of ids) {
        const obj = world.entity(id)?.object;
        if (!obj || !obj.parent || !obj.visible) continue;
        obj.updateWorldMatrix(true, true);
        if (obj.userData?.isBatchedProxy && batchPool) {
          const data = batchPool.getProxyRenderParts(id);
          if (!data) continue;
          for (const part of data.parts) { acquireProxy(used, part.geometry, obj.matrixWorld); used += 1; }
        } else {
          obj.traverse((node) => {
            if (!node.isMesh || !node.geometry || !node.visible) return;
            acquireProxy(used, node.geometry, node.matrixWorld);
            used += 1;
          });
        }
      }
      if (used === 0) return;
      for (let i = used; i < maskPool.length; i += 1) maskPool[i].visible = false;

      const { renderer, camera } = api;
      const prevTarget    = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      renderer.getClearColor(prevClear);
      const prevAlpha = renderer.getClearAlpha();

      renderer.setRenderTarget(maskTarget);
      renderer.setClearColor(clearCol, 0);
      renderer.clear(true, false, false);
      renderer.render(maskScene, camera);

      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClear, prevAlpha);
      renderer.autoClear = false;
      renderer.render(outlineScene, outlineCam);
      renderer.autoClear = prevAutoClear;
    },
  };
}
