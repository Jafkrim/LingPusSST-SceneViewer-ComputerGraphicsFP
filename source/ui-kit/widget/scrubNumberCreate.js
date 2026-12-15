import '../style/widget.css';
import { numberClamp } from '../../shared/math/numberClamp.js';
import { roundToPrecision } from '../../shared/math/numberLerp.js';

// Draggable numeric scrubber + click-to-type input supporting Shift (0.1x), Ctrl (10x), and optional Infinity display.
export function scrubNumberCreate({
  value             = 0,
  step              = 0.1,
  precision         = 2,
  min               = -Infinity,
  max               = Infinity,
  fineMultiplier    = 0.1,
  coarseMultiplier  = 10,
  infinityThreshold = null,
  infinityLabel     = 'Infinity',
  suffix            = '',
  mixed             = false,
  multipleText      = 'Multiple',
  onInput           = null,
  onChange          = null,
} = {}) {
  let current = value;
  let isMixed = mixed;

  const root = document.createElement('div');
  root.className = 'lp-scrub';
  root.dataset.lpInteractive = 'true';

  const display = document.createElement('div');
  display.className = 'lp-scrub__display';

  const input = document.createElement('input');
  input.type      = 'text';
  input.className = 'lp-input lp-scrub__input';
  input.style.display = 'none';

  root.append(display, input);

  const fmt = (v) => {
    if (isMixed) return multipleText;
    if (infinityThreshold !== null && (!Number.isFinite(v) || v >= infinityThreshold)) return infinityLabel;
    return `${roundToPrecision(Number(v) || 0, precision)}${suffix}`;
  };

  function syncText() {
    display.textContent = fmt(current);
    display.classList.toggle('is-mixed', isMixed);
  }
  syncText();

  const applyVal = (next, emitCommit = false) => {
    const clamped = infinityThreshold !== null && (!Number.isFinite(next) || next >= infinityThreshold)
      ? Infinity
      : numberClamp(roundToPrecision(next, precision), min, max);
    current = clamped;
    isMixed = false;
    syncText();
    onInput?.(current);
    if (emitCommit) onChange?.(current);
  };

  let editing = false;
  const openEdit = () => {
    if (editing) return;
    editing = true;
    input.value = isMixed ? '' : (infinityThreshold !== null && !Number.isFinite(current) ? String(infinityThreshold) : String(roundToPrecision(Number(current) || 0, precision)));
    display.style.display = 'none';
    input.style.display   = '';
    input.focus();
    input.select();
  };

  const closeEdit = (commit) => {
    if (!editing) return;
    editing = false;
    input.style.display   = 'none';
    display.style.display = '';
    if (commit) {
      const trimmed = input.value.trim();
      if (infinityThreshold !== null && /^inf(inity)?$/i.test(trimmed)) {
        applyVal(Infinity, true);
        return;
      }
      const parsed = Number.parseFloat(trimmed);
      if (Number.isFinite(parsed)) applyVal(parsed, true);
    }
    syncText();
  };

  input.addEventListener('pointerdown', (e) => e.stopPropagation());
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') closeEdit(true);
    else if (e.key === 'Escape') closeEdit(false);
  });
  input.addEventListener('blur', () => closeEdit(true));

  display.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || editing) return;
    e.preventDefault();
    e.stopPropagation();
    const startX   = e.clientX;
    const startVal = isMixed || !Number.isFinite(current) ? (infinityThreshold ?? 0) : current;
    let moved      = false;

    const move = (ev) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      const mult = ev.shiftKey ? fineMultiplier : (ev.ctrlKey || ev.metaKey ? coarseMultiplier : 1);
      applyVal(startVal + dx * step * mult * 0.25, false);
    };

    const up = () => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', up);
      globalThis.removeEventListener('pointercancel', up);
      if (!moved) openEdit();
      else onChange?.(current);
    };

    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', up);
    globalThis.addEventListener('pointercancel', up);
  });

  return {
    root,
    getValue : () => current,
    setValue(next, { mixed: nextMixed = false } = {}) {
      isMixed = Boolean(nextMixed);
      if (!isMixed && next !== undefined) current = next;
      if (!editing) syncText();
    },
  };
}
