import * as THREE from 'three';
import defaultUiSettings from '@/config/uiSettings.json';
import hudSettings from '@/config/hudSettings.json';
import { getUiScale } from '@/ui/panels/shared/domHelpers.js';
import { readThemeToken } from '@/utils/themeColors.js';

const GIZMO_SETTINGS = hudSettings.viewportGizmo;
const AXES = Object.freeze(
  GIZMO_SETTINGS.axes.map((axis) => ({
    id: axis.id,
    label: axis.label,
    vec: new THREE.Vector3(...axis.dir),
    token: axis.token,
  }))
);

export class ViewportGizmoPanel {
  constructor({ eventBus, pawnManager = null, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.pawnManager = pawnManager;
    this.config = config;
    this.visible = Boolean(this.config.panels?.viewportGizmoVisible ?? true);

    this.el = document.createElement('aside');
    this.el.className = 'hud-viewport-gizmo';
    this.el.setAttribute('aria-hidden', 'true');

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hud-viewport-gizmo__canvas';
    this.el.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this._invQuat = new THREE.Quaternion();
    this._tmpVec = new THREE.Vector3();

    this._colors = {};
    this._fontFamily = '';
    this._syncThemeColors();

    this._unsubs = [
      this.eventBus?.on?.('theme:applied', () => this._syncThemeColors()),
    ].filter(Boolean);
  }

  _getGizmoConfig() {
    return {
      ...defaultUiSettings.viewportGizmo,
      ...(this.config.viewportGizmo ?? {}),
    };
  }

  _syncThemeColors() {
    for (const axis of AXES) {
      this._colors[axis.token] = readThemeToken(axis.token);
    }
    this._fontFamily = readThemeToken(GIZMO_SETTINGS.fontToken);
  }

  update() {
    if (!this.visible || !this.ctx) return;

    const cfg = this._getGizmoConfig();
    const scale = getUiScale(this.config);
    const dpr = 1;

    const sizeLogical = Math.round(Number(cfg.sizePx) * scale);
    const targetPx = Math.max(1, sizeLogical);

    if (
      this.canvas.width !== targetPx ||
      this.canvas.height !== targetPx ||
      this._lastSizeLogical !== sizeLogical
    ) {
      this._lastSizeLogical = sizeLogical;
      this.canvas.width = targetPx;
      this.canvas.height = targetPx;
      this.canvas.style.width = `${sizeLogical}px`;
      this.canvas.style.height = `${sizeLogical}px`;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, sizeLogical, sizeLogical);

    const cx = sizeLogical * 0.5;
    const cy = sizeLogical * 0.5;
    const armLen = Number(cfg.armLengthPx) * scale;
    const labelOffset = Number(cfg.labelOffsetPx) * scale;
    const lineW = Number(cfg.lineWidthPx) * scale;

    const camera = this.pawnManager?.camera ?? null;
    if (camera) {
      this._invQuat.copy(camera.quaternion).invert();
    } else {
      this._invQuat.identity();
    }

    const projected = AXES.map((axis) => {
      this._tmpVec.copy(axis.vec).applyQuaternion(this._invQuat);
      return {
        ...axis,
        vz: this._tmpVec.z,
        ex: cx + this._tmpVec.x * armLen,
        ey: cy - this._tmpVec.y * armLen,
        lx: cx + this._tmpVec.x * (armLen + labelOffset),
        ly: cy - this._tmpVec.y * (armLen + labelOffset),
      };
    });

    projected.sort((a, b) => a.vz - b.vz);

    ctx.font = `${GIZMO_SETTINGS.fontWeight} ${Math.round(GIZMO_SETTINGS.fontSizePx * scale)}px ${this._fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';

    for (const axis of projected) {
      const color = this._colors[axis.token];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(axis.ex, axis.ey);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.fillText(axis.label, axis.lx, axis.ly);
    }

    ctx.restore();
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.setVisible(this.visible);
  }

  setVisible(next) {
    this.visible = Boolean(next);
    this.el.style.display = this.visible ? 'block' : 'none';
  }

  toggle() {
    this.setVisible(!this.visible);
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.el.remove();
  }
}
