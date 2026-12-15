// Collision view mode: Blender-style studio matcap on scene meshes, hiding guides/helpers and shadows cleanly.
import { CanvasTexture, DoubleSide, MeshMatcapMaterial, SRGBColorSpace } from 'three';
import { readTokenColor } from '../../../ui-kit/style/tokenRead.js';
import { materialSwapCreate } from '../lib/sceneOverride.js';

export const index = 6;

function makeMatcap(size, stops) {
  const cv   = document.createElement('canvas');
  cv.width   = cv.height = size;
  const g    = cv.getContext('2d');
  const grad = g.createRadialGradient(size * 0.36, size * 0.3, size * 0.04, size / 2, size / 2, size * 0.55);
  for (const [offset, stopColor] of stops) grad.addColorStop(offset, stopColor);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function isEditorHelper(obj) {
  for (let n = obj; n; n = n.parent) {
    if (n.userData?.isViewportGuide || n.userData?.isGizmo) return true;
  }
  return false;
}

export function activate(ctx) {
  const swap      = materialSwapCreate();
  const matcapTex = makeMatcap(ctx.settings.get('matcapSize'), ctx.settings.get('matcapStops'));
  const material  = new MeshMatcapMaterial({
    color  : readTokenColor('--lp-viewmode-collision'),
    matcap : matcapTex,
    side   : DoubleSide,
  });

  ctx.on('theme:applied', () => material.color.set(readTokenColor('--lp-viewmode-collision')));

  let frameHidden  = [];
  let frameLights  = [];
  let frameShadows = [];

  const restore = () => {
    swap.restore();
    for (const o of frameHidden)  o.visible = true;
    for (const l of frameLights)  l.castShadow = true;
    for (const m of frameShadows) m.castShadow = true;
    frameHidden = frameLights = frameShadows = [];
  };

  ctx.scope.add(() => {
    restore();
    material.dispose();
    matcapTex.dispose();
  });

  return {
    id : 'collision',
    beforeRender({ scene: s }) {
      if (!s) return;
      frameHidden = []; frameLights = []; frameShadows = [];
      swap.apply(s, () => material);
      s.traverse((o) => {
        if (o.isLight && o.castShadow) { frameLights.push(o); o.castShadow = false; }
        if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && isEditorHelper(o)) {
          frameHidden.push(o); o.visible = false;
        }
        if ((o.isMesh || o.isBatchedMesh) && o.castShadow) {
          frameShadows.push(o); o.castShadow = false;
        }
      });
    },
    afterRender : restore,
  };
}
