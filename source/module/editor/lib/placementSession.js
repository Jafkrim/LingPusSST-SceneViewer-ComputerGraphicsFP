// Viewport drag-and-drop placement controller for Content Browser assets and Toolbar preset lights/shapes.
import { Raycaster, Vector2 } from 'three';

export function placementSessionCreate({ ctx, getSettings }) {
  const raycaster = new Raycaster();
  const ndc       = new Vector2();
  let drag        = null;
  let opToken     = 0;

  const world   = () => ctx.service.get('world');
  const camera  = () => ctx.service.get('camera');
  const editor  = () => ctx.service.get('editor');

  function canvasNdc(clientX, clientY) {
    const canvas = ctx.service.get('rendering')?.renderer?.domElement;
    if (!canvas) return { inside: false, ndcX: 0, ndcY: 0 };
    const rect   = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { inside: false, ndcX: 0, ndcY: 0 };
    const inside = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    return {
      inside,
      ndcX : ((clientX - rect.left) / rect.width) * 2 - 1,
      ndcY : -((clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  async function ensureSpawned(session) {
    if (session.entityId || session.spawning) return;
    session.spawning = true;
    try {
      const w = world();
      let spawned = null;
      if (session.spec.kind === 'preset') {
        spawned = await w.spawnPreset(session.spec.presetKind, session.spec.presetType, { label: session.spec.label });
      } else {
        spawned = await w.spawnAsset(session.spec.logicalPath);
      }
      if (!drag || drag.token !== session.token) {
        if (spawned?.data?.id) w.removeEntity(spawned.data.id);
        return;
      }
      if (!spawned) return;
      session.entityId      = spawned.data.id;
      session.bottomOffsetY = w.computeBottomOffsetY(session.entityId, spawned.object.position.y);
      editor()?.selection?.set([session.entityId]);
      if (session.lastClient) updateAtClient(session.lastClient.x, session.lastClient.y);
    } catch (err) {
      ctx.log.warn(`placement failed: ${err.message}`);
      if (drag?.token === session.token) cancel();
    } finally {
      session.spawning = false;
    }
  }

  function updateAtClient(clientX, clientY) {
    if (!drag) return;
    drag.lastClient = { x: clientX, y: clientY };
    const { inside, ndcX, ndcY } = canvasNdc(clientX, clientY);
    drag.inside = inside;

    const w   = world();
    const obj = drag.entityId ? w.entity(drag.entityId)?.object : null;
    if (!inside) {
      if (obj) obj.visible = false;
      return;
    }
    if (!drag.entityId) {
      ensureSpawned(drag);
      return;
    }
    if (!obj) return;
    obj.visible = true;

    const cfg = getSettings();
    const cam = camera()?.object;
    if (!cam) return;
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, cam);
    raycaster.firstHitOnly = true;

    let point = null;
    if (cfg.snapToSurface && !obj.isLight) {
      point = w.surfaceSnap({
        raycaster,
        ignoreIds     : [drag.entityId],
        snapToVertex  : cfg.snapToNearestVertex,
        vertexRadius  : cfg.vertexSnapRadius,
        bottomOffsetY : drag.bottomOffsetY,
        firstHitOnly  : true,
      });
    }
    if (!point) {
      point = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, cfg.defaultDropDistance);
    }
    obj.position.copy(point);
    w.notifyTransformChanged([drag.entityId], { commit: false });
  }

  function start(spec, clientX, clientY) {
    cancel();
    editor()?.selection?.set([]);
    const c = camera();
    if (c && c.mode !== 'surveyor') c.setMode('surveyor');
    const token = ++opToken;
    drag = { token, spec, entityId: null, spawning: false, bottomOffsetY: 0, inside: false, lastClient: null };
    if (typeof clientX === 'number' && typeof clientY === 'number') updateAtClient(clientX, clientY);
  }

  function move(clientX, clientY) {
    if (!drag) return;
    if (typeof clientX === 'number' && typeof clientY === 'number') updateAtClient(clientX, clientY);
  }

  function end({ clientX, clientY, cancelled } = {}) {
    const cur = drag;
    if (!cur) return;
    if (!cancelled && typeof clientX === 'number' && typeof clientY === 'number') updateAtClient(clientX, clientY);
    const placedId = !cancelled && cur.inside ? cur.entityId : null;
    if (!placedId && cur.entityId) {
      world()?.removeEntity(cur.entityId);
      editor()?.selection?.set([]);
    }
    opToken += 1;
    drag = null;
    if (placedId) {
      const obj = world()?.entity(placedId)?.object;
      if (obj) obj.visible = true;
      world()?.notifyTransformChanged([placedId], { commit: true });
      editor()?.selection?.set([placedId]);
    }
  }

  function cancel() {
    const cur = drag;
    opToken += 1;
    drag = null;
    if (cur?.entityId) {
      world()?.removeEntity(cur.entityId);
      editor()?.selection?.set([]);
    }
  }

  return {
    active : () => Boolean(drag),
    start,
    move,
    end,
    cancel,
  };
}
