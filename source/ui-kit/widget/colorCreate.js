import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: a colour as '#rrggbb'. ui: { type: 'color', label }
export const fieldType = 'color';

export function colorCreate({ label, value, onInput, onChange }) {
  const input = document.createElement('input');
  input.type  = 'color';
  input.className = 'lp-input';
  input.value = value;
  input.addEventListener('pointerdown', (e) => e.stopPropagation());
  input.addEventListener('click', (e) => e.stopPropagation());
  if (onInput) input.addEventListener('input', () => onInput(input.value));
  input.addEventListener('change', () => onChange?.(input.value));
  const field = fieldBuild({ label, control: input });
  field.dataset.lpInteractive = 'true';
  return field;
}
