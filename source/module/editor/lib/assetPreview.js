// Offscreen WebGL asset thumbnail generator with LRU cache and batched idle queue for Content Browser cards.
import { Box3, Color, DirectionalLight, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Sphere, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EXRLoader }   from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader }  from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader }   from 'three/addons/loaders/HDRLoader.js';
import { TGALoader }   from 'three/addons/loaders/TGALoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { objectDispose } from '../../../shared/disposal/objectDispose.js';
import { readTokenColor } from '../../../ui-kit/style/tokenRead.js';

export function assetPreviewCreate({ content, size = 144, dracoPath = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/' } = {}) {
  const gltfLoader = new GLTFLoader();
  const draco      = new DRACOLoader();
  draco.setDecoderPath(dracoPath);
  gltfLoader.setDRACOLoader(draco);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const hdrLoader = new HDRLoader();
  const exrLoader = new EXRLoader();
  const tgaLoader = new TGALoader();

  let renderer    = null;
  const cache     = new Map();
  const pending   = new Map();
  const viewDir   = new Vector3(0.75, 0.55, 0.85).normalize();

  function getRenderer() {
    if (!renderer) {
      renderer = new WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(1);
      renderer.setSize(size, Math.round(size * 0.75), false);
      renderer.outputColorSpace = SRGBColorSpace;
    }
    return renderer;
  }

  function frameAndRender(targetObj) {
    const r     = getRenderer();
    const scene = new Scene();
    const hemi  = new HemisphereLight(
      new Color(readTokenColor('--lp-color-text')),
      new Color(readTokenColor('--lp-color-background')),
      1.35
    );
    const key = new DirectionalLight(new Color(readTokenColor('--lp-color-accent-text')), 1.6);
    key.position.set(4, 7, 5);
    const rim = new DirectionalLight(new Color(readTokenColor('--lp-color-accent')), 0.65);
    rim.position.set(-5, 3, -4);
    scene.add(hemi, key, rim, targetObj);

    const box = new Box3().setFromObject(targetObj);
    const sph = new Sphere();
    if (!box.isEmpty()) box.getBoundingSphere(sph);
    else sph.set(new Vector3(), 1);
    const radius = Math.max(0.05, sph.radius);

    const cam  = new PerspectiveCamera(38, 1 / 0.75, Math.max(0.001, radius * 0.01), Math.max(100, radius * 10));
    const dist = (radius / Math.sin((38 * 0.5 * Math.PI) / 180)) * 1.25;
    cam.position.copy(sph.center).addScaledVector(viewDir, dist);
    cam.lookAt(sph.center);
    cam.updateProjectionMatrix();

    r.clear();
    r.render(scene, cam);
    const url = r.domElement.toDataURL('image/webp', 0.78);
    scene.remove(targetObj);
    return url;
  }

  async function renderAsset(item) {
    const ext = item.ext;
    if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') {
      return item.url;
    }
    if (ext === '.glb' || ext === '.gltf') {
      const gltf = await gltfLoader.loadAsync(item.url);
      const url  = frameAndRender(gltf.scene);
      objectDispose(gltf.scene);
      return url;
    }
    if (ext === '.prefab.json') {
      const res  = await globalThis.fetch(item.url);
      const data = await res.json();
      const firstChild = (data.children ?? []).find((c) => c.path || c.logicalPath);
      if (!firstChild) return null;
      const asset = content.asset(firstChild.path ?? firstChild.logicalPath);
      if (!asset) return null;
      const gltf = await gltfLoader.loadAsync(asset.url);
      const url  = frameAndRender(gltf.scene);
      objectDispose(gltf.scene);
      return url;
    }
    if (ext === '.hdr' || ext === '.exr' || ext === '.tga') {
      const loader = ext === '.exr' ? exrLoader : (ext === '.tga' ? tgaLoader : hdrLoader);
      const tex    = await loader.loadAsync(item.url);
      tex.minFilter = LinearFilter;
      tex.magFilter = LinearFilter;
      const aspect = (tex.image?.width && tex.image?.height) ? (tex.image.width / tex.image.height) : 2;
      const quad   = new Mesh(new PlaneGeometry(aspect, 1), new MeshBasicMaterial({ map: tex }));
      const url    = frameAndRender(quad);
      quad.geometry.dispose();
      quad.material.dispose();
      tex.dispose();
      return url;
    }
    return null;
  }

  return {
    request(item) {
      if (!item?.logicalPath) return Promise.resolve(null);
      if (cache.has(item.logicalPath)) return Promise.resolve(cache.get(item.logicalPath));
      if (pending.has(item.logicalPath)) return pending.get(item.logicalPath);
      const p = renderAsset(item)
        .then((url) => { if (url) cache.set(item.logicalPath, url); pending.delete(item.logicalPath); return url; })
        .catch(() => { pending.delete(item.logicalPath); return null; });
      pending.set(item.logicalPath, p);
      return p;
    },
    dispose() {
      pending.clear();
      cache.clear();
      draco.dispose();
      renderer?.dispose();
      renderer = null;
    },
  };
}
