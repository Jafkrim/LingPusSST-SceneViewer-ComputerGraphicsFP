import defaultKeybinds from '@/config/keybinds.json';
import defaultUiSettings from '@/config/uiSettings.json';
import { formatKeyCombo } from '@/utils/keyLabels.js';

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
]);

export function getTitle(config = defaultUiSettings) {
  return (
    config.settingsPanel?.sections?.keybinds?.title ??
    defaultUiSettings.settingsPanel.sections.keybinds.title
  );
}

export const title = getTitle(defaultUiSettings);

function normalizeSingleBindingMap(rawMap = {}) {
  const out = {};
  for (const [action, val] of Object.entries(rawMap)) {
    if (Array.isArray(val)) {
      const first = val.find((v) => typeof v === 'string' && v.trim().length > 0);
      out[action] = first ? [first.trim()] : [];
    } else if (typeof val === 'string' && val.trim().length > 0) {
      out[action] = [val.trim()];
    } else {
      out[action] = [];
    }
  }
  return out;
}

/** Ordered grouping rules; the first matching prefix wins. */
const GROUP_RULES = Object.freeze([
  { id: 'cameraMode', title: 'Camera › Mode', prefixes: ['camera.mode.'] },
  {
    id: 'cameraMove',
    title: 'Camera › Move',
    prefixes: ['camera.move', 'camera.jump', 'camera.crouch', 'camera.sprint', 'camera.slow'],
  },
  {
    id: 'cameraLook',
    title: 'Camera › Look & Orbit',
    prefixes: ['camera.fly.', 'camera.look', 'camera.orbit.', 'camera.focus'],
  },
  { id: 'cameraLens', title: 'Camera › Lens', prefixes: ['camera.zoom', 'camera.projection.'] },
  { id: 'gizmo', title: 'Gizmo', prefixes: ['gizmo.'] },
  { id: 'view', title: 'View Mode', prefixes: ['view.mode.'] },
  { id: 'scene', title: 'Scene', prefixes: ['scene.'] },
  { id: 'selection', title: 'Selection', prefixes: ['selection.', 'tool.select', 'tool.cancel'] },
  { id: 'tools', title: 'Tools', prefixes: ['tool.'] },
  { id: 'ui', title: 'Interface', prefixes: ['ui.'] },
]);

function resolveGroup(action) {
  for (const rule of GROUP_RULES) {
    if (rule.prefixes.some((prefix) => action.startsWith(prefix))) return rule;
  }
  return { id: 'other', title: 'Other', prefixes: [] };
}

const ACTION_LABEL_OVERRIDES = Object.freeze({
  'gizmo.translate': 'Gizmo › Locate',
});

/** Gizmo mode / space keys must be one plain key so the toolbar badges stay compact. */
const SINGLE_KEY_ACTIONS = new Set([
  'gizmo.none',
  'gizmo.translate',
  'gizmo.rotate',
  'gizmo.scale',
  'gizmo.toggleSpace',
]);
const SINGLE_KEY_CODE =
  /^(Key[A-Z]|Digit\d|Backquote|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;

const MODIFIER_ONLY = /^(Control|Alt|Shift|Meta)(Left|Right)?$/;

/** Gizmo mode keys and fly-camera movement are separated by context (RMB fly), so they may share keys. */
function contextsOverlap(a, b) {
  const isGizmoMode = (id) => SINGLE_KEY_ACTIONS.has(id);
  const isFlyMove = (id) => id.startsWith('camera.move') || id.startsWith('camera.zoom');
  if ((isGizmoMode(a) && isFlyMove(b)) || (isGizmoMode(b) && isFlyMove(a))) return false;
  return true;
}

function formatActionLabel(action) {
  if (ACTION_LABEL_OVERRIDES[action]) return ACTION_LABEL_OVERRIDES[action];
  return String(action)
    .split('.')
    .map((part) =>
      part
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (ch) => ch.toUpperCase())
    )
    .join(' › ');
}

function buildComboFromKeyboardEvent(e) {
  const parts = [];
  if (e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight') {
    parts.push('ControlLeft');
  }
  if (e.altKey && e.code !== 'AltLeft' && e.code !== 'AltRight') {
    parts.push('AltLeft');
  }
  if (e.shiftKey && e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') {
    parts.push('ShiftLeft');
  }
  parts.push(e.code);
  return parts.join('+');
}

