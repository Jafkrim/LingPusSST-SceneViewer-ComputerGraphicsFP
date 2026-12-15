import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';
import { numberClamp } from '../../shared/math/numberClamp.js';
import { roundToPrecision } from '../../shared/math/numberLerp.js';

// Field widget: a number inside min..max, set by dragging the range or typing in the number box. ui: { type: 'slider', min, max, step, label }.
// min and max are required (a slider has no useful default range). Typed values are clamped to min..max and rounded to the step's decimals.
export const fieldType  = 'slider';
export const fieldNeeds = ['min', 'max'];

// Decimal places implied by a step (0.01 -> 2, 1 -> 0), so typed values keep the same precision the range produces.
const stepPrecision = (step) => {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const [, fraction = ''] = String(step).split('.');
  return fraction.length;
};

export function sliderCreate({ label, value, min, max, step, onChange }) {
  const precision = stepPrecision(step);

  const range = document.createElement('input');
  range.type      = 'range';
  range.className = 'lp-input';
  Object.assign(range, { min, max, value, ...(step !== undefined && { step }) });

  const number = document.createElement('input');
  number.type      = 'number';
  number.className = 'lp-input lp-field__number';
  Object.assign(number, { min, max, value, ...(step !== undefined && { step }) });

  const commit = (raw) => {
    const next = numberClamp(roundToPrecision(raw, precision), min, max);
    range.value  = next;
    number.value = next;
    onChange?.(next);
  };

  range.addEventListener('input', () => {
    const next = Number(range.value);
    number.value = next;
    onChange?.(next);
  });

  number.addEventListener('change', () => {
    const parsed = number.valueAsNumber;
    if (Number.isFinite(parsed)) commit(parsed);
    else number.value = range.value;
  });

  return fieldBuild({ label, control: range, extra: number });
}
