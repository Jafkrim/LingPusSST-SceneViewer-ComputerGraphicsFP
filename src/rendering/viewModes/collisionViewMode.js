import * as THREE from 'three';
import { readThemeToken, parseColorAlpha } from '@/utils/themeColors.js';
import { BaseViewMode } from './baseViewMode.js';

/**
 * Collision view: draws only the collidable geometry with one cheap flat material (no lighting, no shadows),
 * and hides non-colliding meshes so polygon count / FPS stay low.
 */
const EXCLUDED = new Set(['ViewportGuides', 'TransformGizmoRoot', 'InfiniteFloorGrid', 'OrthoGridXY', 'OrthoGridYZ', 'InfiniteWorldAxes']);
function isHelper(o) {
  for (let n = o; n; n = n.parent) {
    if (EXCLUDED.has(n.name) || /grid|gizmo|axis|axes|guide/i.test(n.name || '') || n.material?.isShaderMaterial || n.userData?.isGizmo || n.userData?.collisionProfile === 'none') return true;
  }
  return false;
}

export class CollisionViewMode extends BaseViewMode {
  constructor() {
    super({ id: 'collision', label: 'Collision' });
    this._material = null;
    this._hidden = [];
    this._lights = [];
    this._scene = null;
    this._prevOverride = null;
  }

  /** Blender-style solid-mode studio shading: soft top-left key light baked into a matcap sphere. */
  _makeMatcap() {
    const size = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(size * 0.36, size * 0.3, size * 0.04, size / 2, size / 2, size * 0.55);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#c8c8c8');
    grad.addColorStop(1, '#4a4a4a');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this._matcap = new THREE.CanvasTexture(cv);
    this._matcap.colorSpace = THREE.SRGBColorSpace;
    return this._matcap;
  }

  activate(ctx) {
    super.activate(ctx);
    const scene = ctx.scene;
    if (!scene) return;
    this._scene = scene;
    this._material = new THREE.MeshMatcapMaterial({
      color: parseColorAlpha(readThemeToken('--viewmode-collision')).css,
      matcap: this._makeMatcap(),
      side: THREE.DoubleSide,
    });
    this._prevOverride = scene.overrideMaterial;
    scene.overrideMaterial = this._material;

    this._hidden = [];
    this._lights = [];
    scene.traverse((o) => {
      if (o.isLight && o.castShadow) {
        this._lights.push(o);
        o.castShadow = false;
      }
      if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && isHelper(o)) {
        this._hidden.push(o);
        o.visible = false;
      }
      if (o.isMesh && o.castShadow) {
        o.userData.__colShadow = true;
        o.castShadow = false;
      }
    });
  }

  // Guides may re-toggle visibility every frame, so hide helpers right around each render.
  beforeRender(ctx) {
    const scene = ctx?.scene ?? this._scene;
    if (!scene) return;
    this._frameHidden = [];
    scene.traverse((o) => {
      if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && isHelper(o)) {
        o.visible = false;
        this._frameHidden.push(o);
      }
    });
  }

  afterRender() {
    for (const o of this._frameHidden ?? []) o.visible = true;
    this._frameHidden = [];
  }

  deactivate(ctx) {
    const scene = this._scene ?? ctx?.scene;
    if (scene) {
      scene.overrideMaterial = this._prevOverride ?? null;
      scene.traverse((o) => {
        if (o.userData?.__colShadow) {
          o.castShadow = true;
          delete o.userData.__colShadow;
        }
      });
    }
    for (const o of this._hidden) o.visible = true;
    for (const l of this._lights) l.castShadow = true;
    this._hidden = [];
    this._lights = [];
    this._material?.dispose();
    this._matcap?.dispose();
    this._matcap = null;
    this._material = null;
    this._scene = null;
    super.deactivate(ctx);
  }
}
