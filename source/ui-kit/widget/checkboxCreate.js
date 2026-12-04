import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: true or false. ui: { type: 'checkbox', label }
export const fieldType = 'checkbox';

export function checkboxCreate({ label, value, onChange }) {
  const input = document.createElement('input');
  input.type    = 'checkbox';
  input.checked = Boolean(value);
  input.addEventListener('change', () => onChange?.(input.checked));
  return fieldBuild({ label, control: input });
}
