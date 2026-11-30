import * as THREE from 'three';
import renderSettings from '@/config/renderSettings.json';
import { readThemeColor, readThemeNumber } from '@/utils/themeColors.js';

const OUTLINE_CFG = renderSettings.selectionOutline;

const OUTLINE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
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
    if (center > uCenterCutoff) {
      discard;
    }

    vec2 stepUv = uTexelSize * uThickness;
    float maxNeighbor = 0.0;

    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-stepUv.x, 0.0)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( stepUv.x, 0.0)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(0.0, -stepUv.y)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(0.0,  stepUv.y)).r);

    vec2 diagUv = stepUv * 0.70710678;
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-diagUv.x, -diagUv.y)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( diagUv.x, -diagUv.y)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-diagUv.x,  diagUv.y)).r);
    maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( diagUv.x,  diagUv.y)).r);

    if (maxNeighbor <= uEdgeMin) {
      discard;
    }

    gl_FragColor = vec4(uOutlineColor, smoothstep(uEdgeMin, uEdgeMax, maxNeighbor));
  }
`;

function readOutlineStyle() {
  const color = readThemeColor('--selection-outline');
  const rawWidth = readThemeNumber('--selection-outline-width');
  return {
    color,
    width: rawWidth !== null && rawWidth > 0 ? rawWidth : 2.0,
  };
}

/** Screen-space silhouette outline pass driven by `--selection-outline` theme tokens. */
export class SelectionOutlinePass {
  constructor() {
    const initialOutline = readOutlineStyle();

    this._maskTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this._maskClearColor = new THREE.Color(OUTLINE_CFG.clearColor);
    this._prevClearColor = new THREE.Color();

    this._outlineMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tMask: { value: this._maskTarget.texture },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uOutlineColor: { value: initialOutline.color },
        uThickness: { value: initialOutline.width },
        uCenterCutoff: { value: OUTLINE_CFG.centerCutoff },
        uEdgeMin: { value: OUTLINE_CFG.edgeMin },
        uEdgeMax: { value: OUTLINE_CFG.edgeMax },
      },
      vertexShader: OUTLINE_VERTEX_SHADER,
      fragmentShader: OUTLINE_FRAGMENT_SHADER,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    this._outlineQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._outlineMaterial);
    this._outlineQuad.frustumCulled = false;
    this._outlineScene = new THREE.Scene();
    this._outlineScene.add(this._outlineQuad);
    this._outlineCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  syncTheme() {
    const nextOutline = readOutlineStyle();
    this._outlineMaterial.uniforms.uOutlineColor.value.copy(nextOutline.color);
    this._outlineMaterial.uniforms.uThickness.value = nextOutline.width;
  }

  resize(physW, physH) {
    this._maskTarget.setSize(physW, physH);
    this._outlineMaterial.uniforms.uTexelSize.value.set(1 / physW, 1 / physH);
  }

  render(renderer, camera, selectionTool) {
    if (!selectionTool?.hasSelection) return;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.getClearColor(this._prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    renderer.setRenderTarget(this._maskTarget);
    renderer.setClearColor(this._maskClearColor, 0);
    renderer.clear(true, false, false);

    const rendered = selectionTool.renderSelectionMask(renderer, camera);

    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(this._prevClearColor, prevClearAlpha);

    if (rendered) {
      renderer.autoClear = false;
      renderer.render(this._outlineScene, this._outlineCamera);
    }
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this._maskTarget?.dispose?.();
    this._outlineQuad?.geometry?.dispose?.();
    this._outlineMaterial?.dispose?.();
  }
}
