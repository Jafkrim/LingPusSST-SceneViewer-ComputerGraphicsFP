import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: a colour as '#rrggbb'. ui: { type: 'color', label }
export const fieldType = 'color';

export function colorCreate({ label, value, onChange }) {
  const input = document.createElement('input');
  input.type  = 'color';
  input.className = 'lp-input';
  input.value = value;
  input.addEventListener('change', () => onChange?.(input.value));
  return fieldBuild({ label, control: input });
}
