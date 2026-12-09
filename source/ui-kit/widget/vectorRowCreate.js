import '../style/widget.css';
import { scrubNumberCreate } from './scrubNumberCreate.js';

// X/Y/Z inspector row with colored axis chips, 3 numeric scrubbers, optional Uniform scale toggle and reset button.
export function vectorRowCreate({
  label        = 'Vector',
  unit         = '',
  axes         = [
    { index: 0, label: 'X', cssVar: '--lp-axis-x' },
    { index: 1, label: 'Y', cssVar: '--lp-axis-y' },
    { index: 2, label: 'Z', cssVar: '--lp-axis-z' },
  ],
  values       = [0, 0, 0],
  step         = 0.01,
  precision    = 3,
  min          = -Infinity,
  max          = Infinity,
  resetTitle   = 'Reset',
  uniform      = null,
  onUniform    = null,
  onReset      = null,
  onInput      = null,
  onChange     = null,
} = {}) {
  const root = document.createElement('div');
  root.className = 'lp-vecrow';

  const header = document.createElement('div');
  header.className = 'lp-vecrow__head';

  const lbl = document.createElement('span');
  lbl.className   = 'lp-vecrow__label';
  lbl.textContent = unit ? `${label} (${unit})` : label;
  header.append(lbl);

  const actions = document.createElement('div');
  actions.className = 'lp-vecrow__actions';

  let uniformBox = null;
  if (uniform !== null) {
    const wrap = document.createElement('label');
    wrap.className = 'lp-vecrow__uniform';
    uniformBox = document.createElement('input');
    uniformBox.type    = 'checkbox';
    uniformBox.checked = Boolean(uniform.enabled);
    uniformBox.title   = uniform.title ?? 'Uniform scale';
    uniformBox.addEventListener('change', () => onUniform?.(uniformBox.checked));
    const txt = document.createElement('span');
    txt.textContent = uniform.label ?? 'Uniform';
    wrap.append(uniformBox, txt);
    actions.append(wrap);
  }

  if (onReset) {
    const resetBtn = document.createElement('button');
    resetBtn.type        = 'button';
    resetBtn.className   = 'lp-icon-btn';
    resetBtn.textContent = '↺';
    resetBtn.title       = resetTitle;
    resetBtn.addEventListener('click', () => onReset());
    actions.append(resetBtn);
  }
  header.append(actions);

  const cells = document.createElement('div');
  cells.className = 'lp-vecrow__cells';

  const scrubbers = axes.map((ax) => {
    const cell = document.createElement('div');
    cell.className = 'lp-vecrow__cell';

    const chip = document.createElement('span');
    chip.className = 'lp-vecrow__axis';
    chip.textContent = ax.label;
    chip.style.color = `var(${ax.cssVar})`;

    const scrub = scrubNumberCreate({
      value     : values[ax.index] ?? 0,
      step,
      precision,
      min,
      max,
      onInput   : (v) => onInput?.(ax.index, v),
      onChange  : (v) => onChange?.(ax.index, v),
    });

    cell.append(chip, scrub.root);
    cells.append(cell);
    return scrub;
  });

  root.append(header, cells);

  return {
    root,
    setValues(arr, mixedFlags = [false, false, false]) {
      axes.forEach((ax, i) => scrubbers[i].setValue(arr?.[ax.index] ?? 0, { mixed: Boolean(mixedFlags[i]) }));
    },
    setUniform(next) {
      if (uniformBox) uniformBox.checked = Boolean(next);
    },
  };
}
