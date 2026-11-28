import defaultUiSettings from '@/config/uiSettings.json';

export const title = 'Depth Buffer';

export function createSection({ eventBus, config = defaultUiSettings }) {
  let reversedZ = Boolean(config?.renderPanel?.reversedZ ?? true);

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const heading = document.createElement('div');
  heading.className = 'hud-ed__group-title';
  heading.textContent = title;
  el.appendChild(heading);

  const row = document.createElement('label');
  row.className = 'hud-ed__check-row';

  const nameEl = document.createElement('span');
  nameEl.textContent = 'Reversed-Z Depth Buffer';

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

  eventBus?.on?.('render:reversedZChanged', ({ reversedZ: actual, supported } = {}) => {
    reversedZ = Boolean(actual);
    checkbox.checked = reversedZ;
    if (supported === false) {
      checkbox.disabled = true;
      row.title = 'Not supported by this GPU/browser (Standard-Z fallback active)';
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
      el.remove();
    },
  };
}