export function createSection({ eventBus, config = defaultUiSettings }) {
  const getSectionCfg = (cfg = config) => ({
    ...defaultUiSettings.settingsPanel.sections.keybinds,
    ...(cfg.settingsPanel?.sections?.keybinds ?? {}),
  });

  let sectionCfg = getSectionCfg(config);
  let bindings = normalizeSingleBindingMap(config.keybinds ?? defaultKeybinds);
  let capturingAction = null;
  let captureCleanup = null;

  const buttons = new Map();

  const openGroups = new Set();

  const formatSingleShortcut = (combo) => formatKeyCombo(combo, sectionCfg.unboundLabel);

  /** Every binding button gets the width of the longest label (incl. the capture prompt). */
  const syncButtonWidth = () => {
    const labels = [sectionCfg.capturingLabel, sectionCfg.unboundLabel];
    for (const combo of Object.values(bindings)) labels.push(formatSingleShortcut(combo));
    const maxChars = labels.reduce((max, text) => Math.max(max, String(text ?? '').length), 0);
    listEl.style.setProperty('--keybind-btn-ch', String(maxChars + 2));
  };

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const headerRow = document.createElement('div');
  headerRow.className = 'hud-field__row hud-settings__section-head';

  const heading = document.createElement('div');
  heading.className = 'hud-ed__group-title';
  heading.textContent = sectionCfg.title;

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'hud-panel__control hud-settings__inline-btn';
  resetBtn.textContent = sectionCfg.resetLabel;
  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stopCapture();
    if (!window.confirm(sectionCfg.resetConfirmMessage)) return;
    showStatus('');
    bindings = normalizeSingleBindingMap(defaultKeybinds);
    config.keybinds = structuredClone(bindings);
    render();
    eventBus?.emit?.('settings:keybindsChanged', { keybinds: structuredClone(bindings) });
  });

  headerRow.append(heading, resetBtn);
  el.appendChild(headerRow);

  const listEl = document.createElement('div');
  listEl.className = 'hud-keybinds-list';
  el.appendChild(listEl);

  const statusEl = document.createElement('div');
  statusEl.className = 'hud-keybinds-status';
  statusEl.style.display = 'none';
  el.insertBefore(statusEl, listEl);

  let statusTimer = null;
  function showStatus(message) {
    statusEl.textContent = message;
    statusEl.style.display = message ? '' : 'none';
    clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(() => showStatus(''), 3500);
    }
  }

  /** Returns an error message when `combo` may not be assigned to `action`, else null. */
  function validateCombo(action, combo) {
    if (combo === undefined || combo === null || combo === '') return null;
    if (SINGLE_KEY_ACTIONS.has(action) && !SINGLE_KEY_CODE.test(combo)) {
      return sectionCfg.singleKeyMessage;
    }
    const hasPrimary = combo.split('+').some((part) => !MODIFIER_ONLY.test(part));
    if (!hasPrimary) return null; // modifier-only keys are shared by design (Alt, Shift, Ctrl)
    for (const [other, binding] of Object.entries(bindings)) {
      if (other === action) continue;
      if (!Array.isArray(binding) || binding[0] !== combo) continue;
      if (!contextsOverlap(action, other)) continue;
      return sectionCfg.conflictMessage.replace('{action}', formatActionLabel(other));
    }
    return null;
  }

  function stopCapture() {
    if (captureCleanup) {
      captureCleanup();
      captureCleanup = null;
    }
    capturingAction = null;
  }

  function startCapture(action, btn) {
    stopCapture();
    capturingAction = action;
    btn.textContent = sectionCfg.capturingLabel;
    btn.classList.add('is-capturing');

    const finish = (nextCombo) => {
      const problem = validateCombo(action, nextCombo);
      if (problem) {
        showStatus(problem);
        return;
      }
      stopCapture();
      if (nextCombo !== undefined) {
        bindings[action] = nextCombo ? [nextCombo] : [];
        config.keybinds = structuredClone(bindings);
        eventBus?.emit?.('settings:keybindsChanged', { keybinds: structuredClone(bindings) });
      }
      render();
    };

    const onKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        finish(undefined);
        return;
      }
      if (e.code === 'Backspace' || e.code === 'Delete') {
        finish(null);
        return;
      }
      if (MODIFIER_CODES.has(e.code)) return;

      finish(buildComboFromKeyboardEvent(e));
    };

    const onKeyUp = (e) => {
      if (MODIFIER_CODES.has(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        finish(e.code);
      }
    };

    const onPointerDown = (e) => {
      if (e.target === btn) return;
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        finish(undefined);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const parts = [];
      if (e.ctrlKey) parts.push('ControlLeft');
      if (e.altKey) parts.push('AltLeft');
      if (e.shiftKey) parts.push('ShiftLeft');
      parts.push(`Mouse${e.button}`);
      finish(parts.join('+'));
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('pointerdown', onPointerDown, true);

    captureCleanup = () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      btn.classList.remove('is-capturing');
    };
  }

  function rebuildList() {
    listEl.innerHTML = '';
    buttons.clear();

    const sortedActions = Object.keys(bindings).sort((a, b) =>
      formatActionLabel(a).localeCompare(formatActionLabel(b), undefined, { sensitivity: 'base' })
    );

    const grouped = new Map();
    for (const action of sortedActions) {
      const rule = resolveGroup(action);
      if (!grouped.has(rule.id)) grouped.set(rule.id, { rule, actions: [] });
      grouped.get(rule.id).actions.push(action);
    }
    const orderedGroups = [...GROUP_RULES.map((r) => r.id), 'other']
      .map((id) => grouped.get(id))
      .filter(Boolean);

    syncButtonWidth();

    for (const { rule, actions } of orderedGroups) {
      const groupEl = document.createElement('div');
      groupEl.className = 'hud-keybind-group';

      const headBtn = document.createElement('button');
      headBtn.type = 'button';
      headBtn.className = 'hud-keybind-group__head';
      const caret = document.createElement('span');
      caret.className = 'hud-keybind-group__caret';
      const titleText = document.createElement('span');
      titleText.className = 'hud-keybind-group__title';
      titleText.textContent = rule.title;
      const count = document.createElement('span');
      count.className = 'hud-keybind-group__count';
      count.textContent = String(actions.length);
      headBtn.append(caret, titleText, count);

      const bodyEl = document.createElement('div');
      bodyEl.className = 'hud-keybind-group__body';

      const syncOpen = () => {
        const open = openGroups.has(rule.id);
        caret.textContent = open ? '▾' : '▸';
        bodyEl.style.display = open ? '' : 'none';
        groupEl.classList.toggle('is-open', open);
      };
      headBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (openGroups.has(rule.id)) openGroups.delete(rule.id);
        else openGroups.add(rule.id);
        syncOpen();
      });
      syncOpen();

      groupEl.append(headBtn, bodyEl);
      listEl.appendChild(groupEl);
      appendRows(actions, bodyEl);
    }
  }

  function appendRows(actions, container) {
    for (const action of actions) {
      const row = document.createElement('div');
      row.className = 'hud-ed__check-row hud-keybind-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'hud-keybind-row__label';
      nameEl.textContent = formatActionLabel(action);

      const bindBtn = document.createElement('button');
      bindBtn.type = 'button';
      bindBtn.className = 'hud-panel__control hud-keybind-row__btn';
      bindBtn.textContent = formatSingleShortcut(bindings[action]);
      bindBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (capturingAction === action) {
          stopCapture();
          render();
        } else {
          startCapture(action, bindBtn);
        }
      });

      buttons.set(action, bindBtn);
      row.append(nameEl, bindBtn);
      container.appendChild(row);
    }
  }

  const unsubConfigLoaded = eventBus?.on?.('config:loaded', ({ fileName, data } = {}) => {
    if (fileName === 'keybinds.json' && data && typeof data === 'object') {
      bindings = normalizeSingleBindingMap(data);
      config.keybinds = structuredClone(bindings);
      render();
    }
  });

  const unsubKeybindsChanged = eventBus?.on?.('settings:keybindsChanged', ({ keybinds } = {}) => {
    if (keybinds && typeof keybinds === 'object') {
      bindings = normalizeSingleBindingMap(keybinds);
      config.keybinds = structuredClone(bindings);
      render();
    }
  });

  function render() {
    if (buttons.size !== Object.keys(bindings).length) {
      rebuildList();
      return;
    }
    syncButtonWidth();
    for (const [action, btn] of buttons.entries()) {
      if (capturingAction !== action) {
        btn.textContent = formatSingleShortcut(bindings[action]);
      }
    }
  }

  function applyConfig(nextConfig = {}) {
    sectionCfg = getSectionCfg(nextConfig);
    resetBtn.textContent = sectionCfg.resetLabel;
    if (nextConfig.keybinds && typeof nextConfig.keybinds === 'object') {
      bindings = normalizeSingleBindingMap(nextConfig.keybinds);
      rebuildList();
    } else if (nextConfig && typeof nextConfig === 'object' && nextConfig['camera.moveForward']) {
      bindings = normalizeSingleBindingMap(nextConfig);
      rebuildList();
    } else {
      render();
    }
  }

  function dispose() {
    stopCapture();
    unsubConfigLoaded?.();
    unsubKeybindsChanged?.();
    buttons.clear();
    el.remove();
  }

  rebuildList();

  return {
    el,
    applyConfig,
    render,
    dispose,
  };
}
