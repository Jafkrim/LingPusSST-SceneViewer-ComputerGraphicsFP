// Entity builder for glTF / glb assets ({ type: 'model', path: '<logicalPath>' }).
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';

export function activate(ctx, { store }) {
  const loader = new GLTFLoader();
  const draco  = new DRACOLoader();
  draco.setDecoderPath(ctx.settings.get('dracoDecoderPath'));
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);

  const cache = new Map();
  ctx.scope.add(() => {
    for (const gltf of cache.values()) objectDispose(gltf.scene);
    cache.clear();
    draco.dispose();
  });

  async function loadGltf(url) {
    if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
    return cache.get(url);
  }

  return {
    async build(entity) {
      const asset   = entity.asset ?? {};
      const path    = asset.path ?? asset.logicalPath;
      const content = ctx.service.get('content');
      const url     = (path ? content?.asset(path)?.url : null) ?? asset.url ?? path;
      if (!url) throw new Error(`model entity "${entity.id}" has no resolvable url or path`);

      const gltf  = await loadGltf(url);
      const batch = ctx.settings.get('useBatching') && !asset.noBatch ? store.batchPool : null;
      if (batch) {
        const proxy = batch.spawnBatchedProxy(entity.id, path ?? url, gltf.scene, { name: entity.name });
        if (proxy) return proxy;
      }

      const root = gltf.scene.clone(true);
      root.traverse((obj) => {
        if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
      });
      return root;
    },
  };
}
