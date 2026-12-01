import * as THREE from 'three';
import worldSettings from '@/config/worldSettings.json';
import presetSettings from '@/config/presetSettings.json';
import { createPresetLight, syncLightTransform } from './presetLight.js';
import { createPresetShape } from './presetShape.js';

const LIGHT_NUMERIC_PROPS = ['distance', 'decay', 'angle', 'penumbra', 'width', 'height'];

function serializeTransform(object3D) {
  return {
    position: object3D.position.toArray(),
    rotation: [object3D.rotation.x, object3D.rotation.y, object3D.rotation.z],
    scale: object3D.scale.toArray(),
  };
}

function applyTransform(object3D, transform = {}) {
  if (Array.isArray(transform.position) && transform.position.length === 3) {
    object3D.position.fromArray(transform.position);
  }
  if (Array.isArray(transform.rotation) && transform.rotation.length === 3) {
    object3D.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2]);
  }
  if (Array.isArray(transform.scale) && transform.scale.length === 3) {
    object3D.scale.fromArray(transform.scale);
  }
}

function enableShadowsRecursive(root) {
  root?.traverse?.((obj) => {
    if (obj.isMesh || obj.isBatchedMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function serializeLightProps(light) {
  if (!light?.isLight) return undefined;
  const props = {
    color: light.color ? `#${light.color.getHexString()}` : undefined,
    intensity: typeof light.intensity === 'number' ? light.intensity : undefined,
    castShadow: typeof light.castShadow === 'boolean' ? light.castShadow : undefined,
  };
  for (const key of LIGHT_NUMERIC_PROPS) {
    if (typeof light[key] === 'number') {
      props[key] = light[key];
    }
  }
  return props;
}

export class SceneSerializer {
  constructor({
    sceneManager,
    assetResolver,
    eventBus,
    resourceTracker = null,
    batchPool = null,
    config = {},
  }) {
    if (!sceneManager || !assetResolver) {
      throw new Error('SceneSerializer requires sceneManager and assetResolver.');
    }

    this.sceneManager = sceneManager;
    this.assetResolver = assetResolver;
    this.eventBus = eventBus ?? null;
    this.resourceTracker = resourceTracker;
    this.batchPool = batchPool;
    this.saveConfig = {
      defaultDirectory: '',
      defaultName: 'untitled',
      extension: '.scene.json',
      allowedModes: ['surveyor'],
      ...(config ?? {}),
    };

    this._currentEnvironment = null;
    this._activeSceneLogicalPath = null;
    this._sceneOpToken = 0;

    this._unsubs = [
      this.eventBus?.on?.('environment:changed', ({ logicalPath } = {}) => {
        this._currentEnvironment = logicalPath ?? null;
      }),
    ].filter(Boolean);
  }

  configure(saveConfig = {}) {
    this.saveConfig = { ...this.saveConfig, ...saveConfig };
  }

  _ensureSceneExtension(fileNameOrPath) {
    const ext = String(this.saveConfig.extension ?? '.scene.json');
    const raw = String(fileNameOrPath ?? '').trim();
    if (!raw) return `${this.saveConfig.defaultName}${ext}`;
    if (raw.toLowerCase().endsWith(ext.toLowerCase())) return raw;
    if (raw.toLowerCase().endsWith('.json')) {
      return `${raw.slice(0, -'.json'.length)}${ext}`;
    }
    return `${raw}${ext}`;
  }

  getDefaultSaveLogicalPath() {
    if (this._activeSceneLogicalPath) {
      return this._activeSceneLogicalPath;
    }
    const dir = String(this.saveConfig.defaultDirectory ?? '')
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '');
    const baseName = String(this.saveConfig.defaultName ?? 'untitled').trim() || 'untitled';
    const fileName = this._ensureSceneExtension(baseName);
    return dir ? `${dir}/${fileName}` : fileName;
  }

  serializeScene({ name } = {}) {
    const fallbackName = String(this.saveConfig.defaultName ?? 'untitled');
    const entities = [];

    // Save in hierarchy order (container child order) so user drag-reordering survives save/load.
    const parentRank = new Map();
    const childIndex = new Map();
    const rankOf = (obj) => {
      const parent = obj.parent;
      if (!parentRank.has(parent)) {
        parentRank.set(parent, parentRank.size);
        const map = new Map();
        (parent?.children ?? []).forEach((c, i) => map.set(c, i));
        childIndex.set(parent, map);
      }
      return [parentRank.get(parent), childIndex.get(parent).get(obj) ?? 0];
    };
    const ordered = [...this.sceneManager.entities.entries()]
      .map((pair) => ({ pair, rank: rankOf(pair[1].object) }))
      .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1])
      .map((x) => x.pair);

    for (const [id, entry] of ordered) {
      const { object, metadata } = entry;
      const lightProps = serializeLightProps(object);

      entities.push({
        id,
        name: object.name || metadata?.name || id,
        logicalPath: metadata?.logicalPath ?? null,
        category: metadata?.category ?? 'models',
        transform: serializeTransform(object),
        ...(lightProps ? { light: lightProps } : {}),
        metadata: { ...metadata },
      });
    }

    return {
      version: worldSettings.schemaVersion,
      name: name ?? fallbackName,
      environment: this._currentEnvironment,
      entities,
    };
  }

  async saveScene({ logicalPath, name } = {}) {
    const targetPath = this._ensureSceneExtension(
      logicalPath ?? this.getDefaultSaveLogicalPath()
    );
    const ext = String(this.saveConfig.extension ?? '.scene.json');
    const cleanFile = targetPath.split('/').pop() ?? '';
    const sceneName =
      name ??
      (cleanFile.toLowerCase().endsWith(ext.toLowerCase())
        ? cleanFile.slice(0, -ext.length)
        : cleanFile || this.saveConfig.defaultName);

    const payload = this.serializeScene({ name: sceneName });
    const savedLogicalPath = await this.assetResolver.saveSceneToPublic(targetPath, payload);
    this._activeSceneLogicalPath = savedLogicalPath;

    const savedFileName = savedLogicalPath.split('/').pop() ?? `${sceneName}${ext}`;
    const resolvedName = savedFileName.toLowerCase().endsWith(ext.toLowerCase())
      ? savedFileName.slice(0, -ext.length)
      : sceneName;

    this.eventBus?.emit?.('scene:saved', {
      logicalPath: savedLogicalPath,
      fileName: savedFileName,
      name: resolvedName,
      count: payload.entities.length,
    });

    return savedLogicalPath;
  }

  newScene() {
    this._sceneOpToken += 1;

    for (const id of this.sceneManager.entities.keys()) {
      this.resourceTracker?.releaseBucket?.(`entity:${id}`);
    }
    this.sceneManager.clearEntities();
    this._activeSceneLogicalPath = null;
    this._currentEnvironment = null;

    const defaultName = String(this.saveConfig.defaultName ?? 'untitled').trim() || 'untitled';
    this.sceneManager.setSceneNameFromFile?.(defaultName);

    this.eventBus?.emit?.('scene:new', { name: defaultName });
    return defaultName;
  }

  async loadSceneFromDisk({ beforeLoad = null } = {}) {
    if (!('showOpenFilePicker' in window)) {
      throw new Error('File System Access API is not supported in this browser.');
    }

    const ext = String(this.saveConfig.extension ?? '.scene.json').toLowerCase();
    const [fileHandle] = await window.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: `${worldSettings.scenePickerDescription} (${ext})`,
          accept: { 'application/json': [ext] },
        },
      ],
    });

    const file = await fileHandle.getFile();
    if (!file.name.toLowerCase().endsWith(ext)) {
      return null;
    }

    const parsed = JSON.parse(await file.text());
    const sceneName = file.name.slice(0, -ext.length);

    // Lets the caller reset engine state (like New Scene) once a valid file was picked and parsed.
    await beforeLoad?.({ fileName: file.name, name: sceneName });

    await this.loadScene({ ...parsed, name: parsed.name || sceneName });
    this._activeSceneLogicalPath = file.name;
    this.sceneManager.setSceneNameFromFile?.(file.name);

    return { fileName: file.name, name: sceneName };
  }

  async spawnEntityFromAsset(logicalPath, options = {}) {
    const expectedToken = options._opToken ?? this._sceneOpToken;
    const meta = this.assetResolver.getAssetMeta(logicalPath);
    const lower = logicalPath.toLowerCase();
    const id = options.id ?? `entity_${crypto.randomUUID().slice(0, 8)}`;

    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      const gltf = await this.assetResolver.loadAsset(logicalPath);
      if (this._sceneOpToken !== expectedToken) return null;

      const resolvedName = options.name ?? meta?.name ?? id;
      const batchedProxy = this.batchPool?.spawnBatchedProxy(id, logicalPath, gltf.scene, {
        name: resolvedName,
      });

      const root = batchedProxy ?? gltf.scene.clone(true);
      root.name = resolvedName;
      applyTransform(root, options.transform);
      if (!batchedProxy) {
        enableShadowsRecursive(root);
        this.resourceTracker?.track?.(root, `entity:${id}`);
      }

      const entity = this.sceneManager.addEntity(id, root, {
        name: root.name,
        logicalPath,
        category: 'models',
        ...(options.metadata ?? {}),
      });
      this.batchPool?.syncTransforms();
      return entity;
    }

    if (lower.endsWith('.prefab.json')) {
      const prefabData = await this.assetResolver.loadAsset(logicalPath);
      if (this._sceneOpToken !== expectedToken) return null;

      const group = new THREE.Group();
      group.name = options.name ?? prefabData.name ?? meta?.name ?? id;
      applyTransform(group, options.transform);

      for (const child of prefabData.children ?? []) {
        if (!child.logicalPath) continue;
        const childGltf = await this.assetResolver.loadAsset(child.logicalPath);
        if (this._sceneOpToken !== expectedToken) {
          this.resourceTracker?.releaseBucket?.(`entity:${id}`);
          return null;
        }
        const childMesh = childGltf.scene.clone(true);
        childMesh.name = child.name ?? worldSettings.prefabPartDefaultName;
        enableShadowsRecursive(childMesh);
        applyTransform(childMesh, child.transform);
        group.add(childMesh);
      }

      if (this._sceneOpToken !== expectedToken) return null;
      this.resourceTracker?.track?.(group, `entity:${id}`);

      return this.sceneManager.addEntity(id, group, {
        name: group.name,
        logicalPath,
        category: 'prefabs',
        ...(options.metadata ?? {}),
      });
    }

    throw new Error(`Cannot spawn unsupported asset type: "${logicalPath}"`);
  }

  _spawnSerializedPresetShape(item) {
    const shapeType = item.metadata?.presetType ?? 'cube';
    const name = item.name ?? item.metadata?.name ?? shapeType;
    const mesh = createPresetShape(shapeType, { name });
    enableShadowsRecursive(mesh);
    applyTransform(mesh, item.transform);

    return this.sceneManager.addEntity(
      item.id ?? `preset_shape_${crypto.randomUUID().slice(0, 8)}`,
      mesh,
      {
        name,
        type: 'Mesh',
        presetCategory: 'BasicShape',
        presetType: shapeType,
        ...(item.metadata ?? {}),
      },
      this.sceneManager.worldGroup
    );
  }

  _spawnSerializedPresetLight(item) {
    const lightType = item.metadata?.presetType ?? 'point';
    const name = item.name ?? item.metadata?.name ?? lightType;
    const savedLight = item.light ?? item.metadata?.light ?? {};
    const light = createPresetLight(lightType, {
      scene: this.sceneManager.scene,
      color: savedLight.color ?? presetSettings.lights.defaultColor,
      intensity:
        typeof savedLight.intensity === 'number' && Number.isFinite(savedLight.intensity)
          ? savedLight.intensity
          : null,
      name,
    });
    applyTransform(light, item.transform);

    for (const key of LIGHT_NUMERIC_PROPS) {
      if (
        typeof savedLight[key] === 'number' &&
        Number.isFinite(savedLight[key]) &&
        key in light
      ) {
        light[key] = savedLight[key];
      }
    }
    if (typeof savedLight.castShadow === 'boolean' && !light.isRectAreaLight) {
      light.castShadow = savedLight.castShadow;
    }

    syncLightTransform(light);

    const lightingParent =
      this.sceneManager.lightingGroup ??
      this.sceneManager.scene.getObjectByName(worldSettings.lightingGroupName) ??
      undefined;

    return this.sceneManager.addEntity(
      item.id ?? `preset_light_${crypto.randomUUID().slice(0, 8)}`,
      light,
      {
        name,
        type: light.type,
        presetCategory: 'BasicLight',
        presetType: lightType,
        ...(item.metadata ?? {}),
      },
      lightingParent
    );
  }

  async loadScene(sceneDataOrPath) {
    const isPath = typeof sceneDataOrPath === 'string';
    const ext = String(this.saveConfig.extension ?? '.scene.json').toLowerCase();

    if (isPath && !sceneDataOrPath.toLowerCase().endsWith(ext)) {
      return null;
    }

    const opToken = ++this._sceneOpToken;
    const data = isPath
      ? await this.assetResolver.loadAsset(sceneDataOrPath)
      : sceneDataOrPath;

    if (this._sceneOpToken !== opToken) return null;
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid scene payload.');
    }

    for (const id of this.sceneManager.entities.keys()) {
      this.resourceTracker?.releaseBucket?.(`entity:${id}`);
    }
    this.sceneManager.clearEntities();

    if (isPath) {
      this._activeSceneLogicalPath = this.assetResolver.normalizeLogicalPath(sceneDataOrPath);
    }

    if (data.environment) {
      this._currentEnvironment = data.environment;
      this.eventBus?.emit?.('environment:loadRequest', { logicalPath: data.environment });
    }

    let spawnedCount = 0;
    for (const item of data.entities ?? []) {
      if (this._sceneOpToken !== opToken) return null;

      const presetCategory = item.metadata?.presetCategory;
      if (presetCategory === 'BasicShape') {
        if (this._spawnSerializedPresetShape(item)) spawnedCount += 1;
        continue;
      }
      if (presetCategory === 'BasicLight') {
        if (this._spawnSerializedPresetLight(item)) spawnedCount += 1;
        continue;
      }
      if (!item.logicalPath) continue;

      const spawned = await this.spawnEntityFromAsset(item.logicalPath, {
        id: item.id,
        name: item.name,
        transform: item.transform,
        metadata: item.metadata,
        _opToken: opToken,
      });

      if (this._sceneOpToken !== opToken) return null;
      if (spawned) spawnedCount += 1;
    }

    if (this._sceneOpToken !== opToken) return null;

    this.eventBus?.emit?.('scene:loaded', {
      name: data.name ?? worldSettings.loadedSceneFallbackName,
      logicalPath: this._activeSceneLogicalPath,
      count: spawnedCount,
    });
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
