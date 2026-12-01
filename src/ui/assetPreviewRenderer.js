import * as THREE from 'three';
import previewSettings from '@/config/previewSettings.json';
import { clamp } from '@/utils/math.js';

const CFG = previewSettings.assetPreview;
const ALL_PREVIEW_EXTENSIONS = new Set([
  ...CFG.kinds.model,
  ...CFG.kinds.prefab,
  ...CFG.kinds.texture,
  ...CFG.kinds.webImage,
]);

function getMatchingExt(logicalPath = '') {
  const lower = String(logicalPath).toLowerCase();
  for (const ext of ALL_PREVIEW_EXTENSIONS) {
    if (lower.endsWith(ext)) return ext;
  }
  return null;
}

export class AssetPreviewRenderer {
  constructor({
    assetResolver,
    resolution = CFG.defaultResolutionPx,
    uiScale = 1,
    maxCacheEntries = CFG.cache.defaultMaxEntries,
  } = {}) {
    this.assetResolver = assetResolver;
    this.baseResolution = Math.max(
      CFG.minResolutionPx,
      Number(resolution) || CFG.defaultResolutionPx
    );
    this.uiScale = Math.max(CFG.minUiScale, Number(uiScale) || 1);
    this.maxCacheEntries = Math.max(
      CFG.cache.minEntries,
      Number(maxCacheEntries) || CFG.cache.defaultMaxEntries
    );

    const dims = this._computeTargetDimensions();
    this.width = dims.width;
    this.height = dims.height;

    this._cache = new Map();
    this._inFlight = new Map();
    this._queue = [];
    this._processing = false;

    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._quadScene = null;
    this._quadCamera = null;
    this._quadMesh = null;
    this._2dCanvas = null;
    this._2dCtx = null;
  }

  _computeTargetDimensions() {
    const { minWidthPx, maxWidthPx, minHeightPx, widthStepPx, aspectRatio } = CFG.size;
    const scaled = Math.round(this.baseResolution * this.uiScale);
    const width = clamp(Math.round(scaled / widthStepPx) * widthStepPx, minWidthPx, maxWidthPx);
    return {
      width,
      height: Math.max(minHeightPx, Math.round(width * aspectRatio)),
    };
  }

  setUiScale(scale) {
    const nextScale = Math.max(CFG.minUiScale, Number(scale) || 1);
    const prevWidth = this.width;
    this.uiScale = nextScale;
    const { width, height } = this._computeTargetDimensions();
    if (width === prevWidth) return false;

    this.width = width;
    this.height = height;
    if (this._renderer) {
      this._renderer.setSize(this.width, this.height, false);
    }
    if (this._camera) {
      this._camera.aspect = this.width / this.height;
      this._camera.updateProjectionMatrix();
    }
    if (this._2dCanvas) {
      this._2dCanvas.width = this.width;
      this._2dCanvas.height = this.height;
    }

    // Invalidate lower-resolution thumbnails when target preview size grows significantly
    if (width > prevWidth * CFG.cache.resolutionGrowthInvalidation) {
      this.clearCache();
      return true;
    }
    return false;
  }

  _setCacheEntry(key, value) {
    if (this._cache.size >= this.maxCacheEntries) {
      const oldestKey = this._cache.keys().next().value;
      if (oldestKey !== undefined) this._cache.delete(oldestKey);
    }
    this._cache.set(key, value);
  }

  canPreview(logicalPath) {
    return Boolean(getMatchingExt(logicalPath));
  }

  getCached(logicalPath) {
    return this._cache.get(logicalPath) ?? null;
  }

  clearCache() {
    this._cache.clear();
  }

  /** Drops one cached thumbnail (e.g. after its file was removed) without touching the rest. */
  invalidate(logicalPath) {
    this._cache.delete(logicalPath);
  }

