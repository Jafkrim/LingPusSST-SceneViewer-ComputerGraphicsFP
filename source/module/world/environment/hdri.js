// HDR / EXR environment map loader with PMREM reflection prefiltering.
import { EquirectangularReflectionMapping, PMREMGenerator } from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export function activate(ctx, { scene, store }) {
  const hdrLoader = new HDRLoader();
  const exrLoader = new EXRLoader();
  let envTarget   = null;
  let loadToken   = 0;

  function clear() {
    loadToken += 1;
    const prevPath = store.info.hdri;
    store.info.hdri = null;
    if (envTarget) {
      if (scene.environment === envTarget.texture) scene.environment = null;
      if (scene.background === envTarget.texture) scene.background = null;
      envTarget.dispose();
      envTarget = null;
    }
    if (prevPath) ctx.emit('world:hdriChanged', { logicalPath: null });
  }

  async function load(logicalPath) {
    if (!logicalPath) { clear(); return false; }
    const content = ctx.service.get('content');
    const url     = content?.asset(logicalPath)?.url ?? logicalPath;
    const lower   = String(url).toLowerCase();
    const token   = ++loadToken;

    const tex = lower.endsWith('.exr')
      ? await exrLoader.loadAsync(url)
      : await hdrLoader.loadAsync(url);

    if (token !== loadToken) {
      tex.dispose();
      return false;
    }

    const renderer = ctx.service.get('rendering')?.renderer ?? null;
    clear();
    loadToken = token;

    if (renderer) {
      const pmrem = new PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envTarget = pmrem.fromEquirectangular(tex);
      tex.dispose();
      pmrem.dispose();
      if (ctx.settings.get('applyEnvironment')) scene.environment = envTarget.texture;
      if (ctx.settings.get('applyBackground'))  scene.background  = envTarget.texture;
    } else {
      tex.mapping = EquirectangularReflectionMapping;
      envTarget = tex;
      if (ctx.settings.get('applyEnvironment')) scene.environment = tex;
      if (ctx.settings.get('applyBackground'))  scene.background  = tex;
    }

    store.info.hdri = logicalPath;
    ctx.emit('world:hdriChanged', { logicalPath });
    return true;
  }

  ctx.on('world:loadHdri', ({ logicalPath } = {}) => {
    load(logicalPath).catch((err) => ctx.log.warn(`failed to load HDRI "${logicalPath}": ${err.message}`));
  });
  ctx.on('world:clearHdri', () => clear());

  store.hdri = { load, clear, current: () => store.info.hdri };
  ctx.scope.add(() => {
    store.hdri = null;
    clear();
  });
}
