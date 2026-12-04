import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: a number inside min..max. ui: { type: 'slider', min, max, step, label }. min and max are required (a slider has no useful default range).
export const fieldType  = 'slider';
export const fieldNeeds = ['min', 'max'];

export function sliderCreate({ label, value, min, max, step, onChange }) {
  const input = document.createElement('input');
  input.type  = 'range';
  input.className = 'lp-input';
  Object.assign(input, { min, max, value, ...(step !== undefined && { step }) });

  const shown = document.createElement('span');
  shown.className   = 'lp-field__value';
  shown.textContent = String(value);

  input.addEventListener('input', () => {
    const next = Number(input.value);
    shown.textContent = String(next);
    onChange?.(next);
  });
  return fieldBuild({ label, control: input, extra: shown });
}
