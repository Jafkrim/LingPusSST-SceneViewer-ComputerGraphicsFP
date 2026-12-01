import renderSettings from '@/config/renderSettings.json';
import hudSettings from '@/config/hudSettings.json';

const DB_CFG = hudSettings.renderSections.depthBuffer;

export const title = DB_CFG.title;

export function createSection({ eventBus }) {
  let reversedZ = Boolean(renderSettings.renderer.reversedZ);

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

  const noteEl = document.createElement('div');
  noteEl.className = 'hud-field__hint';
  noteEl.style.display = 'none';
  noteEl.textContent = DB_CFG.restartHint;

  const emitChange = () => {
    eventBus?.emit?.('settings:graphicsChanged', { reversedZ });
  };

  checkbox.addEventListener('change', () => {
    reversedZ = checkbox.checked;
    emitChange();
  });

  row.append(nameEl, checkbox);
  el.append(row, noteEl);

  const unsubReversedZ = eventBus?.on?.(
    'render:reversedZChanged',
    ({ requested, supported, pendingRestart } = {}) => {
      reversedZ = Boolean(requested);
      checkbox.checked = reversedZ;
      noteEl.style.display = pendingRestart ? '' : 'none';
      if (supported === false) {
        checkbox.disabled = true;
        row.title = DB_CFG.unsupportedTitle;
      }
    }
  );

  return {
    el,
    render() {
      checkbox.checked = reversedZ;
    },
    applyConfig() {},
    dispose() {
      unsubReversedZ?.();
      el.remove();
    },
  };
}
