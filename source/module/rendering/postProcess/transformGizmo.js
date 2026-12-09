// Dedicated 3D transform gizmo overlay pass rendered on top of the viewport with cleared depth.
import { Scene } from 'three';
import { gizmoMeshCreate } from '../lib/gizmoMesh.js';

export const appModes = ['editing'];
export const index    = 20;

export function activate(ctx, api) {
  const overlayScene = new Scene();
  const gizmo        = gizmoMeshCreate(overlayScene, ctx.settings.all());

  ctx.on('theme:applied', () => gizmo.syncTheme());
  ctx.scope.add(() => gizmo.dispose());

  return {
    id              : 'transformGizmo',
    pickables       : () => gizmo.pickables(),
    setMode         : (m) => gizmo.setMode(m),
    setHighlighted  : (h, a = null) => gizmo.setHighlighted(h, a),
    updateTransform : (opts) => gizmo.updateTransform(opts),
    render() {
      if (!gizmo.root.visible) return;
      const { renderer, camera } = api;
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear  = false;
      renderer.clearDepth();
      renderer.render(overlayScene, camera);
      renderer.autoClear  = prevAutoClear;
    },
  };
}
