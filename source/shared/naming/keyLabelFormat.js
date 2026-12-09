// Pure chord parsing and human-readable key/mouse shortcut label formatting.
const SPECIAL_LABELS = Object.freeze({
  Space        : 'Space',
  Escape       : 'Esc',
  Backquote    : '`',
  Minus        : '-',
  Equal        : '=',
  BracketLeft  : '[',
  BracketRight : ']',
  Backslash    : '\\',
  Semicolon    : ';',
  Quote        : "'",
  Comma        : ',',
  Period       : '.',
  Slash        : '/',
  Delete       : 'Del',
  Backspace    : 'Backspace',
  Enter        : 'Enter',
  Tab          : 'Tab',
  CapsLock     : 'CapsLock',
  ArrowUp      : '↑',
  ArrowDown    : '↓',
  ArrowLeft    : '←',
  ArrowRight   : '→',
  Mouse0       : 'LMB',
  Mouse1       : 'MMB',
  Mouse2       : 'RMB',
});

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

export function parseCombo(combo) {
  const value = Array.isArray(combo) ? combo[0] : combo;
  const out = { parts: [], modifiers: new Set(), mouseButton: null, keys: [] };
  if (typeof value !== 'string') return out;

  for (const part of value.split('+').map((p) => p.trim()).filter(Boolean)) {
    out.parts.push(part);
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
