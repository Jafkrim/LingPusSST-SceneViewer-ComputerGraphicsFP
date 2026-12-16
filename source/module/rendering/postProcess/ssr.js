// Screen-Space Reflections (SSR) post-process pass with linear view-space G-buffer and environment fallback.
import {
  Color,
  FramebufferTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
} from 'three';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const appModes = ['playing', 'paused', 'editing'];
export const index    = 4;

const GBUFFER_VERT = /* glsl */ `
  varying vec3 vViewNormal;
  varying float vViewDepth;
  void main() {
    vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
    vViewDepth   = -viewPos.z;
    vViewNormal  = normalize(normalMatrix * normal);
    gl_Position  = projectionMatrix * viewPos;
  }
`;

const GBUFFER_FRAG = /* glsl */ `
  uniform float uReflectivity;
  varying vec3 vViewNormal;
  varying float vViewDepth;

  vec2 octEncode(vec3 n) {
    n /= (abs(n.x) + abs(n.y) + abs(n.z) + 1e-6);
    if (n.z < 0.0) {
      vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
      n.xy = (1.0 - abs(n.yx)) * s;
    }
    return n.xy * 0.5 + 0.5;
  }

  void main() {
    vec2 encN = octEncode(normalize(vViewNormal));
    gl_FragColor = vec4(encN, max(0.001, vViewDepth), uReflectivity);
  }
`;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SSR_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tGBuffer;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform float uIntensity;
  uniform float uStepSize;
  uniform float uThickness;
  uniform float uMaxDistance;
  uniform float uEdgeFade;
  uniform float uFresnelPower;
  uniform int uMaxSteps;
  varying vec2 vUv;

  vec3 octDecode(vec2 f) {
    f = f * 2.0 - 1.0;
    vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
    float t = clamp(-n.z, 0.0, 1.0);
    n.x += n.x >= 0.0 ? -t : t;
    n.y += n.y >= 0.0 ? -t : t;
    return normalize(n);
  }

  vec3 reconstructViewPos(vec2 uv, float depth) {
    vec2 ndc = uv * 2.0 - 1.0;
    return vec3(ndc.x * uTanHalfFov * uAspect * depth, ndc.y * uTanHalfFov * depth, -depth);
  }

  vec2 projectToUv(vec3 viewPos) {
    float d = max(0.001, -viewPos.z);
    vec2 ndc = vec2(viewPos.x / (d * uTanHalfFov * uAspect), viewPos.y / (d * uTanHalfFov));
    return ndc * 0.5 + 0.5;
  }

  void main() {
    vec4 sceneCol = texture2D(tScene, vUv);
    vec4 gb = texture2D(tGBuffer, vUv);
    float depth = gb.b;
    float reflMask = gb.a;

    // Early out on sky (depth == 0) or non-reflective surfaces
    if (depth <= 0.0005 || reflMask <= 0.001) {
      gl_FragColor = sceneCol;
      return;
    }

    vec3 viewPos    = reconstructViewPos(vUv, depth);
    vec3 viewNormal = octDecode(gb.rg);
    vec3 viewDir    = normalize(viewPos);
    vec3 reflDir    = normalize(reflect(viewDir, viewNormal));

    // Skip rays pointing sharply back toward camera where self-occlusion occurs
    if (reflDir.z > 0.85) {
      gl_FragColor = sceneCol;
      return;
    }

    float stepLen = uStepSize;
    vec3 rayPos   = viewPos + viewNormal * (0.04 + depth * 0.004);
    bool hit      = false;
    vec2 hitUv    = vUv;
    float traveled = 0.0;

    for (int i = 0; i < 64; i++) {
      if (i >= uMaxSteps) break;
      rayPos   += reflDir * stepLen;
      traveled += stepLen;
      stepLen  *= 1.03;

      if (traveled > uMaxDistance || rayPos.z >= -0.05) break;

      vec2 sampleUv = projectToUv(rayPos);
      if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) break;

      float sampleDepth = texture2D(tGBuffer, sampleUv).b;
      if (sampleDepth <= 0.0005) continue;

      float rayDepth = -rayPos.z;
      float diff = rayDepth - sampleDepth;
      if (diff > 0.0 && diff < uThickness) {
        hit   = true;
        hitUv = sampleUv;
        break;
      }
    }

    if (!hit) {
      gl_FragColor = sceneCol;
      return;
    }

    vec3 reflCol = texture2D(tScene, hitUv).rgb;

    // Smooth screen-edge fade + distance fade for graceful fallback to environment reflections
    vec2 edgeDist = min(hitUv, 1.0 - hitUv);
    float edgeFactor = smoothstep(0.0, max(0.001, uEdgeFade), min(edgeDist.x, edgeDist.y));
    float distFactor = 1.0 - smoothstep(uMaxDistance * 0.65, uMaxDistance, traveled);
    float ndotv = clamp(dot(-viewDir, viewNormal), 0.0, 1.0);
    float fresnel = mix(0.25, 1.0, pow(1.0 - ndotv, uFresnelPower));

    float weight = clamp(uIntensity * reflMask * fresnel * edgeFactor * distFactor, 0.0, 0.85);
    gl_FragColor = vec4(mix(sceneCol.rgb, reflCol, weight), sceneCol.a);
  }
