import * as THREE from 'three';
import renderSettings from '@/config/renderSettings.json';
import { BaseRenderStyle } from './baseRenderStyle.js';

const PR_CFG = renderSettings.prStyle;

const TONE_MAPPING_MAP = {
  none: THREE.NoToneMapping,
  linear: THREE.LinearToneMapping,
  reinhard: THREE.ReinhardToneMapping,
  cineon: THREE.CineonToneMapping,
  aces: THREE.ACESFilmicToneMapping,
  agx: THREE.AgXToneMapping,
};

export class PRStyle extends BaseRenderStyle {
  constructor({ pipeline, eventBus, config = {} }) {
    super({ id: PR_CFG.id, label: PR_CFG.label, pipeline, eventBus });

    this.toneMappingKey = config.toneMapping ?? PR_CFG.toneMapping;
    this.toneMappingExposure = config.toneMappingExposure ?? PR_CFG.toneMappingExposure;

    this._unsubs = [
      this.eventBus?.on('settings:graphicsChanged', (settings = {}) => {
        let changed = false;
        if (settings.toneMapping && settings.toneMapping in TONE_MAPPING_MAP) {
          this.toneMappingKey = settings.toneMapping;
          changed = true;
        }
        if (typeof settings.toneMappingExposure === 'number') {
          this.toneMappingExposure = settings.toneMappingExposure;
          changed = true;
        }
        if (changed && this.active) {
          this._applyToneMapping(this.pipeline.renderer);
        }
      }),
    ].filter(Boolean);
  }

  _applyToneMapping(renderer) {
    if (!renderer) return;
    renderer.toneMapping = TONE_MAPPING_MAP[this.toneMappingKey] ?? THREE.AgXToneMapping;
    renderer.toneMappingExposure = this.toneMappingExposure;
  }

  activate() {
    super.activate();
    this._applyToneMapping(this.pipeline?.renderer);
  }

  render(renderer, scene, camera) {
    if (!renderer || !scene || !camera) return;

    if (this.pipeline?.composer) {
      this.pipeline.composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  dispose() {
    super.dispose();
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
