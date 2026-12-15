// Top-center player compass showing cardinal direction and bearing in degrees.
export const appModes = ['playing'];
export const index    = 30;

const RAD2DEG = 180 / Math.PI;
let activeState = null;

function formatBearing(yawRad, cardinals) {
  // Three.js camera looks down -Z at yaw = 0 (North = 0 deg, East = 90 deg).
  const deg = (((-yawRad * RAD2DEG) % 360) + 360) % 360;
  const rounded = Math.round(deg) % 360;
  const step = 360 / Math.max(1, cardinals.length);
  const idx  = Math.round(deg / step) % cardinals.length;
  return { cardinal: cardinals[idx] ?? 'N', degrees: String(rounded).padStart(3, '0') };
}

export function activate(ctx) {
  const state = { rootEl: null, dirEl: null, degEl: null, lastDeg: '' };
  activeState = state;

  const syncVisible = () => {
    if (state.rootEl) state.rootEl.hidden = !ctx.settings.get('visible');
  };

  ctx.settings.onChange(syncVisible);
  ctx.scope.add(() => {
    if (activeState === state) activeState = null;
    state.rootEl = null;
    state.dirEl  = null;
    state.degEl  = null;
  });

  return {
    build() {
      const root = document.createElement('div');
      root.className = 'lp-hud-compass';

      const dir = document.createElement('span');
      dir.className = 'lp-hud-compass__dir';

      const deg = document.createElement('span');
      deg.className = 'lp-hud-compass__deg';

      root.append(dir, deg);
      state.rootEl = root;
      state.dirEl  = dir;
      state.degEl  = deg;
      syncVisible();
      return root;
    },
  };
}

export function update(ctx) {
  if (!activeState?.rootEl || activeState.rootEl.hidden) return;
  const pose = ctx.service.get('camera')?.pose?.get?.();
  if (!pose) return;
  const { cardinal, degrees } = formatBearing(pose.yaw ?? 0, ctx.settings.get('cardinals'));
  if (degrees === activeState.lastDeg) return;
  activeState.lastDeg = degrees;
  activeState.dirEl.textContent = cardinal;
  activeState.degEl.textContent = `${degrees}°`;
}
