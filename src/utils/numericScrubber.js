import toolSettings from '@/config/toolSettings.json';
import { clamp, roundToPrecision } from '@/utils/math.js';

const SCRUBBER_DEFAULTS = toolSettings.numericScrubber;

export { roundToPrecision };

export function attachUeNumericScrubber({
  handleEl,
  inputEl,
  getValue,
  setValue,
  getStep = () => SCRUBBER_DEFAULTS.defaultStep,
  getPrecision = () => SCRUBBER_DEFAULTS.defaultPrecision,
  getMin = () => -Infinity,
  getMax = () => Infinity,
  canDrag = () => true,
  onStart = null,
  onEnd = null,
}) {
  if (!handleEl || !inputEl) return () => {};

  handleEl.style.cursor = 'ew-resize';
  handleEl.style.userSelect = 'none';

  const onPointerDown = (e) => {
    if (e.button !== 0 || !canDrag()) return;
    if (handleEl === inputEl && document.activeElement === inputEl) return;

    e.preventDefault();
    e.stopPropagation();

    const startVal = Number(getValue());
    if (!Number.isFinite(startVal)) return;

    let accumulatedDx = 0;
    let lastClientX = e.clientX;
    let moved = false;
    const context = onStart?.() ?? null;

    handleEl.setPointerCapture?.(e.pointerId);
    try {
      handleEl.requestPointerLock?.();
    } catch {
      // Fallback to standard pointer capture if pointer lock is unavailable
    }

    const onMove = (moveEvt) => {
      const dx =
        document.pointerLockElement === handleEl
          ? moveEvt.movementX
          : moveEvt.clientX - lastClientX;
      lastClientX = moveEvt.clientX;
      if (dx === 0) return;

      moved = true;
      accumulatedDx += dx;

      const baseStep = Number(getStep()) || SCRUBBER_DEFAULTS.defaultStep;
      const precision = Number(getPrecision());
      const mult = moveEvt.shiftKey
        ? SCRUBBER_DEFAULTS.fineMultiplier
        : moveEvt.ctrlKey
          ? SCRUBBER_DEFAULTS.coarseMultiplier
          : 1;
      const rawNext = startVal + accumulatedDx * baseStep * mult;
      const clamped = clamp(rawNext, getMin(), getMax());
      const nextVal = roundToPrecision(clamped, precision);

      setValue(nextVal, context);
    };

    const cleanup = () => {
      if (document.pointerLockElement === handleEl) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore exit errors
        }
      }
      handleEl.releasePointerCapture?.(e.pointerId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      onEnd?.(context);

      // If user clicked directly on an input without dragging, focus it for typing
      if (!moved && handleEl === inputEl) {
        inputEl.focus();
        inputEl.select?.();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  handleEl.addEventListener('pointerdown', onPointerDown);
  return () => handleEl.removeEventListener('pointerdown', onPointerDown);
}
