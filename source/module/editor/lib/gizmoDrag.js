// Complete Translate/Rotate/Scale gizmo handle picking & drag state machine.
import { Object3D, Plane, Quaternion, Raycaster, Vector2, Vector3 } from 'three';

const XFORM_CFG = {
  freeRotateSensitivity    : 0.01,
  uniformScaleSensitivity  : 0.008,
  axisScaleFactor          : 1.25,
  minScaleFactor           : 0.01,
  planeDegenerateEpsilonSq : 1e-6,
};

export function gizmoDragCreate({ ctx, api }) {
  const raycaster = new Raycaster();
  const ndc       = new Vector2();
  const camDir    = new Vector3();
  const pivotObj  = new Object3D();
  let mode        = 'none';
  let dragState   = null;
  let consumed    = false;

  const overlay = () => ctx.service.get('rendering')?.overlay('transformGizmo') ?? null;
  const world   = () => ctx.service.get('world');
  const camera  = () => ctx.service.get('camera');
  const editor  = () => ctx.service.get('editor');
  const input   = () => ctx.service.get('input');

  function selectedItems() {
    const w = world();
    return (api.selection.get() ?? [])
      .map((id) => ({ id, object: w?.entity(id)?.object }))
      .filter((item) => item.object && item.object.parent);
  }

  function centroidOf(items) {
    const center = new Vector3();
    const tmp    = new Vector3();
    if (!items.length) return center;
    for (const item of items) {
      item.object.updateWorldMatrix(true, false);
      item.object.getWorldPosition(tmp);
      center.add(tmp);
    }
    return center.divideScalar(items.length);
  }

  function basisOf(primaryObj, space) {
    const quat = new Quaternion();
    if (space === 'local' && primaryObj) primaryObj.getWorldQuaternion(quat);
    return {
      quat,
      X : new Vector3(1, 0, 0).applyQuaternion(quat).normalize(),
      Y : new Vector3(0, 1, 0).applyQuaternion(quat).normalize(),
      Z : new Vector3(0, 0, 1).applyQuaternion(quat).normalize(),
    };
  }

  function buildDragPlane(handle, origin, basis, cam) {
    cam.getWorldDirection(camDir);
    if (mode === 'rotate') {
      return new Plane().setFromNormalAndCoplanarPoint(handle === 'XYZ' ? camDir : basis[handle], origin);
    }
    if (handle === 'XY')  return new Plane().setFromNormalAndCoplanarPoint(basis.Z, origin);
    if (handle === 'YZ')  return new Plane().setFromNormalAndCoplanarPoint(basis.X, origin);
    if (handle === 'XZ')  return new Plane().setFromNormalAndCoplanarPoint(basis.Y, origin);
    if (handle === 'XYZ') return new Plane().setFromNormalAndCoplanarPoint(camDir, origin);

    const axis = basis[handle];
    const side = new Vector3().crossVectors(axis, camDir);
    if (side.lengthSq() < XFORM_CFG.planeDegenerateEpsilonSq) side.crossVectors(axis, new Vector3(0, 1, 0));
    const normal = new Vector3().crossVectors(side, axis).normalize();
    return new Plane().setFromNormalAndCoplanarPoint(normal, origin);
  }

  function pickHandle(ndcX, ndcY) {
    const ov = overlay();
    const c  = camera();
    if (!ov || !c || mode === 'none' || c.isNavigating?.() || !selectedItems().length) return null;
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, c.object);
    const hits = raycaster.intersectObjects(ov.pickables(), false);
    if (!hits.length) return null;
    const center = hits.find((h) => h.object?.userData?.gizmoHandle === 'XYZ');
    return (center ?? hits[0])?.object?.userData?.gizmoHandle ?? null;
  }

  function intersectPlane(ndcX, ndcY, plane) {
    const c = camera();
    if (!c) return null;
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, c.object);
    const out = new Vector3();
    return raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  async function onPointerDown(payload) {
    if (!payload || payload.button !== 0 || payload.overUi || payload.altKey || mode === 'none') return;
    if (editor()?.placement?.active()) return;
    const handle = pickHandle(payload.ndcX, payload.ndcY);
    if (!handle) return;

    consumed = true;
    let items = selectedItems();
    if (!items.length) return;

    const inp = input();
    if (payload.shiftKey || inp?.down('gizmo.duplicate')) {
      const clonedIds = await world().duplicateEntities(items.map((i) => i.id));
      if (clonedIds.length) {
        api.selection.set(clonedIds);
        items = selectedItems();
      }
    }

    const ed     = editor();
    const space  = ed?.space?.get?.() ?? 'global';
    const cam    = camera().object;
    const origin = centroidOf(items);
    const basis  = basisOf(items[items.length - 1].object, space);
    const plane  = buildDragPlane(handle, origin, basis, cam);
    const hit0   = intersectPlane(payload.ndcX, payload.ndcY, plane);
    if (!hit0) return;

    camera().setGizmoDragging(true);
    overlay()?.setHighlighted(handle, handle);

    dragState = {
      handle,
      origin,
      basis,
      plane,
      hitStart     : hit0,
      startClientX : payload.clientX,
      startClientY : payload.clientY,
      items        : items.map(({ id, object }) => {
        const wp = new Vector3();
        object.getWorldPosition(wp);
        return {
          id,
          target           : object,
          startPos         : object.position.clone(),
          startQuat        : object.quaternion.clone(),
          startScale       : object.scale.clone(),
          offsetFromOrigin : wp.sub(origin),
        };
      }),
    };
  }

  function applyTranslate(st, deltaWorld) {
    const ed       = editor();
    const inp      = input();
    const snapSize = ed?.snapGridSize?.() ?? 0;
    const snapOn   = snapSize > 0 && Boolean(inp?.down('gizmo.snapGrid'));
    const move     = new Vector3();

    if (st.handle === 'XYZ') {
      move.copy(deltaWorld);
      if (snapOn) {
        move.set(
          Math.round(move.x / snapSize) * snapSize,
          Math.round(move.y / snapSize) * snapSize,
          Math.round(move.z / snapSize) * snapSize
        );
      }
    } else if (st.handle.length === 2) {
      const a1 = st.basis[st.handle[0]];
      const a2 = st.basis[st.handle[1]];
      move.addScaledVector(a1, deltaWorld.dot(a1)).addScaledVector(a2, deltaWorld.dot(a2));
    } else {
      const ax = st.basis[st.handle];
      move.addScaledVector(ax, deltaWorld.dot(ax));
    }

    if (snapOn && st.handle !== 'XYZ') {
      const snapped = new Vector3();
      const axes = st.handle.length === 2 ? [st.handle[0], st.handle[1]] : [st.handle];
      for (const k of axes) {
        const ax = st.basis[k];
        snapped.addScaledVector(ax, Math.round(move.dot(ax) / snapSize) * snapSize);
      }
      move.copy(snapped);
    }

    for (const item of st.items) item.target.position.copy(item.startPos).add(move);
  }

  function applyRotate(st, hitCurr, payload) {
    const cam = camera().object;
    let rotQuat;
    if (st.handle === 'XYZ') {
      const dx = (payload.clientX - st.startClientX) * XFORM_CFG.freeRotateSensitivity;
      const dy = (payload.clientY - st.startClientY) * XFORM_CFG.freeRotateSensitivity;
      const camRight = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
      const camUp    = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const qx = new Quaternion().setFromAxisAngle(camUp, dx);
      const qy = new Quaternion().setFromAxisAngle(camRight, dy);
      rotQuat = qx.multiply(qy).normalize();
    } else {
      const axis = st.basis[st.handle];
      const v0   = new Vector3().subVectors(st.hitStart, st.origin).normalize();
      const v1   = new Vector3().subVectors(hitCurr, st.origin).normalize();
      const angle = Math.atan2(new Vector3().crossVectors(v0, v1).dot(axis), v0.dot(v1));
      rotQuat = new Quaternion().setFromAxisAngle(axis, angle);
    }

    for (const item of st.items) {
      item.target.quaternion.copy(rotQuat).multiply(item.startQuat).normalize();
      if (st.items.length > 1) {
        const rotatedOffset = item.offsetFromOrigin.clone().applyQuaternion(rotQuat);
        item.target.position.copy(st.origin).add(rotatedOffset);
      }
    }
  }

  function applyScale(st, deltaWorld, payload) {
    const mult = new Vector3(1, 1, 1);
    const minF = XFORM_CFG.minScaleFactor;
    if (st.handle === 'XYZ') {
      const d = ((payload.clientX - st.startClientX) - (payload.clientY - st.startClientY)) * XFORM_CFG.uniformScaleSensitivity;
      mult.setScalar(Math.max(minF, 1 + d));
    } else if (st.handle.length === 2) {
      const a1 = st.basis[st.handle[0]];
      const a2 = st.basis[st.handle[1]];
      const f  = Math.max(minF, 1 + (deltaWorld.dot(a1) + deltaWorld.dot(a2)) * 0.5 * XFORM_CFG.axisScaleFactor);
      mult[st.handle[0].toLowerCase()] = f;
      mult[st.handle[1].toLowerCase()] = f;
    } else {
      const f = Math.max(minF, 1 + deltaWorld.dot(st.basis[st.handle]) * XFORM_CFG.axisScaleFactor);
      mult[st.handle.toLowerCase()] = f;
    }

    if (editor()?.uniformScale?.get?.() && st.handle !== 'XYZ') {
      const maxF   = Math.max(mult.x !== 1 ? mult.x : 0, mult.y !== 1 ? mult.y : 0, mult.z !== 1 ? mult.z : 0);
      const shrink = Math.min(mult.x, mult.y, mult.z);
      mult.setScalar(shrink < 1 ? shrink : (maxF || 1));
    }

    for (const item of st.items) {
      if (item.target.isLight) { item.target.scale.set(1, 1, 1); continue; }
      item.target.scale.copy(item.startScale).multiply(mult);
      if (st.items.length > 1) {
        const invB = st.basis.quat.clone().invert();
        const off  = item.offsetFromOrigin.clone().applyQuaternion(invB).multiply(mult).applyQuaternion(st.basis.quat);
        item.target.position.copy(st.origin).add(off);
      }
    }
  }

  function onPointerMove(payload) {
    if (!dragState) {
      if (payload.overUi) { overlay()?.setHighlighted(null, null); return; }
      overlay()?.setHighlighted(pickHandle(payload.ndcX, payload.ndcY), null);
      return;
    }
    const hitCurr = intersectPlane(payload.ndcX, payload.ndcY, dragState.plane);
    if (!hitCurr) return;
    const delta = new Vector3().subVectors(hitCurr, dragState.hitStart);
    if (mode === 'translate') applyTranslate(dragState, delta);
    else if (mode === 'rotate') applyRotate(dragState, hitCurr, payload);
    else if (mode === 'scale') applyScale(dragState, delta, payload);

    world()?.notifyTransformChanged(dragState.items.map((i) => i.id), { commit: false });
  }

  function finishDrag(commit) {
    if (!dragState) return;
    const ids = dragState.items.map((i) => i.id);
    if (!commit) {
      for (const item of dragState.items) {
        item.target.position.copy(item.startPos);
        item.target.quaternion.copy(item.startQuat);
        item.target.scale.copy(item.startScale);
      }
    }
    dragState = null;
    consumed  = false;
    camera()?.setGizmoDragging(false);
    overlay()?.setHighlighted(null, null);
    world()?.notifyTransformChanged(ids, { commit: Boolean(commit) });
  }

  return {
    setMode(next) {
      if (dragState) finishDrag(false);
      mode = next;
      overlay()?.setMode(next);
    },
    isDragging    : () => Boolean(dragState),
    consumeClick  : () => { const c = consumed; consumed = false; return c; },
    onPointerDown,
    onPointerMove,
    onPointerUp   : () => { if (dragState) finishDrag(true); consumed = false; },
    cancel        : () => finishDrag(false),
    update() {
      const ov = overlay();
      const c  = camera();
      if (!ov || !c) return;
      const items = c.isNavigating?.() ? [] : selectedItems();
      if (!items.length || mode === 'none') {
        ov.updateTransform({ visible: false });
        return;
      }
      const space = editor()?.space?.get?.() ?? 'global';
      if (items.length === 1) {
        items[0].object.updateWorldMatrix(true, false);
        items[0].object.getWorldPosition(pivotObj.position);
        if (space === 'local') items[0].object.getWorldQuaternion(pivotObj.quaternion);
        else pivotObj.quaternion.identity();
      } else {
        pivotObj.position.copy(centroidOf(items));
        if (space === 'local') items[items.length - 1].object.getWorldQuaternion(pivotObj.quaternion);
        else pivotObj.quaternion.identity();
      }
      ov.updateTransform({ position: pivotObj.position, quaternion: pivotObj.quaternion, camera: c.object, visible: true });
    },
  };
}
