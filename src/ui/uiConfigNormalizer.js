import defaultUiSettings from '@/config/uiSettings.json';
import { clamp } from '@/utils/math.js';

export function normalizeUiScale(rawScale, baseScale = defaultUiSettings.uiScale) {
  const min = typeof rawScale?.min === 'number' ? rawScale.min : baseScale.min;
  const max = typeof rawScale?.max === 'number' ? rawScale.max : baseScale.max;
  const step = typeof rawScale?.step === 'number' ? rawScale.step : (baseScale.step ?? 5);
  const val =
    typeof rawScale === 'number'
      ? rawScale
      : typeof rawScale?.value === 'number'
        ? rawScale.value
        : baseScale.value;

  return {
    value: clamp(Math.round(val), min, max),
    min,
    max,
    step,
  };
}

export function mergePieMenus(baseMenus = {}, overrideMenus = {}) {
  const merged = { ...baseMenus };
  for (const [menuId, def] of Object.entries(overrideMenus)) {
    merged[menuId] = {
      ...(baseMenus[menuId] ?? {}),
      ...def,
      items: Array.isArray(def?.items) ? def.items : (baseMenus[menuId]?.items ?? []),
    };
  }
  return merged;
}

export function mergeUiConfig(base, override) {
  const safe = override && typeof override === 'object' ? override : {};
  const basePie = base.pieMenu ?? {};
  const safePie = safe.pieMenu && typeof safe.pieMenu === 'object' ? safe.pieMenu : {};

  return {
    ...base,
    ...safe,
    uiScale: normalizeUiScale(safe.uiScale, base.uiScale),
    animations: {
      ...base.animations,
      ...(safe.animations && typeof safe.animations === 'object' ? safe.animations : {}),
    },
    panels: {
      ...base.panels,
      ...(safe.panels && typeof safe.panels === 'object' ? safe.panels : {}),
    },
    settingsPanel: {
      ...base.settingsPanel,
      ...(safe.settingsPanel && typeof safe.settingsPanel === 'object' ? safe.settingsPanel : {}),
    },
    editorPanel: {
      ...base.editorPanel,
      ...(safe.editorPanel && typeof safe.editorPanel === 'object' ? safe.editorPanel : {}),
    },
    viewportGizmo: {
      ...base.viewportGizmo,
      ...(safe.viewportGizmo && typeof safe.viewportGizmo === 'object' ? safe.viewportGizmo : {}),
    },
    pieMenu: {
      ...basePie,
      ...safePie,
      menus: mergePieMenus(basePie.menus, safePie.menus),
    },
    viewportGuides: {
      ...base.viewportGuides,
      ...(safe.viewportGuides && typeof safe.viewportGuides === 'object' ? safe.viewportGuides : {}),
    },
    sceneSave: {
      ...(base.sceneSave ?? {}),
      ...(safe.sceneSave && typeof safe.sceneSave === 'object' ? safe.sceneSave : {}),
    },
    contentBrowser: {
      ...base.contentBrowser,
      ...(safe.contentBrowser && typeof safe.contentBrowser === 'object' ? safe.contentBrowser : {}),
    },
  };
}

/**
 * Resets session-transient panel/tab/guide flags to their default values while keeping
 * persisted user preferences (theme, uiScale, animations, hudHidden, pieMenu).
 */
export function applySessionUiDefaults(uiCfg, defaults = defaultUiSettings) {
  uiCfg.panels = { ...defaults.panels };
  uiCfg.viewportGuides = { ...defaults.viewportGuides };
  uiCfg.contentBrowser = {
    ...uiCfg.contentBrowser,
    hierarchyVisible: Boolean(defaults.contentBrowser?.hierarchyVisible ?? true),
    filtersVisible: Boolean(defaults.contentBrowser?.filtersVisible ?? true),
    activeFilters: [...(defaults.contentBrowser?.activeFilters ?? [])],
  };
  uiCfg.editorPanel = {
    ...uiCfg.editorPanel,
    activeTab: defaults.editorPanel.activeTab,
  };
  uiCfg.viewMode = defaults.viewMode ?? 1;
  return uiCfg;
}
