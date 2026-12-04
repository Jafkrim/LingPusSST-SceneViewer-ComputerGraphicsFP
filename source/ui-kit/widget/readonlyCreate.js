import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: shows a value, cannot change it. ui: { type: 'readonly', label }
export const fieldType = 'readonly';

export function readonlyCreate({ label, value }) {
  const text = document.createElement('span');
  text.className   = 'lp-field__value';
  text.textContent = typeof value === 'string' ? value : JSON.stringify(value);
  return fieldBuild({ label, control: text });
}
