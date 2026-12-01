import defaultUiSettings from '@/config/uiSettings.json';
import hudSettings from '@/config/hudSettings.json';
import viewModesConfig from '@/config/viewModes.json';
import { clamp, easeOutCubic } from '@/utils/math.js';
import { getBrowserZoom } from '@/ui/panels/shared/domHelpers.js';
import {
  applySessionUiDefaults,
  mergeUiConfig,
} from '@/ui/uiConfigNormalizer.js';
import { ThemeManager } from './themes/themeManager.js';
import { SettingsPanel } from './panels/settingsPanel.js';
import { StatsPanel } from './panels/statsPanel.js';
import { ContentBrowserPanel } from './panels/contentBrowserPanel.js';
import { EditorPanel } from './panels/editorPanel.js';
import { ViewportGizmoPanel } from './panels/viewportGizmoPanel.js';
import { PieMenuPanel } from './panels/pieMenuPanel.js';
import { ViewportToolbarPanel } from './panels/viewportToolbarPanel.js';

const DOCK_DEFAULTS = hudSettings.dock;

export class UIManager {
  constructor({
    root,
    eventBus,
    renderPipeline,
    assetResolver,
    sceneManager = null,
    pawnManager = null,
    themeManager = null,
    config = {},
  }) {
    if (!root || !eventBus) {
      throw new Error('UIManager requires root and eventBus.');
    }

    this.root = root;
    this.eventBus = eventBus;
    this.renderPipeline = renderPipeline;
    this.assetResolver = assetResolver ?? null;
    this.sceneManager = sceneManager;
    this.pawnManager = pawnManager;

    this.uiConfig = applySessionUiDefaults(
      mergeUiConfig(structuredClone(defaultUiSettings), config.ui ?? {}),
      defaultUiSettings
    );

    this.viewMode = this.uiConfig.viewMode ?? viewModesConfig.default;
    this.hudHidden = Boolean(this.uiConfig.hudHidden);

    this.actions = {
      toggleHud: 'ui.toggleHud',
      toggleSettings: 'ui.toggleSettings',
      toggleContentBrowser: 'ui.toggleContentBrowser',
      toggleViewportGizmo: 'ui.toggleViewportGizmo',
      droneMode: 'camera.mode.drone',
      walkMode: 'camera.mode.walk',
      ...(config.actions ?? {}),
    };

    this.themeManager =
      themeManager ??
      new ThemeManager({
        eventBus: this.eventBus,
        initialThemeId: this.uiConfig.theme,
      });

    if (
      themeManager &&
      this.uiConfig.theme &&
      themeManager.activeThemeId !== this.uiConfig.theme
    ) {
      themeManager.setTheme(this.uiConfig.theme);
    }

    this.container = document.createElement('div');
    this.container.className = 'hud-overlay';
    this.root.appendChild(this.container);

    this._onHudReleaseFocus = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen' && e.pointerType !== 'touch') {
        return;
      }
      const target = e.target?.closest?.('button, input[type="checkbox"], input[type="range"]');
      if (target && typeof target.blur === 'function') {
        requestAnimationFrame(() => target.blur());
      }
    };
    this.container.addEventListener('pointerup', this._onHudReleaseFocus, true);
    this.container.addEventListener('click', this._onHudReleaseFocus, true);

    this.settingsPanel = new SettingsPanel({
      eventBus: this.eventBus,
      themeManager: this.themeManager,
      config: this.uiConfig,
    });
    this.settingsPanel.mount(this.container);

    this.statsPanel = new StatsPanel({
      eventBus: this.eventBus,
      renderPipeline: this.renderPipeline,
      config: this.uiConfig,
    });
    this.statsPanel.mount(this.container);

    this.contentBrowserPanel = new ContentBrowserPanel({
      eventBus: this.eventBus,
      assetResolver: this.assetResolver,
      config: this.uiConfig,
    });
    this.contentBrowserPanel.mount(this.container);

    this.editorPanel = new EditorPanel({
      eventBus: this.eventBus,
      sceneManager: this.sceneManager,
      config: this.uiConfig,
    });
    this.editorPanel.mount(this.container);

    this.viewportGizmoPanel = new ViewportGizmoPanel({
      eventBus: this.eventBus,
      pawnManager: this.pawnManager,
      config: this.uiConfig,
    });
    this.viewportGizmoPanel.mount(this.container);

    this.viewportToolbarPanel = new ViewportToolbarPanel({
      eventBus: this.eventBus,
      pawnManager: this.pawnManager,
      config: this.uiConfig,
    });
    this.viewportToolbarPanel.mount(this.container);
    this.renderPipeline?.emitDepthState?.();

    this.pieMenuPanel = new PieMenuPanel({
      eventBus: this.eventBus,
      pawnManager: this.pawnManager,
      contentBrowserPanel: this.contentBrowserPanel,
      editorPanel: this.editorPanel,
      statsPanel: this.statsPanel,
      viewportGizmoPanel: this.viewportGizmoPanel,
      viewportToolbarPanel: this.viewportToolbarPanel,
      settingsPanel: this.settingsPanel,
      config: this.uiConfig,
    });
    this.pieMenuPanel.mount(this.container);

    this._panelRegistry = {
      toolbar: { panel: this.viewportToolbarPanel, key: 'toolbarVisible', animType: 'slide' },
      settings: { panel: this.settingsPanel, key: 'settingsVisible', animType: 'fade' },
      stats: { panel: this.statsPanel, key: 'statsVisible', animType: 'fade' },
      contentBrowser: { panel: this.contentBrowserPanel, key: 'contentBrowserVisible', animType: 'slide' },
      editor: { panel: this.editorPanel, key: 'editorVisible', animType: 'slide' },
      viewportGizmo: { panel: this.viewportGizmoPanel, key: 'viewportGizmoVisible', animType: 'fade' },
    };

    this._panelAnimTimers = new Map();
    this._dockRaf = null;
    this._userUiScale = this.uiConfig.uiScale.value / 100;

    this._onBrowserZoomResize = () => {
      this._applyUiScale(this._userUiScale);
      this.viewportToolbarPanel?.syncAdaptiveWidths?.();
      this._syncDockOffsets(
        this.uiConfig.panels.editorVisible ? 1 : 0,
        this.uiConfig.panels.contentBrowserVisible ? 1 : 0,
        this.uiConfig.panels.toolbarVisible ? 1 : 0
      );
    };
    window.addEventListener('resize', this._onBrowserZoomResize);
    window.visualViewport?.addEventListener('resize', this._onBrowserZoomResize);

    this._applyUiScale(this._userUiScale);
    this._applyAnimationsConfig(this.uiConfig.animations);
    this._syncDockOffsets(
      this.uiConfig.panels.editorVisible ? 1 : 0,
      this.uiConfig.panels.contentBrowserVisible ? 1 : 0
    );
    this._applyHudVisibility();

    this.viewportToolbarPanel?.setVisible?.(Boolean(this.uiConfig.panels.toolbarVisible ?? true));
    this.settingsPanel?.setVisible?.(Boolean(this.uiConfig.panels.settingsVisible));
    this.statsPanel?.setVisible?.(Boolean(this.uiConfig.panels.statsVisible));
    this.contentBrowserPanel?.setVisible?.(Boolean(this.uiConfig.panels.contentBrowserVisible));
    this.editorPanel?.setVisible?.(Boolean(this.uiConfig.panels.editorVisible));
    this.editorPanel?.setActiveTab?.(this.uiConfig.editorPanel.activeTab);
    this.editorPanel?.applyConfig?.(this.uiConfig.editorPanel);
    this.viewportGizmoPanel?.setVisible?.(Boolean(this.uiConfig.panels.viewportGizmoVisible));

    this._unsubs = [
      this.eventBus.on('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'uiSettings.json' && data) {
          this._applyUiConfig(data);
        }
      }),
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (!action) return;

        if (this.settingsPanel.visible) {
          if (action === this.actions.toggleSettings) {
            this._setRegisteredPanelVisible('settings', false, true);
          }
          return;
        }

        if (action === this.actions.toggleHud) {
          this.toggleHud();
          return;
        }

        if (this.hudHidden) {
          return;
        }

        if (action.startsWith('ui.pie.')) {
          const menuId = action.slice('ui.pie.'.length);
          this.pieMenuPanel.open(menuId);
          return;
        }

        if (action === this.actions.toggleSettings) {
          this._toggleRegisteredPanel('settings');
        } else if (action === this.actions.toggleContentBrowser) {
          this._toggleRegisteredPanel('contentBrowser');
        } else if (action === this.actions.toggleViewportGizmo) {
          this._toggleRegisteredPanel('viewportGizmo');
        } else if (action === this.actions.droneMode || action === this.actions.walkMode) {
          if (this.contentBrowserPanel.visible) {
            this._setRegisteredPanelVisible('contentBrowser', false, true);
          }
        }
      }),
      this.eventBus.on('input:action:up', ({ action } = {}) => {
        if (action && action.startsWith('ui.pie.')) {
          if (this.hudHidden) {
            this.pieMenuPanel?.cancel?.();
            return;
          }
          const menuId = action.slice('ui.pie.'.length);
          this.pieMenuPanel.confirm(null, menuId);
        }
      }),
      this.eventBus.on('ui:togglePanel', ({ panel } = {}) => {
        if (this.hudHidden) return;
        if (this.settingsPanel.visible && panel !== 'settings') return;
        if (panel) this._toggleRegisteredPanel(panel);
      }),
      this.eventBus.on('ui:closeSettings', () => {
        if (this.settingsPanel.visible) {
          this._setRegisteredPanelVisible('settings', false, true);
        }
      }),
      this.eventBus.on('ui:animationsChanged', (patch = {}) => {
        this.uiConfig.animations = {
          ...this.uiConfig.animations,
          ...patch,
        };
        this._applyAnimationsConfig(this.uiConfig.animations);
        this._emitSave();
      }),
      this.eventBus.on('ui:closeContentBrowser', () => {
        if (this.contentBrowserPanel.visible) {
          this._setRegisteredPanelVisible('contentBrowser', false, true);
        }
      }),
      this.eventBus.on('ui:contentBrowserChanged', (patch = {}) => {
        this.uiConfig.contentBrowser = {
          ...this.uiConfig.contentBrowser,
          ...patch,
        };
        this._emitSave();
      }),
      this.eventBus.on('ui:editorPanelChanged', (patch = {}) => {
        this.uiConfig.editorPanel = {
          ...this.uiConfig.editorPanel,
          ...patch,
        };
        this._syncDockOffsets(
          this.uiConfig.panels.editorVisible ? 1 : 0,
          this.uiConfig.panels.contentBrowserVisible ? 1 : 0
        );
        this._emitSave();
      }),
      this.eventBus.on('viewport:guidesChanged', (patch = {}) => {
        this.uiConfig.viewportGuides = {
          ...this.uiConfig.viewportGuides,
          ...patch,
        };
        this._emitSave();
      }),
      this.eventBus.on('theme:applied', (payload = {}) => {
        const nextTheme = payload.id ?? payload.themeId ?? this.themeManager?.activeThemeId;
        if (typeof nextTheme === 'string' && nextTheme.length > 0 && this.uiConfig.theme !== nextTheme) {
          this.uiConfig.theme = nextTheme;
          this._emitSave();
        }
      }),
      this.eventBus.on('settings:gizmoChanged', ({ snapGridSize } = {}) => {
        if (Number.isFinite(snapGridSize) && this.uiConfig.gizmo?.snapGridSize !== snapGridSize) {
          this.uiConfig.gizmo = { ...this.uiConfig.gizmo, snapGridSize };
          this._emitSave();
        }
      }),
      this.eventBus.on('ui:scaleChanged', ({ percent, scale } = {}) => {
        if (typeof scale === 'number' && !Number.isNaN(scale)) {
          const rawPercent =
            typeof percent === 'number' && !Number.isNaN(percent)
              ? percent
              : Math.round(scale * 100);
          const clamped = clamp(
            Math.round(rawPercent),
            this.uiConfig.uiScale.min,
            this.uiConfig.uiScale.max
          );

          this._applyUiScale(clamped / 100);
          this.viewportToolbarPanel?.syncAdaptiveWidths?.();
          this._syncDockOffsets(
            this.uiConfig.panels.editorVisible ? 1 : 0,
            this.uiConfig.panels.contentBrowserVisible ? 1 : 0
          );
          if (this.uiConfig.uiScale.value !== clamped) {
            this.uiConfig.uiScale.value = clamped;
            this._emitSave();
          }
        }
      }),
      this.eventBus.on('view:setMode', ({ mode } = {}) => {
        if (typeof mode === 'number' && this.viewMode !== mode) {
          this.viewMode = mode;
          this.uiConfig.viewMode = mode;
          this._emitSave();
        }
      }),
    ];
  }

  _getEffectiveUiScale() {
    const userScale =
      typeof this._userUiScale === 'number'
        ? this._userUiScale
        : (Number(this.uiConfig.uiScale?.value ?? 100) || 100) / 100;
    const browserZoom = getBrowserZoom(hudSettings.browserZoom);
    document.documentElement.style.setProperty('--browser-zoom', String(browserZoom));
    return userScale;
  }

  _syncDockOffsets(
    editorFactor = this.uiConfig.panels.editorVisible ? 1 : 0,
    cbFactor = this.uiConfig.panels.contentBrowserVisible ? 1 : 0,
    tbFactor = this.uiConfig.panels.toolbarVisible ? 1 : 0
  ) {
    const scale = this._getEffectiveUiScale();
    const baseEdWidth = Number(this.uiConfig.editorPanel?.widthPx ?? DOCK_DEFAULTS.defaultEditorWidthPx);
    const baseTbHeight = Number(this.uiConfig.viewportToolbar?.heightPx ?? DOCK_DEFAULTS.defaultToolbarHeightPx);
    const cbHeight =
      this.contentBrowserPanel?.el?.offsetHeight > 0
        ? this.contentBrowserPanel.el.offsetHeight
        : DOCK_DEFAULTS.defaultContentBrowserHeightPx * scale;

    document.documentElement.style.setProperty('--ed-width', `${baseEdWidth}px`);

    if (editorFactor >= 1) {
      document.documentElement.style.setProperty(
        '--ed-dock-offset',
        `calc(var(--ed-width, ${DOCK_DEFAULTS.defaultEditorWidthPx}px) * var(--ui-scale, 1))`
      );
    } else if (editorFactor <= 0) {
      document.documentElement.style.setProperty('--ed-dock-offset', '0px');
    } else {
      document.documentElement.style.setProperty(
        '--ed-dock-offset',
        `calc(var(--ed-width, ${DOCK_DEFAULTS.defaultEditorWidthPx}px) * var(--ui-scale, 1) * ${editorFactor})`
      );
    }

    const cbOffset = cbHeight * cbFactor;
    const tbOffset = baseTbHeight * scale * tbFactor;
    document.documentElement.style.setProperty('--cb-dock-offset', `${cbOffset}px`);
    document.documentElement.style.setProperty('--tb-dock-offset', `${tbOffset}px`);

    this.eventBus.emit('ui:viewportLayoutChanged', {
      editorDockOffsetPx: baseEdWidth * scale * editorFactor,
      contentBrowserDockOffsetPx: cbOffset,
      toolbarDockOffsetPx: tbOffset,
    });
  }

  _animateDockOffsets(panelId, opening, durationMs) {
    if (this._dockRaf !== null) {
      cancelAnimationFrame(this._dockRaf);
      this._dockRaf = null;
    }

    const targetEd = this.uiConfig.panels.editorVisible ? 1 : 0;
    const targetCb = this.uiConfig.panels.contentBrowserVisible ? 1 : 0;
    const targetTb = this.uiConfig.panels.toolbarVisible ? 1 : 0;

    if (durationMs <= 0) {
      this._syncDockOffsets(targetEd, targetCb, targetTb);
      return;
    }

    const startTime = performance.now();
    const fromVal = opening ? 0 : 1;
    const toVal = opening ? 1 : 0;

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = clamp(elapsed / durationMs, 0, 1);
      const eased = easeOutCubic(t);
      const current = fromVal + (toVal - fromVal) * eased;

      const edFactor = panelId === 'editor' ? current : targetEd;
      const cbFactor = panelId === 'contentBrowser' ? current : targetCb;
      const tbFactor = panelId === 'toolbar' ? current : targetTb;
      this._syncDockOffsets(edFactor, cbFactor, tbFactor);

      if (t < 1) {
        this._dockRaf = requestAnimationFrame(tick);
      } else {
        this._dockRaf = null;
        this._syncDockOffsets(targetEd, targetCb, targetTb);
      }
    };

    this._dockRaf = requestAnimationFrame(tick);
  }

  _applyAnimationsConfig(animCfg = {}) {
    const enabled = Boolean(animCfg.enabled);
    const durationMs = enabled
      ? Math.max(0, Number(animCfg.durationMs ?? defaultUiSettings.animations.durationMs))
      : 0;

    document.documentElement.style.setProperty('--ui-anim-duration', `${durationMs}ms`);
    document.body.classList.toggle('is-ui-animated', enabled && durationMs > 0);
    document.body.classList.toggle('is-anim-fade', enabled && Boolean(animCfg.fade));
    document.body.classList.toggle('is-anim-slide', enabled && Boolean(animCfg.slide));
    document.body.classList.toggle('is-anim-pie', enabled && Boolean(animCfg.pie));
  }

  _isAnimTypeEnabled(animType) {
    const anim = this.uiConfig.animations ?? {};
    if (!anim.enabled || Number(anim.durationMs ?? 0) <= 0) return false;
    return Boolean(anim[animType]);
  }

  _setRegisteredPanelVisible(panelId, nextVisible, persist = true) {
    const entry = this._panelRegistry[panelId];
    if (!entry) return;

    const { panel, key, animType } = entry;
    const el = panelId === 'settings' ? panel.backdropEl : panel.el;
    const prevTimer = this._panelAnimTimers.get(panelId);
    if (prevTimer) {
      clearTimeout(prevTimer);
      this._panelAnimTimers.delete(panelId);
    }

    this.uiConfig.panels[key] = Boolean(nextVisible);

    if (panelId === 'settings' && nextVisible && this.pieMenuPanel?.visible) {
      this.pieMenuPanel.cancel();
    }

    if (!el || !this._isAnimTypeEnabled(animType)) {
      el?.classList.remove('is-panel-hidden');
      panel.setVisible(Boolean(nextVisible));
      if (animType === 'slide') {
        this._syncDockOffsets(
          this.uiConfig.panels.editorVisible ? 1 : 0,
          this.uiConfig.panels.contentBrowserVisible ? 1 : 0
        );
      }
      if (persist) this._emitSave();
      return;
    }

    const durationMs = Math.max(
      0,
      Number(this.uiConfig.animations?.durationMs ?? defaultUiSettings.animations.durationMs)
    );

    if (nextVisible) {
      el.classList.add('is-panel-hidden');
      panel.setVisible(true);
      if (animType === 'slide') {
        this._animateDockOffsets(panelId, true, durationMs);
      }
      requestAnimationFrame(() => {
        el.classList.remove('is-panel-hidden');
      });
    } else {
      el.classList.add('is-panel-hidden');
      if (animType === 'slide') {
        this._animateDockOffsets(panelId, false, durationMs);
      }
      const timer = setTimeout(() => {
        this._panelAnimTimers.delete(panelId);
        panel.setVisible(false);
        el.classList.remove('is-panel-hidden');
      }, durationMs);
      this._panelAnimTimers.set(panelId, timer);
    }

    if (persist) this._emitSave();
  }

  _toggleRegisteredPanel(panelId) {
    const entry = this._panelRegistry[panelId];
    if (!entry) return;
    const targetVisible = !Boolean(this.uiConfig.panels[entry.key]);
    this._setRegisteredPanelVisible(panelId, targetVisible, true);
  }

  _applyUiConfig(incoming) {
    const merged = applySessionUiDefaults(mergeUiConfig(this.uiConfig, incoming), defaultUiSettings);
    this.uiConfig = merged;
    this.viewMode = merged.viewMode;
    this.hudHidden = Boolean(merged.hudHidden);

    this._applyAnimationsConfig(merged.animations);

    if (merged.theme && this.themeManager?.activeThemeId !== merged.theme) {
      this.themeManager?.setTheme?.(merged.theme);
    }
    this.settingsPanel?.setVisible?.(Boolean(merged.panels.settingsVisible));
    this.settingsPanel?.applyConfig?.(merged);
    this.statsPanel?.setVisible?.(Boolean(merged.panels.statsVisible));
    this.contentBrowserPanel?.setVisible?.(Boolean(merged.panels.contentBrowserVisible));
    this.contentBrowserPanel?.applyConfig?.(merged.contentBrowser);
    this.editorPanel?.setVisible?.(Boolean(merged.panels.editorVisible));
    this.editorPanel?.applyConfig?.(merged.editorPanel);
    this.editorPanel?.applyTabsConfig?.(merged);
    this.viewportGizmoPanel?.setVisible?.(Boolean(merged.panels.viewportGizmoVisible));
    this._applyUiScale(merged.uiScale.value / 100);
    this._syncDockOffsets(
      merged.panels.editorVisible ? 1 : 0,
      merged.panels.contentBrowserVisible ? 1 : 0
    );
    this._applyHudVisibility();
  }

  /**
   * Returns every HUD panel/layout value to its first-launch state (what a page refresh gives):
   * panel visibility, HUD hidden flag, dock sizes, active editor tab, toolbar/stats/gizmo panels,
   * pie menu and settings modal. Persisted *preferences* (theme, UI scale, animations, keybinds) are kept.
   */
  resetToDefault() {
    this.pieMenuPanel?.cancel?.();

    for (const timer of this._panelAnimTimers.values()) clearTimeout(timer);
    this._panelAnimTimers.clear();
    if (this._dockRaf !== null) {
      cancelAnimationFrame(this._dockRaf);
      this._dockRaf = null;
    }
    for (const entry of Object.values(this._panelRegistry)) {
      const el = entry.panel === this.settingsPanel ? entry.panel.backdropEl : entry.panel.el;
      el?.classList.remove('is-panel-hidden');
    }

    const defaults = structuredClone(defaultUiSettings);
    const cfg = this.uiConfig;
    applySessionUiDefaults(cfg, defaults);
    cfg.panels = { ...defaults.panels };
    cfg.editorPanel = { ...defaults.editorPanel };
    cfg.viewportToolbar = { ...defaults.viewportToolbar };
    cfg.viewportGizmo = { ...defaults.viewportGizmo };
    cfg.renderPanel = { ...defaults.renderPanel };
    cfg.hudHidden = Boolean(defaults.hudHidden);
    cfg.viewMode = defaults.viewMode ?? viewModesConfig.default;

    this.hudHidden = cfg.hudHidden;
    this.viewMode = cfg.viewMode;

    this.settingsPanel?.setVisible?.(Boolean(cfg.panels.settingsVisible));
    this.statsPanel?.setVisible?.(Boolean(cfg.panels.statsVisible));
    this.contentBrowserPanel?.setVisible?.(Boolean(cfg.panels.contentBrowserVisible));
    this.contentBrowserPanel?.resetToDefault?.();
    this.editorPanel?.setVisible?.(Boolean(cfg.panels.editorVisible));
    this.editorPanel?.applyConfig?.(cfg.editorPanel);
    this.editorPanel?.applyTabsConfig?.(cfg);
    this.editorPanel?.hierarchyPanel?.resetToDefault?.();
    this.viewportGizmoPanel?.setVisible?.(Boolean(cfg.panels.viewportGizmoVisible));
    this.viewportToolbarPanel?.setVisible?.(Boolean(cfg.panels.toolbarVisible ?? true));
    this.viewportToolbarPanel?.syncAdaptiveWidths?.();

    this._applyUiScale(cfg.uiScale.value / 100);
    this._syncDockOffsets(
      cfg.panels.editorVisible ? 1 : 0,
      cfg.panels.contentBrowserVisible ? 1 : 0,
      cfg.panels.toolbarVisible ? 1 : 0
    );
    this._applyHudVisibility();
    this._emitSave();
  }

  _emitSave() {
    this.eventBus.emit('config:save', {
      fileName: 'uiSettings.json',
      data: {
        storageKey: this.uiConfig.storageKey,
        theme: this.uiConfig.theme,
        viewMode: defaultUiSettings.viewMode ?? viewModesConfig.default,
        hudHidden: this.hudHidden,
        uiScale: { ...this.uiConfig.uiScale },
        animations: { ...this.uiConfig.animations },
        panels: { ...this.uiConfig.panels },
        settingsPanel: { ...this.uiConfig.settingsPanel },
        gizmo: { ...this.uiConfig.gizmo },
        renderPanel: { ...this.uiConfig.renderPanel },
        editorPanel: { ...this.uiConfig.editorPanel },
        viewportGizmo: { ...this.uiConfig.viewportGizmo },
        pieMenu: structuredClone(this.uiConfig.pieMenu),
        viewportGuides: { ...defaultUiSettings.viewportGuides },
        sceneSave: { ...this.uiConfig.sceneSave },
        contentBrowser: {
          ...this.uiConfig.contentBrowser,
          hierarchyVisible: Boolean(defaultUiSettings.contentBrowser?.hierarchyVisible ?? true),
          filtersVisible: Boolean(defaultUiSettings.contentBrowser?.filtersVisible ?? true),
          activeFilters: [...(defaultUiSettings.contentBrowser?.activeFilters ?? [])],
          scopes: [...(this.uiConfig.contentBrowser?.scopes ?? [])],
          categories: [...(this.uiConfig.contentBrowser?.categories ?? [])],
          expandedNodes: [...(this.uiConfig.contentBrowser?.expandedNodes ?? [])],
        },
      },
    });
  }

  _applyUiScale(scale) {
    this._userUiScale = scale;
    document.documentElement.style.setProperty('--ui-scale', String(this._getEffectiveUiScale()));
  }

  _applyHudVisibility() {
    if (this.hudHidden) {
      this.pieMenuPanel?.cancel?.();
      if (this.contentBrowserPanel?.visible) {
        this._setRegisteredPanelVisible('contentBrowser', false, true);
      }
    }
    this.container.style.display = this.hudHidden ? 'none' : '';
    document.body.classList.toggle('is-hud-hidden', this.hudHidden);
    this.eventBus.emit('ui:hudVisibilityChanged', { hidden: this.hudHidden });
    this.eventBus.emit('ui:viewportLayoutChanged');
  }

  toggleHud() {
    this.hudHidden = !this.hudHidden;
    this.uiConfig.hudHidden = this.hudHidden;
    this._applyHudVisibility();
    this._emitSave();
  }

  update(dt, ctx) {
    if (!this.hudHidden) {
      this.statsPanel.update(dt, ctx);
      this.viewportGizmoPanel.update(dt, ctx);
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onBrowserZoomResize);
    window.visualViewport?.removeEventListener('resize', this._onBrowserZoomResize);
    if (this._dockRaf !== null) {
      cancelAnimationFrame(this._dockRaf);
      this._dockRaf = null;
    }
    for (const timer of this._panelAnimTimers.values()) clearTimeout(timer);
    this._panelAnimTimers.clear();
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.container.removeEventListener('pointerup', this._onHudReleaseFocus, true);
    this.container.removeEventListener('click', this._onHudReleaseFocus, true);
    this.pieMenuPanel.dispose();
    this.viewportGizmoPanel.dispose();
    this.viewportToolbarPanel.dispose();
    this.settingsPanel.dispose();
    this.statsPanel.dispose();
    this.contentBrowserPanel.dispose();
    this.editorPanel.dispose();
    this.container.remove();
  }
}
