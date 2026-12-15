import '../style/widget.css';
import { angularDistanceDeg, normalizeAngleDeg } from '../../shared/math/angleDistance.js';
import { numberClamp } from '../../shared/math/numberClamp.js';

// Radial hold-release pie menu positioned around cursor coordinates.
export function pieMenuCreate({
  title          = '',
  items          = [],
  centerX        = 0,
  centerY        = 0,
  radiusPx       = 146,
  verticalFactor = 0.84,
  squirclePower  = 1.42,
  deadzonePx     = 22,
  ringRadiusPx   = 18,
  edgePaddingPx  = 16,
  onSelect       = null,
  onCancel       = null,
} = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'lp-pie';

  const pad = edgePaddingPx + radiusPx + 48;
  const vw  = globalThis.innerWidth || 1280;
  const vh  = globalThis.innerHeight || 720;
  const scale = Number.parseFloat(globalThis.getComputedStyle(document.documentElement).getPropertyValue('--lp-ui-scale')) || 1;
  const cx  = numberClamp(centerX / scale, Math.min(vw / (2 * scale), pad), Math.max(vw / (2 * scale), vw / scale - pad));
  const cy  = numberClamp(centerY / scale, Math.min(vh / (2 * scale), pad), Math.max(vh / (2 * scale), vh / scale - pad));

  const ring = document.createElement('div');
  ring.className = 'lp-pie__ring';
  ring.style.left   = `${cx - ringRadiusPx}px`;
  ring.style.top    = `${cy - ringRadiusPx}px`;
  ring.style.width  = `${ringRadiusPx * 2}px`;
  ring.style.height = `${ringRadiusPx * 2}px`;
  if (title) ring.title = title;
  overlay.append(ring);

  const count = items.length;
  const positioned = items.map((item, idx) => {
    const angleDeg = typeof item.angleDeg === 'number'
      ? item.angleDeg
      : -90 + (360 / Math.max(1, count)) * idx;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx  = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / squirclePower - 1) || cos;
    const sy  = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / squirclePower - 1) || sin;
    const x   = cx + sx * radiusPx;
    const y   = cy + sy * radiusPx * verticalFactor;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lp-pie__slice${item.active ? ' is-toggled' : ''}`;
    btn.textContent = item.label;
    btn.style.left = `${x}px`;
    btn.style.top  = `${y}px`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect?.(item);
    });
    overlay.append(btn);
    return { item, angleDeg: normalizeAngleDeg(angleDeg), btn };
  });

  let hovered = null;

  const updatePointer = (px, py) => {
    const dx = px / scale - cx;
    const dy = py / scale - cy;
    if (Math.hypot(dx, dy) < deadzonePx) {
      hovered = null;
      for (const s of positioned) s.btn.classList.remove('is-hovered');
      return;
    }
    const deg = normalizeAngleDeg((Math.atan2(dy, dx) * 180) / Math.PI);
    let best = null;
    let bestDist = Infinity;
    for (const s of positioned) {
      const d = angularDistanceDeg(deg, s.angleDeg);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    hovered = best?.item ?? null;
    for (const s of positioned) s.btn.classList.toggle('is-hovered', s.item === hovered);
  };

  const onMove = (e) => updatePointer(e.clientX, e.clientY);
  const onDown = (e) => {
    if (e.button === 2) { e.preventDefault(); onCancel?.(); }
  };
  const onOverlayClick = () => onCancel?.();

  overlay.addEventListener('pointermove', onMove);
  overlay.addEventListener('pointerdown', onDown);
  overlay.addEventListener('click', onOverlayClick);

  return {
    root        : overlay,
    getHovered  : () => hovered,
    dispose() {
      overlay.removeEventListener('pointermove', onMove);
      overlay.removeEventListener('pointerdown', onDown);
      overlay.removeEventListener('click', onOverlayClick);
      overlay.remove();
    },
  };
}
