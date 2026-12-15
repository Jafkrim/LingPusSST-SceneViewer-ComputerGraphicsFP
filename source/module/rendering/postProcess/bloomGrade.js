// Screen-space Bloom + Color Grading + Vignette post-process pass (Reversed-Z safe via FramebufferTexture).
import { FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';

export const appModes = ['playing', 'paused', 'editing'];
export const index    = 5;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    vec3 lin = pow(max(col, 0.0), vec3(2.2));
    float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    float soft = smoothstep(uThreshold, uThreshold + 0.25, lum);
    gl_FragColor = vec4(col * soft, 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  uniform vec2 uTexelSize;
  uniform float uRadius;
  varying vec2 vUv;
  void main() {
    vec2 stepUv = uDirection * uTexelSize * uRadius;
    vec3 sum = texture2D(tInput, vUv).rgb * 0.22702703;
    sum += texture2D(tInput, vUv + stepUv * 1.0).rgb * 0.19459459;
    sum += texture2D(tInput, vUv - stepUv * 1.0).rgb * 0.19459459;
    sum += texture2D(tInput, vUv + stepUv * 2.0).rgb * 0.12162162;
    sum += texture2D(tInput, vUv - stepUv * 2.0).rgb * 0.12162162;
    sum += texture2D(tInput, vUv + stepUv * 3.0).rgb * 0.05405405;
    sum += texture2D(tInput, vUv - stepUv * 3.0).rgb * 0.05405405;
    sum += texture2D(tInput, vUv + stepUv * 4.0).rgb * 0.01621622;
    sum += texture2D(tInput, vUv - stepUv * 4.0).rgb * 0.01621622;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uBloomEnabled;
  uniform float uBloomStrength;
  uniform float uVignetteEnabled;
  uniform float uVignetteStrength;
  uniform float uVignetteSoftness;
  uniform float uSaturation;
  uniform float uContrast;
  varying vec2 vUv;
  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    if (uBloomEnabled > 0.5) {
      col += texture2D(tBloom, vUv).rgb * uBloomStrength;
    }
    // Saturation & contrast grading
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, uSaturation);
    col = (col - 0.5) * uContrast + 0.5;
    // Radial vignette
    if (uVignetteEnabled > 0.5) {
      vec2 centered = vUv - 0.5;
      float dist = length(centered) * 1.41421356;
      float vig = smoothstep(1.0 - uVignetteSoftness, 1.0, dist);
      col *= 1.0 - vig * uVignetteStrength;
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export function activate(ctx, api) {
  const get = ctx.settings.get;
  let fbWidth  = Math.max(1, api.renderer.domElement.width || 1);
  let fbHeight = Math.max(1, api.renderer.domElement.height || 1);

  const makeFbTex = (w, h) => {
    const tex = new FramebufferTexture(w, h);
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    return tex;
  };

  let fbTex = makeFbTex(fbWidth, fbHeight);

  const blurW = () => Math.max(1, Math.round(fbWidth * get('blurScale')));
  const blurH = () => Math.max(1, Math.round(fbHeight * get('blurScale')));
  const rtOpts = { minFilter: LinearFilter, magFilter: LinearFilter, format: RGBAFormat, depthBuffer: false, stencilBuffer: false };
  const rtA = new WebGLRenderTarget(blurW(), blurH(), rtOpts);
  const rtB = new WebGLRenderTarget(blurW(), blurH(), rtOpts);

  const brightMat = new ShaderMaterial({
    uniforms: {
      tScene     : { value: fbTex },
      uThreshold : { value: get('bloomThreshold') },
    },
    vertexShader: FULLSCREEN_VERT, fragmentShader: BRIGHT_FRAG,
    depthTest: false, depthWrite: false,
  });

  const blurMat = new ShaderMaterial({
    uniforms: {
      tInput     : { value: rtA.texture },
      uDirection : { value: new Vector2(1, 0) },
      uTexelSize : { value: new Vector2(1 / blurW(), 1 / blurH()) },
      uRadius    : { value: get('bloomRadius') },
    },
    vertexShader: FULLSCREEN_VERT, fragmentShader: BLUR_FRAG,
    depthTest: false, depthWrite: false,
  });

  const compMat = new ShaderMaterial({
    uniforms: {
      tScene            : { value: fbTex },
      tBloom            : { value: rtA.texture },
      uBloomEnabled     : { value: get('bloomEnabled') ? 1 : 0 },
      uBloomStrength    : { value: get('bloomStrength') },
      uVignetteEnabled  : { value: get('vignetteEnabled') ? 1 : 0 },
      uVignetteStrength : { value: get('vignetteStrength') },
      uVignetteSoftness : { value: get('vignetteSoftness') },
      uSaturation       : { value: get('saturation') },
      uContrast         : { value: get('contrast') },
    },
    vertexShader: FULLSCREEN_VERT, fragmentShader: COMPOSITE_FRAG,
    depthTest: false, depthWrite: false,
  });

  const quadGeo = new PlaneGeometry(2, 2);
  const quad    = new Mesh(quadGeo, compMat);
  quad.frustumCulled = false;
  const passScene = new Scene();
  passScene.add(quad);
  const passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const syncUniforms = () => {
    brightMat.uniforms.uThreshold.value     = get('bloomThreshold');
    blurMat.uniforms.uRadius.value          = get('bloomRadius');
    compMat.uniforms.uBloomEnabled.value    = get('bloomEnabled') ? 1 : 0;
    compMat.uniforms.uBloomStrength.value   = get('bloomStrength');
    compMat.uniforms.uVignetteEnabled.value = get('vignetteEnabled') ? 1 : 0;
    compMat.uniforms.uVignetteStrength.value = get('vignetteStrength');
    compMat.uniforms.uVignetteSoftness.value = get('vignetteSoftness');
    compMat.uniforms.uSaturation.value      = get('saturation');
    compMat.uniforms.uContrast.value        = get('contrast');
  };

  const ensureSize = (w, h) => {
    const nextW = Math.max(1, Math.round(w));
    const nextH = Math.max(1, Math.round(h));
    if (nextW === fbWidth && nextH === fbHeight) return;
    fbWidth  = nextW;
    fbHeight = nextH;
    fbTex.dispose();
    fbTex = makeFbTex(fbWidth, fbHeight);
    brightMat.uniforms.tScene.value = fbTex;
    compMat.uniforms.tScene.value   = fbTex;
    const bw = blurW();
    const bh = blurH();
    rtA.setSize(bw, bh);
    rtB.setSize(bw, bh);
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
  };

  ctx.settings.onChange(() => {
    syncUniforms();
    const bw = blurW();
    const bh = blurH();
    if (rtA.width !== bw || rtA.height !== bh) {
      rtA.setSize(bw, bh);
      rtB.setSize(bw, bh);
      blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    }
  });

  ctx.scope.add(() => {
    fbTex.dispose();
    rtA.dispose();
    rtB.dispose();
    quadGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compMat.dispose();
  });

  return {
    id : 'bloomGrade',
    resize(physW, physH) {
      ensureSize(physW, physH);
    },
    render() {
      const bloomOn    = Boolean(get('bloomEnabled')) && get('bloomStrength') > 0;
      const vignetteOn = Boolean(get('vignetteEnabled')) && get('vignetteStrength') > 0;
      const gradeOn    = Math.abs(get('saturation') - 1) > 1e-4 || Math.abs(get('contrast') - 1) > 1e-4;
      if (!bloomOn && !vignetteOn && !gradeOn) return;

      const renderer = api.renderer;
      const curW = Math.max(1, renderer.domElement.width || 1);
      const curH = Math.max(1, renderer.domElement.height || 1);
      ensureSize(curW, curH);

      const prevTarget    = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear  = false;

      renderer.copyFramebufferToTexture(fbTex);

      if (bloomOn) {
        // 1. Bright-pass extract into rtA
        quad.material = brightMat;
        renderer.setRenderTarget(rtA);
        renderer.render(passScene, passCam);

        // 2. Horizontal blur rtA -> rtB
        quad.material = blurMat;
        blurMat.uniforms.tInput.value = rtA.texture;
        blurMat.uniforms.uDirection.value.set(1, 0);
        renderer.setRenderTarget(rtB);
        renderer.render(passScene, passCam);

        // 3. Vertical blur rtB -> rtA
        blurMat.uniforms.tInput.value = rtB.texture;
        blurMat.uniforms.uDirection.value.set(0, 1);
        renderer.setRenderTarget(rtA);
        renderer.render(passScene, passCam);
      }

      // 4. Composite back to main framebuffer
      quad.material = compMat;
      renderer.setRenderTarget(prevTarget);
      renderer.render(passScene, passCam);

      renderer.autoClear = prevAutoClear;
    },
  };
}
