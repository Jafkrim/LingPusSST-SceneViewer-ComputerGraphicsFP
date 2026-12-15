import '../style/widget.css';
import { readToken, readTokenColor } from '../style/tokenRead.js';

const AXES = [
  { id: 'right',  negId: 'left',   label: 'X', dir: [1, 0, 0], cssVar: '--lp-axis-x' },
  { id: 'top',    negId: 'bottom', label: 'Y', dir: [0, 1, 0], cssVar: '--lp-axis-y' },
  { id: 'front',  negId: 'back',   label: 'Z', dir: [0, 0, 1], cssVar: '--lp-axis-z' },
];

// 2D interactive orientation triad canvas rendered in the bottom-left viewport corner.
export function axisGizmoCreate({
  sizePx        = 84,
  armLengthPx   = 26,
  labelOffsetPx = 9,
  lineWidthPx   = 2.5,
  fontWeight    = 700,
  fontSizePx    = 12,
  onSnapView    = null,
} = {}) {
  const root = document.createElement('aside');
  root.className = 'lp-axis-gizmo';

  const canvas = document.createElement('canvas');
  canvas.className    = 'lp-axis-gizmo__canvas';
  canvas.width        = sizePx;
  canvas.height       = sizePx;
  canvas.style.width  = `${sizePx}px`;
  canvas.style.height = `${sizePx}px`;
  root.append(canvas);

  const ctx2d = canvas.getContext('2d');
  let colors  = {};
  let fontFam = 'monospace';
  let lastProj = [];

  function syncTheme() {
    colors  = Object.fromEntries(AXES.map((a) => [a.cssVar, readTokenColor(a.cssVar)]));
    fontFam = readToken('--lp-font-mono', 'monospace');
  }
  syncTheme();

  function rotateVecInvQuat(v, q) {
    // Inverse of unit quaternion is its conjugate [-x, -y, -z, w]
    const ix = -q.x, iy = -q.y, iz = -q.z, iw = q.w;
    const vx = v[0], vy = v[1], vz = v[2];
    const tx = iw * vx + iy * vz - iz * vy;
    const ty = iw * vy + iz * vx - ix * vz;
    const tz = iw * vz + ix * vy - iy * vx;
    const tw = -ix * vx - iy * vy - iz * vz;
    return [
      tx * iw + tw * -ix + ty * -iz - tz * -iy,
      ty * iw + tw * -iy + tz * -ix - tx * -iz,
      tz * iw + tw * -iz + tx * -iy - ty * -ix,
    ];
  }

  function update(quaternion) {
    if (!ctx2d || !quaternion) return;
    const cx = sizePx * 0.5;
    const cy = sizePx * 0.5;
    ctx2d.clearRect(0, 0, sizePx, sizePx);

    const projected = AXES.map((ax) => {
      const [rx, ry, rz] = rotateVecInvQuat(ax.dir, quaternion);
      return {
        ...ax,
        vz : rz,
        ex : cx + rx * armLengthPx,
        ey : cy - ry * armLengthPx,
        lx : cx + rx * (armLengthPx + labelOffsetPx),
        ly : cy - ry * (armLengthPx + labelOffsetPx),
      };
    }).sort((a, b) => a.vz - b.vz);

    lastProj = projected;

    ctx2d.font         = `${fontWeight} ${fontSizePx}px ${fontFam}`;
    ctx2d.textAlign    = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.lineCap      = 'round';

    for (const ax of projected) {
      const col = colors[ax.cssVar];
      ctx2d.beginPath();
      ctx2d.moveTo(cx, cy);
      ctx2d.lineTo(ax.ex, ax.ey);
      ctx2d.strokeStyle = col;
      ctx2d.lineWidth   = lineWidthPx;
      ctx2d.stroke();

      ctx2d.fillStyle = col;
      ctx2d.fillText(ax.label, ax.lx, ax.ly);
    }
  }

  canvas.addEventListener('click', (e) => {
    if (!onSnapView || !lastProj.length) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * sizePx;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * sizePx;
    let best = null;
    let bestDist = 16;
    for (const ax of lastProj) {
      const d = Math.hypot(ax.lx - x, ax.ly - y);
      if (d < bestDist) { bestDist = d; best = ax.id; }
    }
    if (best) onSnapView(best);
  });

  return {
    root,
    update,
    syncTheme,
    dispose() { root.remove(); },
  };
}
