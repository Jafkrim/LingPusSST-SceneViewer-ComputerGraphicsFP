// Stylized Toon (cel-shading + inverted-hull ink outline) rendering style plugin.
import * as THREE from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

function createGradientTexture(steps, shadowFloor, highlightCap, gradientGamma) {
  const count = Math.max(2, Math.min(16, Math.round(steps)));
  const floor = Math.max(0, Math.min(1, Number(shadowFloor) || 0));
  const cap   = Math.max(floor, Math.min(1, Number(highlightCap) || 1));
  const gamma = Math.max(0.2, Number(gradientGamma) || 1);
  const data  = new Uint8Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const t = Math.pow(i / (count - 1), gamma);
    const v = Math.round((floor + t * (cap - floor)) * 255);
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, count, 1, THREE.RGBAFormat);
  tex.colorSpace      = THREE.NoColorSpace;
  tex.minFilter       = THREE.NearestFilter;
  tex.magFilter       = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate     = true;
  return tex;
}

function createOutlineMaterial(colorHex, thickness) {
  return new THREE.ShaderMaterial({
    side     : THREE.BackSide,
    uniforms : {
      uColor     : { value: new THREE.Color(colorHex) },
      uThickness : { value: thickness },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec3 displaced = position + normal * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

export function activate(ctx, api) {
  const get         = ctx.settings.get;
  const swap        = materialSwapCreate();
  const outlineSwap = materialSwapCreate();

  let gradientMap = createGradientTexture(get('steps'), get('shadowFloor'), get('highlightCap'), get('gradientGamma'));
  let outlineMat  = createOutlineMaterial(get('outlineColor'), get('outlineThickness'));
  const cache     = new Map();

  const clearCache = () => {
    for (const mat of cache.values()) mat.dispose();
    cache.clear();
  };

  const before = {
    toneMapping : api.renderer.toneMapping,
    exposure    : api.renderer.toneMappingExposure,
    shadows     : api.renderer.shadowMap.enabled,
  };

  let activeToneMapping = THREE.ACESFilmicToneMapping;
  let activeExposure    = 1;
  let activeShadows     = true;

  const syncRenderer = () => {
    api.renderer.toneMapping         = activeToneMapping;
    api.renderer.toneMappingExposure = activeExposure;
    api.renderer.shadowMap.enabled   = activeShadows;
  };

  const apply = () => {
    activeToneMapping = THREE[`${get('toneMapping')}ToneMapping`] ?? THREE.ACESFilmicToneMapping;
    activeExposure    = get('exposure');
    activeShadows     = Boolean(get('shadows'));
    syncRenderer();

    gradientMap.dispose();
    gradientMap = createGradientTexture(get('steps'), get('shadowFloor'), get('highlightCap'), get('gradientGamma'));
    clearCache();

    outlineMat.uniforms.uColor.value.set(get('outlineColor'));
    outlineMat.uniforms.uThickness.value = get('outlineThickness');
  };

  apply();
  ctx.settings.onChange(apply);

  const convert = (src) => {
    const scale = Number(get('albedoScale')) || 1;
    let cached  = cache.get(src);
    if (!cached) {
      cached = new THREE.MeshToonMaterial({
        color       : new THREE.Color(get('defaultColor')),
        map         : src?.map ?? null,
        gradientMap,
        transparent : Boolean(src?.transparent),
        opacity     : src?.opacity ?? 1,
        alphaTest   : src?.alphaTest ?? 0,
        side        : src?.side ?? THREE.FrontSide,
      });
      cache.set(src, cached);
    }
    if (src?.color) cached.color.copy(src.color).multiplyScalar(scale);
    else cached.color.set(get('defaultColor')).multiplyScalar(scale);
    cached.map         = src?.map ?? null;
    cached.transparent = Boolean(src?.transparent);
    cached.opacity     = src?.opacity ?? 1;
    cached.alphaTest   = src?.alphaTest ?? 0;
    cached.side        = src?.side ?? THREE.FrontSide;
    return cached;
  };

  ctx.scope.add(() => {
    clearCache();
    gradientMap.dispose();
    outlineMat.dispose();
    api.renderer.toneMapping         = before.toneMapping;
    api.renderer.toneMappingExposure = before.exposure;
    api.renderer.shadowMap.enabled   = before.shadows;
  });

  return {
    id: 'toon',
    render() {
      const { renderer, scene, camera, viewMode } = api;
      syncRenderer();
      if (viewMode && viewMode !== 'lit') {
        renderer.render(scene, camera);
        return;
      }

      const sunScale  = Number(get('sunScale')) || 1;
      const hemiScale = Number(get('hemiScale')) || 1;
      const savedLights = [];
      scene.traverse((obj) => {
        if (obj.isDirectionalLight) {
          savedLights.push([obj, obj.intensity]);
          obj.intensity *= sunScale;
        } else if (obj.isHemisphereLight || obj.isLightProbe) {
          savedLights.push([obj, obj.intensity]);
          obj.intensity *= hemiScale;
        }
      });

      swap.apply(scene, (_obj, mat) => (Array.isArray(mat) ? mat.map(convert) : convert(mat)));
      try {
        renderer.render(scene, camera);
      } finally {
        swap.restore();
        for (const [light, intensity] of savedLights) light.intensity = intensity;
      }

      if (get('outlineEnabled')) {
        const prevAutoClear = renderer.autoClear;
        renderer.autoClear  = false;
        outlineSwap.apply(scene, () => outlineMat);
        try {
          renderer.render(scene, camera);
        } finally {
          outlineSwap.restore();
          renderer.autoClear = prevAutoClear;
        }
      }
    },
  };
}