`;

export function activate(ctx, api) {
  const get  = ctx.settings.get;
  const swap = materialSwapCreate();

  let fbWidth  = Math.max(1, api.renderer.domElement.width || 1);
  let fbHeight = Math.max(1, api.renderer.domElement.height || 1);

  const makeFbTex = (w, h) => {
    const tex = new FramebufferTexture(w, h);
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    return tex;
  };

  let fbTex = makeFbTex(fbWidth, fbHeight);

  const gbW = () => Math.max(1, Math.round(fbWidth * get('resolutionScale')));
  const gbH = () => Math.max(1, Math.round(fbHeight * get('resolutionScale')));

  const gbTarget = new WebGLRenderTarget(gbW(), gbH(), {
    type          : HalfFloatType,
    format        : RGBAFormat,
    minFilter     : NearestFilter,
    magFilter     : NearestFilter,
    depthBuffer   : true,
    stencilBuffer : false,
  });

  const gbMatCache = new Map();
  const getGBufferMat = (srcMat) => {
    const cutoff    = Math.max(0.05, Number(get('roughnessCutoff')) || 0.65);
    const roughness = typeof srcMat?.roughness === 'number' ? srcMat.roughness : 0.85;
    const metalness = typeof srcMat?.metalness === 'number' ? srcMat.metalness : 0.0;
    const smooth    = Math.max(0, Math.min(1, 1 - roughness / cutoff));
    const refl      = smooth * (0.35 + 0.65 * Math.max(0, Math.min(1, metalness)));
    const bucket    = Math.round(refl * 20);
    let mat = gbMatCache.get(bucket);
    if (!mat) {
      mat = new ShaderMaterial({
        uniforms: { uReflectivity: { value: bucket / 20 } },
        vertexShader   : GBUFFER_VERT,
        fragmentShader : GBUFFER_FRAG,
      });
      gbMatCache.set(bucket, mat);
    }
    return mat;
  };

  const ssrMat = new ShaderMaterial({
    uniforms: {
      tScene        : { value: fbTex },
      tGBuffer      : { value: gbTarget.texture },
      uTanHalfFov   : { value: Math.tan((60 * Math.PI) / 360) },
      uAspect       : { value: fbWidth / Math.max(1, fbHeight) },
      uIntensity    : { value: get('intensity') },
      uStepSize     : { value: get('stepSize') },
      uThickness    : { value: get('thickness') },
      uMaxDistance  : { value: get('maxDistance') },
      uEdgeFade     : { value: get('edgeFade') },
      uFresnelPower : { value: get('fresnelPower') },
      uMaxSteps     : { value: Math.round(get('maxSteps')) },
    },
    vertexShader   : FULLSCREEN_VERT,
    fragmentShader : SSR_FRAG,
    depthTest      : false,
    depthWrite     : false,
  });

  const quadGeo = new PlaneGeometry(2, 2);
  const quad    = new Mesh(quadGeo, ssrMat);
  quad.frustumCulled = false;
  const passScene = new Scene();
  passScene.add(quad);
  const passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const clearColorTmp = new Color();
  const zeroClear     = new Color(0, 0, 0);

  const syncUniforms = () => {
    ssrMat.uniforms.uIntensity.value    = get('intensity');
    ssrMat.uniforms.uStepSize.value     = get('stepSize');
    ssrMat.uniforms.uThickness.value    = get('thickness');
    ssrMat.uniforms.uMaxDistance.value  = get('maxDistance');
    ssrMat.uniforms.uEdgeFade.value     = get('edgeFade');
    ssrMat.uniforms.uFresnelPower.value = get('fresnelPower');
    ssrMat.uniforms.uMaxSteps.value     = Math.max(4, Math.min(64, Math.round(get('maxSteps'))));
  };

  const ensureSize = (w, h) => {
    const nextW = Math.max(1, Math.round(w));
    const nextH = Math.max(1, Math.round(h));
    if (nextW === fbWidth && nextH === fbHeight) return;
    fbWidth  = nextW;
    fbHeight = nextH;
    fbTex.dispose();
    fbTex = makeFbTex(fbWidth, fbHeight);
    ssrMat.uniforms.tScene.value = fbTex;
    gbTarget.setSize(gbW(), gbH());
  };

  ctx.settings.onChange((_val, key) => {
    syncUniforms();
    if (key === 'resolutionScale') {
      gbTarget.setSize(gbW(), gbH());
    }
  });

  ctx.scope.add(() => {
    fbTex.dispose();
    gbTarget.dispose();
    quadGeo.dispose();
    ssrMat.dispose();
    for (const m of gbMatCache.values()) m.dispose();
    gbMatCache.clear();
  });

  return {
    id : 'ssr',
    resize(physW, physH) {
      ensureSize(physW, physH);
    },
    render() {
      // Zero-cost early-out when disabled, intensity is zero, or non-PBR diagnostic view mode is active.
      if (!get('enabled') || get('intensity') <= 0) return;
      const { renderer, scene, camera, viewMode } = api;
      if (!camera?.isPerspectiveCamera) return;
      if (viewMode && viewMode !== 'lit' && viewMode !== 'reflection') return;

      const curW = Math.max(1, renderer.domElement.width || 1);
      const curH = Math.max(1, renderer.domElement.height || 1);
      ensureSize(curW, curH);

      const prevTarget     = renderer.getRenderTarget();
      const prevAutoClear  = renderer.autoClear;
      const prevClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColorTmp);

      // 1. Snapshot rendered scene color
      renderer.copyFramebufferToTexture(fbTex);

      // 2. Render linear view-space depth + octahedral normal + reflectivity G-buffer
      const hiddenGuides = [];
      scene.traverse((obj) => {
        if (obj.visible && (obj.userData?.isSky || obj.userData?.isViewportGuide || obj.userData?.isGizmo || obj.userData?.isCameraHelper)) {
          hiddenGuides.push(obj);
          obj.visible = false;
        }
      });

      const prevBg = scene.background;
      scene.background = null;
      swap.apply(scene, (_obj, mat) => {
        const src = Array.isArray(mat) ? mat[0] : mat;
        return getGBufferMat(src);
      });

      try {
        renderer.setRenderTarget(gbTarget);
        renderer.setClearColor(zeroClear, 0);
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
      } finally {
        swap.restore();
        scene.background = prevBg;
        for (const obj of hiddenGuides) obj.visible = true;
      }

      // 3. Ray-march SSR & composite over main framebuffer
      ssrMat.uniforms.uTanHalfFov.value = Math.tan((camera.fov * Math.PI) / 360);
      ssrMat.uniforms.uAspect.value     = camera.aspect || (curW / curH);

      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(clearColorTmp, prevClearAlpha);
      renderer.autoClear = false;
      renderer.render(passScene, passCam);
      renderer.autoClear = prevAutoClear;
    },
  };
}
