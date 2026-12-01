const MODIFIER_ORDER = ['Control', 'Alt', 'Shift', 'Meta'];

const SPECIAL_LABELS = Object.freeze({
  Space: 'Space',
  Escape: 'Esc',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Delete: 'Del',
  Backspace: 'Backspace',
  Enter: 'Enter',
  Tab: 'Tab',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Mouse0: 'LMB',
  Mouse1: 'MMB',
  Mouse2: 'RMB',
});

/** Returns the modifier family (`Control` | `Alt` | `Shift` | `Meta`) of a code, or null. */
export function getModifierFamily(code) {
  const match = /^(Control|Alt|Shift|Meta)(Left|Right)?$/.exec(String(code ?? ''));
  return match ? match[1] : null;
}

export function formatKeyCode(code) {
  const raw = String(code ?? '').trim();
  if (!raw) return '';
  const family = getModifierFamily(raw);
  if (family) return family === 'Control' ? 'Ctrl' : family;
  if (SPECIAL_LABELS[raw]) return SPECIAL_LABELS[raw];
  if (/^Key[A-Z]$/.test(raw)) return raw.slice(3);
  if (/^Digit\d$/.test(raw)) return raw.slice(5);
  if (/^Numpad/.test(raw)) return `Num${raw.slice(6)}`;
  return raw;
}

/** `AltLeft+KeyN` -> `Alt+N`. Accepts a combo string or the first entry of a binding array. */
export function formatKeyCombo(combo, emptyLabel = '') {
  const value = Array.isArray(combo) ? combo[0] : combo;
  if (typeof value !== 'string' || value.trim() === '') return emptyLabel;
  return value
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map(formatKeyCode)
    .join('+');
}

/** Parses a combo into `{ modifiers:Set<string>, mouseButton:number|null, keys:string[] }`. */
export function parseCombo(combo) {
  const value = Array.isArray(combo) ? combo[0] : combo;
  const out = { modifiers: new Set(), mouseButton: null, keys: [] };
  if (typeof value !== 'string') return out;
  for (const part of value.split('+').map((p) => p.trim()).filter(Boolean)) {
    const family = getModifierFamily(part);
    if (family) {
      out.modifiers.add(family);
    } else if (/^Mouse\d$/.test(part)) {
      out.mouseButton = Number(part.slice(5));
    } else {
      out.keys.push(part);
    }
  }
  return out;
}

function eventModifierSet(e) {
  const set = new Set();
  if (e.ctrlKey) set.add('Control');
  if (e.altKey) set.add('Alt');
  if (e.shiftKey) set.add('Shift');
  if (e.metaKey) set.add('Meta');
  return set;
}

/**
 * Tests a DOM pointer/mouse event against a combo such as `ShiftLeft+Mouse0`.
 * `exact` demands that no extra modifiers are held; otherwise extra modifiers are tolerated.
 */
export function eventMatchesPointerCombo(combo, e, { exact = false } = {}) {
  const parsed = parseCombo(combo);
  if (parsed.modifiers.size === 0 && parsed.mouseButton === null) return false;
  if (parsed.mouseButton !== null && (e.button ?? 0) !== parsed.mouseButton) return false;
  const held = eventModifierSet(e);
  for (const mod of parsed.modifiers) {
    if (!held.has(mod)) return false;
  }
  if (exact) {
    for (const mod of MODIFIER_ORDER) {
      if (held.has(mod) && !parsed.modifiers.has(mod)) return false;
    }
  }
  return true;
}
