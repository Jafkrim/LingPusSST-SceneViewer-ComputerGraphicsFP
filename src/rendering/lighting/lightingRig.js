import * as THREE from 'three';
import { createPresetLight, syncLightTransform } from '@/world/presetLight.js';

const DEG2RAD = THREE.MathUtils.DEG2RAD;

/**
 * LightingRig: Manages the scene's Lighting hierarchy group, default Sun/Moon
 * directional lights, optional ambient fill, and penumbra-capable shadow maps.
 * Every light inside LightingRig is registered with SceneManager so users can
 * freely select, transform, configure, or delete any light.
 */
export class LightingRig {
  constructor({ scene, sceneManager = null, eventBus, config = {} }) {
    if (!scene || !eventBus) {
      throw new Error('LightingRig requires scene and eventBus.');
    }

    this.scene = scene;
    this.sceneManager = sceneManager;
    this.eventBus = eventBus;
    this._config = config;

    this.group = new THREE.Group();
    this.group.name = 'Lighting';
    this.scene.add(this.group);

    if (this.sceneManager) {
      this.sceneManager.lightingGroup = this.group;
    }

    // Optional ambient fill (0 by default so pure directional lighting matches UE5/Blender)
    this.ambientLight = new THREE.AmbientLight(
      config.ambientColor ?? 0xdbeafe,
      config.ambientIntensity ?? 0
    );
    this.ambientLight.name = 'AmbientFill';
    this.ambientLight.userData.excludeFromHierarchy = true;
    this.group.add(this.ambientLight);

    this.sunLight = null;
    this.moonLight = null;

    this._unsubs = [
      this.eventBus.on('settings:lightingChanged', (patch = {}) => {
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
      }),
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

  _spawnDefaultLights() {
    const sun = createPresetLight('directional', {
      scene: this.scene,
      color: this._config.sunColor ?? 0xffffff,
      intensity: this._config.sunIntensity ?? 2.8,
      name: 'DirectionalLight',
    });
    const initRotDeg = this._config.sunRotation ?? [-45, 35, 0];
    sun.rotation.set(
      initRotDeg[0] * DEG2RAD,
      initRotDeg[1] * DEG2RAD,
      initRotDeg[2] * DEG2RAD
    );
    sun.castShadow = this._config.castShadow ?? true;
    sun.shadow.radius = this._config.penumbraRadius ?? 2;
    syncLightTransform(sun);
    this.sunLight = sun;

    if (this.sceneManager) {
      this.sceneManager.addEntity(
        'light_sun_default',
        sun,
        { name: 'DirectionalLight', type: 'DirectionalLight' },
        this.group
      );
    } else {
      this.group.add(sun);
    }

    if (this._config.enableMoon) {
      const moon = createPresetLight('directional', {
        scene: this.scene,
        color: this._config.moonColor ?? 0x93c5fd,
        intensity: this._config.moonIntensity ?? 0.25,
        name: 'MoonLight',
      });
      const moonRotDeg = this._config.moonRotation ?? [35, -145, 0];
      moon.rotation.set(
        moonRotDeg[0] * DEG2RAD,
        moonRotDeg[1] * DEG2RAD,
        moonRotDeg[2] * DEG2RAD
      );
      moon.castShadow = false;
      syncLightTransform(moon);
      this.moonLight = moon;

      if (this.sceneManager) {
        this.sceneManager.addEntity(
          'light_moon_default',
          moon,
          { name: 'MoonLight', type: 'DirectionalLight' },
          this.group
        );
      } else {
        this.group.add(moon);
      }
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
    this.ambientLight.intensity = this._config.ambientIntensity ?? 0;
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
