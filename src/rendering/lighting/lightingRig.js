import * as THREE from 'three';
import lightingSettings from '@/config/lightingSettings.json';
import { createPresetLight, syncLightTransform } from '@/world/presetLight.js';

const DEG2RAD = THREE.MathUtils.DEG2RAD;

/**
 * Manages the scene's Lighting hierarchy group, optional Sun/Moon directional lights,
 * and ambient fill. All lights registered through SceneManager can be selected or removed.
 */
export class LightingRig {
  constructor({ scene, sceneManager = null, eventBus, config = {} }) {
    if (!scene || !eventBus) {
      throw new Error('LightingRig requires scene and eventBus.');
    }

    this.scene = scene;
    this.sceneManager = sceneManager;
    this.eventBus = eventBus;
    this._config = {
      ambientColor: lightingSettings.ambient.color,
      ambientIntensity: lightingSettings.ambient.intensity,
      sunColor: lightingSettings.sun.color,
      sunIntensity: lightingSettings.sun.intensity,
      sunRotation: lightingSettings.sun.rotationDeg,
      castShadow: lightingSettings.sun.castShadow,
      penumbraRadius: lightingSettings.sun.penumbraRadius,
      enableMoon: lightingSettings.moon.enabled,
      moonColor: lightingSettings.moon.color,
      moonIntensity: lightingSettings.moon.intensity,
      moonRotation: lightingSettings.moon.rotationDeg,
      ...config,
    };

    this.group = new THREE.Group();
    this.group.name = lightingSettings.groupName;
    this.scene.add(this.group);

    if (this.sceneManager) {
      this.sceneManager.lightingGroup = this.group;
    }

    this.ambientLight = new THREE.AmbientLight(
      this._config.ambientColor,
      this._config.ambientIntensity
    );
    this.ambientLight.name = lightingSettings.ambient.name;
    this.ambientLight.userData.excludeFromHierarchy = true;
    this.group.add(this.ambientLight);

    this.sunLight = null;
    this.moonLight = null;

    this._unsubs = [
      this.eventBus.on('settings:lightingChanged', (patch = {}) => this._applyLightingPatch(patch)),
      this.eventBus.on('scene:entityRemoved', ({ id } = {}) => {
        if (this.sunLight?.userData?.entityId === id) this.sunLight = null;
        if (this.moonLight?.userData?.entityId === id) this.moonLight = null;
      }),
      this.eventBus.on('scene:changed', ({ id } = {}) => {
        if (this.sunLight && (id === this.sunLight.uuid || id === this.sunLight.userData?.entityId)) {
          syncLightTransform(this.sunLight);
        }
        if (this.moonLight && (id === this.moonLight.uuid || id === this.moonLight.userData?.entityId)) {
          syncLightTransform(this.moonLight);
        }
      }),
    ];
  }

  _applyLightingPatch(patch) {
    if (this.sunLight) {
      if (typeof patch.sunIntensity === 'number') this.sunLight.intensity = patch.sunIntensity;
      if (typeof patch.sunColor === 'string' || typeof patch.sunColor === 'number') {
        this.sunLight.color.set(patch.sunColor);
      }
      if (typeof patch.castShadow === 'boolean') this.sunLight.castShadow = patch.castShadow;
      if (typeof patch.penumbraRadius === 'number') {
        this.sunLight.shadow.radius = patch.penumbraRadius;
      }
      if (Array.isArray(patch.sunRotation) && patch.sunRotation.length === 3) {
        this.sunLight.rotation.set(
          patch.sunRotation[0] * DEG2RAD,
          patch.sunRotation[1] * DEG2RAD,
          patch.sunRotation[2] * DEG2RAD
        );
        syncLightTransform(this.sunLight);
      }
    }
    if (typeof patch.ambientIntensity === 'number') {
      this.ambientLight.intensity = patch.ambientIntensity;
    }
  }

  _attachDirectionalRigLight({ entityId, name, color, intensity, rotationDeg, castShadow, penumbraRadius }) {
    const light = createPresetLight('directional', {
      scene: this.scene,
      color,
      intensity,
      name,
    });
    light.rotation.set(
      rotationDeg[0] * DEG2RAD,
      rotationDeg[1] * DEG2RAD,
      rotationDeg[2] * DEG2RAD
    );
    light.castShadow = Boolean(castShadow);
    if (typeof penumbraRadius === 'number') {
      light.shadow.radius = penumbraRadius;
    }
    syncLightTransform(light);

    if (this.sceneManager) {
      this.sceneManager.addEntity(
        entityId,
        light,
        { name, type: 'DirectionalLight' },
        this.group
      );
    } else {
      this.group.add(light);
    }
    return light;
  }

  /** Prepared host for the day-night cycle; not called by default. */
  spawnDefaultLights() {
    if (!this.sunLight) {
      this.sunLight = this._attachDirectionalRigLight({
        entityId: lightingSettings.sun.entityId,
        name: lightingSettings.sun.name,
        color: this._config.sunColor,
        intensity: this._config.sunIntensity,
        rotationDeg: this._config.sunRotation,
        castShadow: this._config.castShadow,
        penumbraRadius: this._config.penumbraRadius,
      });
    }

    if (this._config.enableMoon && !this.moonLight) {
      this.moonLight = this._attachDirectionalRigLight({
        entityId: lightingSettings.moon.entityId,
        name: lightingSettings.moon.name,
        color: this._config.moonColor,
        intensity: this._config.moonIntensity,
        rotationDeg: this._config.moonRotation,
        castShadow: lightingSettings.moon.castShadow,
      });
    }
  }

  resetToDefault() {
    if (this.sceneManager) {
      for (const [id, entry] of [...this.sceneManager.entities.entries()]) {
        if (entry.object?.isLight) {
          this.sceneManager.removeEntity(id);
        }
      }
    }
    this.sunLight = null;
    this.moonLight = null;
    this.ambientLight.intensity = this._config.ambientIntensity;
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    if (this.sunLight?.target) this.scene.remove(this.sunLight.target);
    if (this.moonLight?.target) this.scene.remove(this.moonLight.target);
    this.scene.remove(this.group);
    this.sunLight?.shadow?.map?.dispose?.();
    this.moonLight?.shadow?.map?.dispose?.();
  }
}
