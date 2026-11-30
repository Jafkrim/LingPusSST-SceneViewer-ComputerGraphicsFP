import defaultUiSettings from '@/config/uiSettings.json';
import hudSettings from '@/config/hudSettings.json';

const DB_CFG = hudSettings.renderSections.depthBuffer;

export const title = DB_CFG.title;

export function createSection({ eventBus, config = defaultUiSettings }) {
  let reversedZ = Boolean(config?.renderPanel?.reversedZ ?? defaultUiSettings.renderPanel.reversedZ);

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const heading = document.createElement('div');
  heading.className = 'hud-ed__group-title';
  heading.textContent = title;
  el.appendChild(heading);

  const row = document.createElement('label');
  row.className = 'hud-ed__check-row';

  const nameEl = document.createElement('span');
  nameEl.textContent = DB_CFG.label;

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = reversedZ;

  const emitChange = () => {
    eventBus?.emit?.('settings:graphicsChanged', { reversedZ });
  };

  checkbox.addEventListener('change', () => {
    reversedZ = checkbox.checked;
    emitChange();
  });

  row.append(nameEl, checkbox);
  el.appendChild(row);

  const unsubReversedZ = eventBus?.on?.('render:reversedZChanged', ({ reversedZ: actual, supported } = {}) => {
    reversedZ = Boolean(actual);
    checkbox.checked = reversedZ;
    if (supported === false) {
      checkbox.disabled = true;
      row.title = DB_CFG.unsupportedTitle;
    }
  });

  queueMicrotask(emitChange);

  return {
    el,
    render() {
      checkbox.checked = reversedZ;
    },
    applyConfig(nextConfig = {}) {
      if (typeof nextConfig?.renderPanel?.reversedZ === 'boolean') {
        reversedZ = nextConfig.renderPanel.reversedZ;
        checkbox.checked = reversedZ;
        emitChange();
      }
    },
    dispose() {
      unsubReversedZ?.();
      el.remove();
    },
  };
}
