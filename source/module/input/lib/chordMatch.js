import { getModifierFamily, parseCombo } from '../../../shared/naming/keyLabelFormat.js';

const MODIFIER_GROUPS = Object.freeze([
  { prop: 'ctrlKey',  left: 'ControlLeft', right: 'ControlRight' },
  { prop: 'altKey',   left: 'AltLeft',     right: 'AltRight' },
  { prop: 'shiftKey', left: 'ShiftLeft',   right: 'ShiftRight' },
  { prop: 'metaKey',  left: 'MetaLeft',    right: 'MetaRight' },
]);

const MODIFIER_PAIR_LOOKUP = new Map(
  MODIFIER_GROUPS.flatMap(({ left, right }) => [
    [left,  [left, right]],
    [right, [left, right]],
  ])
);

export function isCodeDown(code, keysDown) {
  if (keysDown.has(code)) return true;
  const pair = MODIFIER_PAIR_LOOKUP.get(code);
  return Boolean(pair && (keysDown.has(pair[0]) || keysDown.has(pair[1])));
}

export function comboMatches(combo, keysDown, exactModifiers = false) {
  const parsed = parseCombo(combo);
  if (parsed.parts.length === 0) return false;

  for (const part of parsed.parts) {
    if (!isCodeDown(part, keysDown)) return false;
  }

  if (!exactModifiers) return true;
  const hasPrimary = parsed.parts.some((part) => !getModifierFamily(part));
  if (!hasPrimary) return true;

  const held = new Set();
  for (const code of keysDown) {
    const family = getModifierFamily(code);
    if (family) held.add(family);
  }
  if (held.size !== parsed.modifiers.size) return false;
  for (const family of parsed.modifiers) {
    if (!held.has(family)) return false;
  }
  return true;
}

export function syncModifiersFromEvent(event, keysDown) {
  if (!event) return;
  for (const { prop, left, right } of MODIFIER_GROUPS) {
    if (event[prop]) {
      if (!keysDown.has(left) && !keysDown.has(right)) {
        keysDown.add(left);
      }
    } else {
      keysDown.delete(left);
      keysDown.delete(right);
    }
  }
}

export function pointerEventMatchesCombo(combo, event, { exact = false } = {}) {
  const parsed = parseCombo(combo);
  if (parsed.modifiers.size === 0 && parsed.mouseButton === null) return false;
  if (parsed.mouseButton !== null && (event.button ?? 0) !== parsed.mouseButton) return false;

  const held = new Set();
  if (event.ctrlKey) held.add('Control');
  if (event.altKey) held.add('Alt');
  if (event.shiftKey) held.add('Shift');
  if (event.metaKey) held.add('Meta');

  for (const mod of parsed.modifiers) {
    if (!held.has(mod)) return false;
  }
  if (exact) {
    for (const mod of held) {
      if (!parsed.modifiers.has(mod)) return false;
    }
  }
  return true;
}
