import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: a typed number. A value that is not a number, or is outside min..max, is put back to the last good one.
// ui: { type: 'number', min, max, step, label }
export const fieldType = 'number';

export function numberCreate({ label, value, min, max, step, onChange }) {
  const input = document.createElement('input');
  input.type  = 'number';
  input.className = 'lp-input';
  if (min !== undefined)  input.min  = min;
  if (max !== undefined)  input.max  = max;
  if (step !== undefined) input.step = step;
  input.value = value;

  let good = value;
  input.addEventListener('change', () => {
    const next = input.value.trim() === '' ? NaN : Number(input.value);
    const fits = Number.isFinite(next) && (min === undefined || next >= min) && (max === undefined || next <= max);
    if (!fits) { input.value = good; return; }
    good = next;
    onChange?.(next);
  });
  return fieldBuild({ label, control: input });
}
