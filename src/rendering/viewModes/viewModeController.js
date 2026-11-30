import viewModesConfig from '@/config/viewModes.json';
import { ViewModeRegistry } from './viewModeRegistry.js';

/**
 * Coordinates diagnostic view-mode switching (keybind actions & toolbar selection).
 * Prepared scaffold: modes without a registered strategy keep standard Lit rendering untouched.
 */
export class ViewModeController {
  constructor({
    eventBus,
    renderPipeline = null,
    sceneManager = null,
    isInputBlocked = null,
    config = viewModesConfig,
    registry = null,
  }) {
    if (!eventBus) throw new Error('ViewModeController requires eventBus.');

    this.eventBus = eventBus;
    this.renderPipeline = renderPipeline;
    this.sceneManager = sceneManager;
    this.isInputBlocked = isInputBlocked;
    this.registry = registry ?? new ViewModeRegistry(config);

    const defaultMode = Number(config?.default ?? 1);
    const defaultMeta = this.registry.getMetaByMode(defaultMode) ?? this.registry.listModes()[0] ?? null;

    this.activeMode = defaultMeta?.mode ?? 1;
    this.activeId = defaultMeta?.id ?? 'lit';
    this._activeStrategy = this.registry.getStrategy(this.activeId);

    this._unsubs = [
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (!action || this.isInputBlocked?.()) return;
        const meta = this.registry.getMetaByAction(action);
        if (meta) {
          this.eventBus.emit('view:setMode', { mode: meta.mode, action });
        }
      }),
      this.eventBus.on('view:setMode', ({ mode } = {}) => {
        this.setMode(mode);
      }),
    ];
  }

  _buildContext(extra = {}) {
    return {
      renderPipeline: this.renderPipeline,
      sceneManager: this.sceneManager,
      scene: this.sceneManager?.scene ?? this.renderPipeline?.scene ?? null,
      renderer: this.renderPipeline?.renderer ?? null,
      camera: this.renderPipeline?.camera ?? null,
      ...extra,
    };
  }

  registerStrategy(id, strategy) {
    return this.registry.register(id, strategy);
  }

  setMode(modeOrId) {
    const meta =
      typeof modeOrId === 'number' || /^\d+$/.test(String(modeOrId))
        ? this.registry.getMetaByMode(Number(modeOrId))
        : this.registry.getMetaById(modeOrId);
    if (!meta) return false;

    const ctx = this._buildContext();
    if (this._activeStrategy && this.activeId !== meta.id) {
      this._activeStrategy.deactivate?.(ctx);
    }

    this.activeMode = meta.mode;
    this.activeId = meta.id;
    this._activeStrategy = this.registry.getStrategy(meta.id);
    this._activeStrategy?.activate?.(ctx);

    this.eventBus.emit('view:modeChanged', {
      mode: meta.mode,
      id: meta.id,
      label: meta.label,
    });
    return true;
  }

  beforeRender(ctx) {
    this._activeStrategy?.beforeRender?.(this._buildContext(ctx));
  }

  afterRender(ctx) {
    this._activeStrategy?.afterRender?.(this._buildContext(ctx));
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
    this._activeStrategy?.deactivate?.(this._buildContext());
    this._activeStrategy = null;
    this.registry.dispose();
  }
}
