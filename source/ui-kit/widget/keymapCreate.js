import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: a map action -> key/mouse chord strings (e.g. 'KeyW', 'AltLeft+KeyN', 'ShiftLeft+Mouse0').
// Accepts either plain codes or '+'-joined modifier chords; empty list unbinds the action.
// ui: { type: 'keymap', label }
export const fieldType = 'keymap';

const CODE = /^[A-Za-z0-9]+(?:\+[A-Za-z0-9]+)*$/;

export function keymapCreate({ label, value, onChange }) {
  let current = { ...value };
  const list  = document.createElement('div');
  list.className = 'lp-keymap';

  for (const action of Object.keys(current)) {
    const input = document.createElement('input');
    input.type  = 'text';
    input.className = 'lp-input';
    input.value = current[action].join(', ');

    input.addEventListener('change', () => {
      const codes = input.value.split(',').map((code) => code.trim()).filter(Boolean);
      if (!codes.every((code) => CODE.test(code))) { input.value = current[action].join(', '); return; }
      current = { ...current, [action]: codes };
      onChange?.(current);
    });
    list.append(fieldBuild({ label: action, control: input }));
  }
  return fieldBuild({ label, control: list });
}
