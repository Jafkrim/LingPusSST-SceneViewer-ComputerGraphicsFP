// Cel-shaded Toon rendering style with stepped gradient map and inverted-hull ink outlines.
import * as THREE from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

const OUTLINE_VERT = /* glsl */ `
  uniform float uThickness;
  void main() {
    vec3 displaced = position + normalize(normal) * uThickness;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const OUTLINE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
  }
`;

function makeGradientMap(steps) {
  const count = Math.max(2, Math.round(steps));
  const data  = new Uint8Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const shade = Math.round(((i + 0.5) / count) * 255);
    data[i * 4]     = shade;
    data[i * 4 + 1] = shade;
    data[i * 4 + 2] = shade;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, count, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function activate(ctx, api) {
  const get  = ctx.settings.get;
  const swap = materialSwapCreate();
  let gradientMap = makeGradientMap(get('steps'));

  const outlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uThickness : { value: get('outlineThickness') },
      uColor     : { value: new THREE.Color(get('outlineColor')) },
    },
    vertexShader   : OUTLINE_VERT,
    fragmentShader : OUTLINE_FRAG,
    side           : THREE.BackSide,
  });

  const before = {
    toneMapping : api.renderer.toneMapping,
    exposure    : api.renderer.toneMappingExposure,
    shadows     : api.renderer.shadowMap.enabled,
  };

  const applyRenderer = () => {
    const tm = THREE[`${get('toneMapping')}ToneMapping`] ?? THREE.NeutralToneMapping;
    api.renderer.toneMapping         = tm;
    api.renderer.toneMappingExposure = get('exposure');
    api.renderer.shadowMap.enabled   = Boolean(get('shadows'));
    outlineMat.uniforms.uThickness.value = get('outlineThickness');
    outlineMat.uniforms.uColor.value.set(get('outlineColor'));
  };

  applyRenderer();

  ctx.settings.onChange((val, key) => {
    if (key === 'steps') {
      gradientMap.dispose();
      gradientMap = makeGradientMap(val);
    }
    applyRenderer();
  });

  ctx.scope.add(() => {
    gradientMap.dispose();
    outlineMat.dispose();
    api.renderer.toneMapping         = before.toneMapping;
    api.renderer.toneMappingExposure = before.exposure;
    api.renderer.shadowMap.enabled   = before.shadows;
  });

  const makeToonMat = (src) => {
    const baseColor = src?.color ? src.color.clone() : new THREE.Color(get('defaultColor'));
    return new THREE.MeshToonMaterial({
      color       : baseColor,
      map         : src?.map ?? null,
      transparent : Boolean(src?.transparent),
      opacity     : src?.opacity ?? 1,
      side        : src?.side ?? THREE.FrontSide,
      gradientMap,
    });
  };

  return {
    id: 'toon',
    render() {
      const { renderer, scene, camera } = api;

      // 1. Cel-shaded base pass
      swap.apply(scene, (_obj, original) => (
        Array.isArray(original) ? original.map(makeToonMat) : makeToonMat(original)
      ));
      try {
        renderer.render(scene, camera);
      } finally {
        swap.restore();
      }

      // 2. Inverted-hull ink outline pass (preserves depth & color from base pass)
      if (!get('outlineEnabled') || get('outlineThickness') <= 0) return;
      const prevAutoClear = renderer.autoClear;
      const prevBg        = scene.background;
      renderer.autoClear  = false;
      scene.background    = null;
      swap.apply(scene, (obj) => (obj.isBatchedMesh ? null : outlineMat));
      try {
        renderer.render(scene, camera);
      } finally {
        swap.restore();
        scene.background   = prevBg;
        renderer.autoClear = prevAutoClear;
      }
    },
  };
}
