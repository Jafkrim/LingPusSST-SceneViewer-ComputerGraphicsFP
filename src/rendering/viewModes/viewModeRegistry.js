import viewModesConfig from '@/config/viewModes.json';
import { BaseViewMode } from './baseViewMode.js';
import { CollisionViewMode } from './collisionViewMode.js';

/** Registry mapping mode numbers/IDs from viewModes.json to diagnostic view-mode strategies. */
export class ViewModeRegistry {
  constructor(config = viewModesConfig) {
    this._modes = Array.isArray(config?.modes) ? config.modes : [];
    this._byMode = new Map();
    this._byId = new Map();
    this._byAction = new Map();
    this._strategies = new Map();

    for (const meta of this._modes) {
      this._byMode.set(meta.mode, meta);
      this._byId.set(meta.id, meta);
      if (meta.action) {
        this._byAction.set(meta.action, meta);
      }
    }

    // Default Lit strategy (no-op pass-through)
    this.register('lit', new BaseViewMode({ id: 'lit', label: 'Lit' }));
    this.register('collision', new CollisionViewMode());
  }

  register(id, strategy) {
    if (!id || !strategy) {
      throw new Error('ViewModeRegistry.register requires id and strategy instance.');
    }
    this._strategies.set(id, strategy);
    return strategy;
  }

  getStrategy(id) {
    return this._strategies.get(id) ?? null;
  }

  getMetaByMode(mode) {
    return this._byMode.get(Number(mode)) ?? null;
  }

  getMetaById(id) {
    return this._byId.get(id) ?? null;
  }

  getMetaByAction(action) {
    return this._byAction.get(action) ?? null;
  }

  listModes() {
    return [...this._modes];
  }

  dispose() {
    for (const strategy of this._strategies.values()) {
      strategy.dispose?.();
    }
    this._strategies.clear();
  }
}
