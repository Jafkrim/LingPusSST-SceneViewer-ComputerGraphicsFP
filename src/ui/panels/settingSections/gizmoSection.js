import defaultUiSettings from '@/config/uiSettings.json';
import { clamp } from '@/utils/math.js';

export function getTitle(config = defaultUiSettings) {
  return (
    config.settingsPanel?.sections?.gizmo?.title ??
    defaultUiSettings.settingsPanel.sections.gizmo.title
  );
}

export const title = getTitle(defaultUiSettings);

export function createSection({ eventBus, config = defaultUiSettings }) {
  const getSectionCfg = (cfg = config) => ({
    ...defaultUiSettings.settingsPanel.sections.gizmo,
    ...(cfg.settingsPanel?.sections?.gizmo ?? {}),
  });

  let sectionCfg = getSectionCfg(config);
  let snapGridSize = Number(config.gizmo?.snapGridSize ?? defaultUiSettings.gizmo.snapGridSize);

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const heading = document.createElement('div');
  heading.className = 'hud-ed__group-title';
  heading.textContent = sectionCfg.title;
  el.appendChild(heading);

  const row = document.createElement('div');
  row.className = 'hud-field';

  const label = document.createElement('label');
  label.className = 'hud-field__label';

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'hud-vtb__num-input';

  const hint = document.createElement('div');
  hint.className = 'hud-field__hint';

  row.append(label, input, hint);
  el.appendChild(row);

  const syncInput = () => {
    label.textContent = sectionCfg.snapGridLabel;
    hint.textContent = sectionCfg.snapGridHint;
    input.min = String(sectionCfg.snapGridMin);
    input.max = String(sectionCfg.snapGridMax);
    input.step = String(sectionCfg.snapGridStep);
    if (document.activeElement !== input) {
      input.value = String(Number(snapGridSize.toFixed(sectionCfg.snapGridPrecision)));
    }
  };

  const commit = () => {
    const parsed = Number(input.value);
    if (!Number.isFinite(parsed)) {
      syncInput();
      return;
    }
    snapGridSize = clamp(parsed, sectionCfg.snapGridMin, sectionCfg.snapGridMax);
    config.gizmo = { ...(config.gizmo ?? {}), snapGridSize };
    input.value = String(snapGridSize);
    eventBus?.emit?.('settings:gizmoChanged', { snapGridSize });
  };

  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      commit();
      input.blur();
    }
  });

  syncInput();

  function applyConfig(nextConfig = {}) {
    sectionCfg = getSectionCfg(nextConfig);
    snapGridSize = Number(nextConfig.gizmo?.snapGridSize ?? snapGridSize);
    syncInput();
  }

  return {
    el,
    applyConfig,
    render: syncInput,
    dispose() {
      el.remove();
    },
  };
}