  _ensureRenderer() {
    if (this._renderer) return;

    const rCfg = CFG.renderer;
    this._renderer = new THREE.WebGLRenderer({
      antialias: rCfg.antialias,
      alpha: rCfg.alpha,
      preserveDrawingBuffer: rCfg.preserveDrawingBuffer,
      powerPreference: rCfg.powerPreference,
    });
    this._renderer.setPixelRatio(rCfg.pixelRatio);
    this._renderer.setSize(this.width, this.height, false);
    this._renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = rCfg.toneMappingExposure;

    // 3D stage for GLB / GLTF / Prefabs
    const lightsCfg = CFG.lights;
    this._scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(
      lightsCfg.hemisphere.skyColor,
      lightsCfg.hemisphere.groundColor,
      lightsCfg.hemisphere.intensity
    );
    const key = new THREE.DirectionalLight(lightsCfg.key.color, lightsCfg.key.intensity);
    key.position.set(...lightsCfg.key.position);
    const rim = new THREE.DirectionalLight(lightsCfg.rim.color, lightsCfg.rim.intensity);
    rim.position.set(...lightsCfg.rim.position);
    this._scene.add(hemi, key, rim);

    const camCfg = CFG.camera;
    this._camera = new THREE.PerspectiveCamera(
      camCfg.fovDeg,
      this.width / this.height,
      camCfg.near,
      camCfg.far
    );

    // Fullscreen quad stage for HDR / EXR / TGA
    this._quadScene = new THREE.Scene();
    this._quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ color: CFG.textureQuadTintColor })
    );
    this._quadScene.add(this._quadMesh);
  }

  requestPreview(logicalPath) {
    if (!this.canPreview(logicalPath)) return Promise.resolve(null);
    if (this._cache.has(logicalPath)) {
      return Promise.resolve(this._cache.get(logicalPath));
    }
    if (this._inFlight.has(logicalPath)) {
      return this._inFlight.get(logicalPath);
    }

    const promise = new Promise((resolve) => {
      this._queue.push({ logicalPath, resolve });
      this._drainQueue();
    });

    this._inFlight.set(logicalPath, promise);
    return promise;
  }

  async _drainQueue() {
    if (this._processing) return;
    this._processing = true;

    let batchCount = 0;
    while (this._queue.length > 0) {
      const job = this._queue.shift();
      try {
        const dataUrl = await this._renderPreview(job.logicalPath);
        if (dataUrl) {
          this._setCacheEntry(job.logicalPath, dataUrl);
        }
        job.resolve(dataUrl);
      } catch {
        job.resolve(null);
      } finally {
        this._inFlight.delete(job.logicalPath);
      }
      batchCount += 1;
      if (batchCount >= CFG.queue.framesBatchSize && this._queue.length > 0) {
        batchCount = 0;
        await new Promise((r) => requestAnimationFrame(r));
      }
    }

    this._processing = false;
  }

  async _buildPrefabRoot(prefabData) {
    const root = new THREE.Group();
    const entities = Array.isArray(prefabData?.entities)
      ? prefabData.entities
      : prefabData?.root
        ? [prefabData.root]
        : [];

    for (const ent of entities) {
      const assetPath = ent.assetPath ?? ent.model ?? ent.logicalPath;
      if (!assetPath) continue;
      try {
        const loaded = await this.assetResolver.loadAsset(assetPath);
        const obj = (loaded?.scene ?? loaded)?.clone?.(true);
        if (!obj) continue;
        if (Array.isArray(ent.position)) obj.position.fromArray(ent.position);
        if (Array.isArray(ent.rotation)) obj.rotation.fromArray(ent.rotation);
        if (Array.isArray(ent.scale)) obj.scale.fromArray(ent.scale);
        root.add(obj);
      } catch {}
    }
    return root;
  }

  async _renderPreview(logicalPath) {
    if (!this.assetResolver) return null;
    const ext = getMatchingExt(logicalPath);
    if (!ext) return null;

    if (CFG.kinds.webImage.includes(ext)) {
      return this._renderWebImage(this.assetResolver.resolveUrl(logicalPath));
    }

    this._ensureRenderer();
    const { mimeType, quality } = CFG.output;

    if (CFG.kinds.texture.includes(ext)) {
      const tex = await this.assetResolver.loadAsset(logicalPath);
      if (!tex) return null;
      this._quadMesh.material.map = tex;
      this._quadMesh.material.needsUpdate = true;
      this._renderer.clear();
      this._renderer.render(this._quadScene, this._quadCamera);
      const url = this._renderer.domElement.toDataURL(mimeType, quality);
      this._quadMesh.material.map = null;
      return url;
    }

    let subject = null;
    let prevParent = null;
    if (CFG.kinds.model.includes(ext)) {
      const gltf = await this.assetResolver.loadAsset(logicalPath);
      subject = gltf?.scene ?? null;
      prevParent = subject?.parent ?? null;
    } else if (CFG.kinds.prefab.includes(ext)) {
      const prefabJson = await this.assetResolver.loadAsset(logicalPath);
      subject = await this._buildPrefabRoot(prefabJson);
    }

    if (!subject) return null;

    this._scene.add(subject);
    try {
      subject.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(subject);
      if (box.isEmpty()) return null;

      const camCfg = CFG.camera;
      const center = box.getCenter(new THREE.Vector3());
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const radius = Math.max(camCfg.minSubjectRadius, sphere.radius);
      const fovRad = THREE.MathUtils.degToRad(this._camera.fov);
      const dist = (radius / Math.sin(fovRad * 0.5)) * camCfg.distanceMargin;

      const dir = new THREE.Vector3(...camCfg.viewDirection).normalize();
      this._camera.position.copy(center).addScaledVector(dir, dist);
      this._camera.near = Math.max(camCfg.minNear, dist * camCfg.nearDistanceFactor);
      this._camera.far = Math.max(camCfg.minFar, dist * camCfg.farDistanceFactor);
      this._camera.updateProjectionMatrix();
      this._camera.lookAt(center);

      this._renderer.clear();
      this._renderer.render(this._scene, this._camera);
      return this._renderer.domElement.toDataURL(mimeType, quality);
    } finally {
      this._scene.remove(subject);
      if (prevParent) prevParent.add(subject);
    }
  }

  _ensure2DCanvas() {
    if (!this._2dCanvas) {
      this._2dCanvas = document.createElement('canvas');
      this._2dCtx = this._2dCanvas.getContext('2d');
    }
    if (this._2dCanvas.width !== this.width || this._2dCanvas.height !== this.height) {
      this._2dCanvas.width = this.width;
      this._2dCanvas.height = this.height;
    }
    return this._2dCtx;
  }

  _renderWebImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        const ctx = this._ensure2DCanvas();
        if (!ctx) {
          resolve(url);
          return;
        }
        ctx.clearRect(0, 0, this.width, this.height);
        const scale = Math.min(this.width / img.width, this.height / img.height);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const x = Math.round((this.width - w) * 0.5);
        const y = Math.round((this.height - h) * 0.5);
        ctx.drawImage(img, x, y, w, h);
        resolve(this._2dCanvas.toDataURL(CFG.output.mimeType, CFG.output.quality));
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  dispose() {
    this._queue.length = 0;
    this._inFlight.clear();
    this._cache.clear();
    this._quadMesh?.geometry?.dispose?.();
    this._quadMesh?.material?.dispose?.();
    this._renderer?.dispose?.();
    this._renderer = null;
    this._2dCanvas = null;
    this._2dCtx = null;
  }
}
