// Displays "[E] <Prompt>" when the player is looking at an interactive entity.
import { formatKeyCombo } from '../../../shared/naming/keyLabelFormat.js';

export const appModes = ['playing'];
export const index    = 20;

export function activate(ctx) {
  let rootEl = null;
  let keyEl  = null;
  let textEl = null;
  let lastTarget = null;

  const resolveKeyLabel = () => {
    const settings = ctx.service.get('settings');
    const binds    = settings?.handle?.('input')?.get?.('keybinds');
    const codes    = binds?.[ctx.settings.get('actionName')];
    if (Array.isArray(codes) && codes.length) return formatKeyCombo(codes[0]);
    return ctx.settings.get('keyLabel');
  };

  const sync = () => {
    if (!rootEl || !keyEl || !textEl) return;
    const show = Boolean(ctx.settings.get('visible')) && Boolean(lastTarget);
    rootEl.hidden = !show;
    if (show) {
      keyEl.textContent  = resolveKeyLabel();
      textEl.textContent = lastTarget.prompt;
    }
  };

  ctx.on('interaction:focusChanged', ({ target } = {}) => {
    lastTarget = target ?? null;
    sync();
  });

  ctx.on('settings:changed', ({ module }) => {
    if (module === 'input') sync();
  });

  ctx.settings.onChange(sync);
  ctx.scope.add(() => { rootEl = null; keyEl = null; textEl = null; lastTarget = null; });

  return {
    build() {
      const root = document.createElement('div');
      root.className = 'lp-hud-prompt';
      root.hidden = true;

      const key = document.createElement('kbd');
      key.className = 'lp-hud-prompt__key';

      const text = document.createElement('span');
      text.className = 'lp-hud-prompt__text';

      root.append(key, text);
      rootEl = root;
      keyEl  = key;
      textEl = text;
      lastTarget = ctx.service.get('interaction')?.focused?.() ?? null;
      sync();
      return root;
    },
  };
}
