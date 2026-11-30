import presetSettings from '@/config/presetSettings.json';
import { createPresetLight } from './presetLight.js';
import { createPresetShape } from './presetShape.js';
import { makeUniqueSceneName } from '@/utils/sceneName.js';

/** Spawns preset lights and 1m geometric primitives from toolbar menu triggers. */
export class PresetSpawner {
  constructor({ eventBus, sceneManager, lightingRig = null }) {
    if (!eventBus || !sceneManager) {
      throw new Error('PresetSpawner requires eventBus and sceneManager.');
    }

    this.eventBus = eventBus;
    this.sceneManager = sceneManager;
    this.lightingRig = lightingRig;
    this._counter = 0;

    this._unsubs = [
      this.eventBus.on('scene:spawnPresetLight', (payload) => this._spawnLight(payload)),
      this.eventBus.on('scene:spawnPresetShape', (payload) => this._spawnShape(payload)),
    ];
  }

  _spawnLight({ type = 'point', label = 'PointLight' } = {}) {
    const baseName = String(label).replace(/\s+/g, '');
    const name = makeUniqueSceneName(this.sceneManager.scene, baseName);
    const light = createPresetLight(type, { scene: this.sceneManager.scene, name });
    if (type !== 'directional') {
      light.position.set(0, presetSettings.lights.defaultSpawnHeight, 0);
    }

    const id = `preset_light_${++this._counter}_${Date.now()}`;
    const parent =
      this.lightingRig?.group ?? this.sceneManager.lightingGroup ?? this.sceneManager.worldGroup;

    this.sceneManager.addEntity(
      id,
      light,
      { name, type: light.type, presetCategory: 'BasicLight', presetType: type },
      parent
    );
    this.eventBus.emit('selection:requestSelect', { object: light, additive: false });
  }

  _spawnShape({ type = 'cube', label = 'Cube' } = {}) {
    const baseName = String(label).replace(/\s+/g, '');
    const name = makeUniqueSceneName(this.sceneManager.scene, baseName);
    const mesh = createPresetShape(type, { name });
    const spawnY =
      type === 'plane'
        ? presetSettings.shapes.planeSpawnHeight
        : presetSettings.shapes.defaultSpawnHeight;
    mesh.position.set(0, spawnY, 0);

    const id = `preset_shape_${++this._counter}_${Date.now()}`;
    this.sceneManager.addEntity(
      id,
      mesh,
      { name, type: 'Mesh', presetCategory: 'BasicShape', presetType: type },
      this.sceneManager.worldGroup
    );
    this.eventBus.emit('selection:requestSelect', { object: mesh, additive: false });
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
