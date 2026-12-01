import * as THREE from 'three';
import collisionSettings from '@/config/collisionSettings.json';
import { getCollisionShape } from './collisionShapeGenerator.js';

const BP_CFG = collisionSettings.broadphase;
const Q_CFG = collisionSettings.query;
const GEN_CFG = collisionSettings.autoGenerate;

/** One collidable instance: shared CollisionShape + its own transform. */
const _sizeTmp = new THREE.Vector3();

class CollisionBody {
  constructor(shape, matrixWorld, owner) {
    this.shape = shape;
    this.matrixWorld = matrixWorld; // live reference (Mesh / batched proxy matrixWorld)
    this.owner = owner;
    this.inverse = new THREE.Matrix4();
    this.worldBox = new THREE.Box3();
    this.axisScale = new THREE.Vector3(1, 1, 1);
    this.axisDir = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    this.maxScale = 1;
    this.uniform = true;
    this.ignored = false; // true while the body is smaller than `minWorldSize` (re-evaluated on every transform change)
    this.boxes = shape.boxes; // effective local boxes (thin axes thickened in WORLD units, see refresh)
    this.stamp = 0;
  }

  refresh() {
    const m = this.matrixWorld;
    this.inverse.copy(m).invert();
    const e = m.elements;
    for (let i = 0; i < 3; i++) {
      const sx = e[i * 4];
      const sy = e[i * 4 + 1];
      const sz = e[i * 4 + 2];
      const len = Math.hypot(sx, sy, sz) || 1;
      this.axisScale.setComponent(i, len);
      this.axisDir[i].set(sx / len, sy / len, sz / len);
    }
    const sMax = Math.max(this.axisScale.x, this.axisScale.y, this.axisScale.z);
    const sMin = Math.min(this.axisScale.x, this.axisScale.y, this.axisScale.z);
    this.maxScale = sMax;
    this.uniform = sMax - sMin <= 1e-4 * sMax;
    this._applyMinThickness();
    const size = this.worldBox.getSize(_sizeTmp);
    this.ignored = Math.max(size.x, size.y, size.z) < GEN_CFG.minWorldSize;
  }

  /**
   * Flat/thin shapes (Plane, walls) need a probe-able thickness. It is defined in WORLD metres and converted to
   * local units per axis, so scaling a Plane by 100 (or 1 x 100 x 1) never turns it into a 2 m slab.
   */
  _applyMinThickness() {
    const shape = this.shape;
    this.worldBox.copy(shape.bounds).applyMatrix4(this.matrixWorld);
    if (shape.type !== 'boxes') return;

    const minExt = GEN_CFG.minBoxExtent;
    const src = shape.boxes;
    let out = null;
    for (let i = 0; i < src.length; i += 6) {
      for (let a = 0; a < 3; a++) {
        const sc = this.axisScale.getComponent(a);
        const need = minExt / Math.max(sc, 1e-6); // local extent that equals minExt in world units
        const lo = src[i + a];
        const hi = src[i + 3 + a];
        if (hi - lo >= need) continue;
        if (!out) out = new Float32Array(src);
        const mid = (lo + hi) * 0.5;
        out[i + a] = mid - need * 0.5;
        out[i + 3 + a] = mid + need * 0.5;
      }
    }
    this.boxes = out ?? src;
    if (out) this.worldBox.expandByScalar(minExt * 0.5);
  }
}

/**
 * Simplified-collision world: owns auto-generated shapes, a uniform-grid broadphase, and sphere / ray queries.
 * Render meshes are never queried here, so triangle count has no effect on movement collision cost.
 *
 * Debug/view-mode hook: `forEachShape(cb)` + `revision` expose everything a future Collision view mode needs.
 */
export class CollisionWorld {
  constructor({ sceneManager, eventBus = null, batchPool = null }) {
    if (!sceneManager) throw new Error('CollisionWorld requires sceneManager.');
    this.sceneManager = sceneManager;
    this.eventBus = eventBus;
    this.batchPool = batchPool;

    this.bodies = [];
    this._grid = new Map();
    this._globalBodies = [];
    this._structureDirty = true;
    this._transformDirty = true;
    this._stamp = 0;
    this._warmHandle = null;
    this.revision = 0;
    this.stats = { bodies: 0, boxes: 0, spheres: 0, globalBodies: 0, cells: 0 };

    this._tmpV = new THREE.Vector3();
    this._tmpLocal = new THREE.Vector3();
    this._tmpClosest = new THREE.Vector3();
    this._tmpWorld = new THREE.Vector3();
    this._tmpN = new THREE.Vector3();
    this._tmpOrigin = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpBox = new THREE.Box3();

    this._unsubs = [
      this.eventBus?.on?.('scene:changed', () => {
        this.invalidate(true);
        this._scheduleWarmUp();
      }),
      this.eventBus?.on?.('entity:transformUpdated', () => this.invalidate(false)),
    ].filter(Boolean);
  }

  invalidate(structure = true) {
    this._transformDirty = true;
    if (structure) this._structureDirty = true;
  }

  _scheduleWarmUp() {
    if (!GEN_CFG.warmUpOnSceneChange || this._warmHandle !== null) return;
    const run = () => {
      this._warmHandle = null;
      this._ensureBuilt();
    };
    if (typeof requestIdleCallback === 'function') {
      this._warmHandle = requestIdleCallback(run, { timeout: GEN_CFG.warmUpTimeoutMs });
    } else {
      this._warmHandle = setTimeout(run, 50);
    }
  }

  _collectBodies() {
    const bodies = [];

    const push = (geometry, matrixWorld, owner, presetType) => {
      const shape = getCollisionShape(geometry, { presetType });
      if (!shape) return;
      const body = new CollisionBody(shape, matrixWorld, owner);
      body.refresh(); // sets body.ignored for tiny bodies; kept so scaling them up later makes them collide
      bodies.push(body);
    };

    const world = this.sceneManager.worldGroup;
    world.updateMatrixWorld(true);
    world.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || obj.isInstancedMesh || obj.isBatchedMesh) return;
      if (obj.visible === false || obj.userData?.collisionProfile === 'none') return;
      push(obj.geometry, obj.matrixWorld, obj, obj.userData?.entityMeta?.presetType ?? null);
    });

    this.batchPool?.forEachActiveCollider?.(({ geometry, matrixWorld, proxy }) => {
      if (!geometry || proxy?.userData?.collisionProfile === 'none') return;
      push(geometry, matrixWorld, proxy, null);
    });

    return bodies;
  }

  _cellKey(x, y, z) {
    return ((x + 2048) * 4096 + (y + 2048)) * 4096 + (z + 2048);
  }

  _rebuildGrid() {
    this._grid.clear();
    this._globalBodies = [];
    const cell = BP_CFG.cellSize;
    let boxes = 0;
    let spheres = 0;

    for (const body of this.bodies) {
      if (body.ignored) continue;
      boxes += body.shape.boxCount;
      if (body.shape.type === 'sphere') spheres += 1;

      const b = body.worldBox;
      const x0 = Math.floor(b.min.x / cell), x1 = Math.floor(b.max.x / cell);
      const y0 = Math.floor(b.min.y / cell), y1 = Math.floor(b.max.y / cell);
      const z0 = Math.floor(b.min.z / cell), z1 = Math.floor(b.max.z / cell);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);

      if (!Number.isFinite(count) || count > BP_CFG.maxCellsPerBody) {
        this._globalBodies.push(body);
        continue;
      }
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            const key = this._cellKey(x, y, z);
            let list = this._grid.get(key);
            if (!list) this._grid.set(key, (list = []));
            list.push(body);
          }
        }
      }
    }

    this.stats = {
      bodies: this.bodies.reduce((n, b) => n + (b.ignored ? 0 : 1), 0),
      boxes,
      spheres,
      globalBodies: this._globalBodies.length,
      cells: this._grid.size,
    };
  }

  _ensureBuilt() {
    if (!this._structureDirty && !this._transformDirty) return;
    if (this._structureDirty) {
      this.bodies = this._collectBodies();
    } else {
      this.sceneManager.worldGroup.updateMatrixWorld(true);
      for (const body of this.bodies) body.refresh();
    }
    this._structureDirty = false;
    this._transformDirty = false;
    this._rebuildGrid();
    this.revision += 1;
    this.eventBus?.emit?.('collision:rebuilt', { revision: this.revision, stats: { ...this.stats } });
  }

  /** Calls `cb(body)` once for every body whose world AABB overlaps `box`. */
  _queryBox(box, cb) {
    this._stamp += 1;
    const stamp = this._stamp;
    const cell = BP_CFG.cellSize;
    const x0 = Math.floor(box.min.x / cell), x1 = Math.floor(box.max.x / cell);
    const y0 = Math.floor(box.min.y / cell), y1 = Math.floor(box.max.y / cell);
    const z0 = Math.floor(box.min.z / cell), z1 = Math.floor(box.max.z / cell);

    const visit = (body) => {
      if (body.stamp === stamp) return;
      body.stamp = stamp;
      if (body.worldBox.intersectsBox(box)) cb(body);
    };

    for (const body of this._globalBodies) visit(body);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4096) {
      for (const body of this.bodies) visit(body);
      return;
    }
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const list = this._grid.get(this._cellKey(x, y, z));
          if (list) for (const body of list) visit(body);
        }
      }
    }
  }

  /** Pushes `center` out of every nearby collision shape. Returns true if anything was hit. */
  resolveSphere(center, radius) {
    this._ensureBuilt();
    let hit = false;
    const iterations = Math.max(1, Q_CFG.maxResolveIterations);

    for (let it = 0; it < iterations; it++) {
      let pushed = false;
      this._tmpBox.min.set(center.x - radius, center.y - radius, center.z - radius);
      this._tmpBox.max.set(center.x + radius, center.y + radius, center.z + radius);

      this._queryBox(this._tmpBox, (body) => {
        if (this._resolveBody(body, center, radius)) {
          pushed = true;
          hit = true;
        }
      });
      if (!pushed) break;
    }
    return hit;
  }

  _resolveBody(body, center, radius) {
    const shape = body.shape;
    let hit = false;

    if (shape.type === 'sphere') {
      const s = shape.sphere;
      const wc = this._tmpWorld.set(s.x, s.y, s.z).applyMatrix4(body.matrixWorld);
      if (body.uniform) {
        const wr = s.r * body.maxScale;
        const n = this._tmpN.subVectors(center, wc);
        const dist = n.length();
        const sum = wr + radius;
        if (dist >= sum) return false;
        if (dist > Q_CFG.minPushDistance) n.divideScalar(dist);
        else n.set(0, 1, 0);
        center.copy(wc).addScaledVector(n, sum);
        return true;
      }

      // Non-uniform scale -> ellipsoid. Project the centre onto the ellipsoid surface (local space), then push out
      // along the world-space offset so the player keeps `radius` clearance from the real surface.
      const local = this._tmpLocal.copy(center).applyMatrix4(body.inverse);
      const q = this._tmpN.set(local.x - s.x, local.y - s.y, local.z - s.z);
      const qLen = q.length();
      if (qLen <= 1e-9) {
        // exactly at the middle: leave through the thinnest world axis
        let ax = 0;
        for (let a = 1; a < 3; a++) if (body.axisScale.getComponent(a) < body.axisScale.getComponent(ax)) ax = a;
        center.copy(wc).addScaledVector(body.axisDir[ax], s.r * body.axisScale.getComponent(ax) + radius);
        return true;
      }
      const surf = this._tmpClosest.set(
        s.x + (q.x / qLen) * s.r,
        s.y + (q.y / qLen) * s.r,
        s.z + (q.z / qLen) * s.r
      );
      const insideEllipsoid = qLen < s.r;
      surf.applyMatrix4(body.matrixWorld);
      if (insideEllipsoid) {
        // centre is inside the ellipsoid: leave radially, outward from the ellipsoid centre
        const out = this._tmpDir.subVectors(surf, wc).normalize();
        center.copy(surf).addScaledVector(out, radius);
        return true;
      }
      const n = this._tmpN.subVectors(center, surf);
      const dist = n.length();
      if (dist >= radius) return false;
      if (dist > Q_CFG.minPushDistance) n.divideScalar(dist);
      else n.subVectors(surf, wc).normalize();
      center.copy(surf).addScaledVector(n, radius);
      return true;
    }

    const boxes = body.boxes;
    for (let i = 0; i < boxes.length; i += 6) {
      const local = this._tmpLocal.copy(center).applyMatrix4(body.inverse);
      const cx = Math.min(Math.max(local.x, boxes[i]), boxes[i + 3]);
      const cy = Math.min(Math.max(local.y, boxes[i + 1]), boxes[i + 4]);
      const cz = Math.min(Math.max(local.z, boxes[i + 2]), boxes[i + 5]);

      const inside = cx === local.x && cy === local.y && cz === local.z;
      if (!inside) {
        const closest = this._tmpClosest.set(cx, cy, cz).applyMatrix4(body.matrixWorld);
        const n = this._tmpN.subVectors(center, closest);
        const dist = n.length();
        if (dist >= radius) continue;
        if (dist > Q_CFG.minPushDistance) {
          n.divideScalar(dist);
          center.addScaledVector(n, radius - dist);
          hit = true;
          continue;
        }
      }

      // Centre is inside the box: exit through the nearest face (scale-aware).
      let bestAxis = 0;
      let bestSign = 1;
      let bestPen = Infinity;
      for (let a = 0; a < 3; a++) {
        const v = local.getComponent(a);
        const lo = (v - boxes[i + a]) * body.axisScale.getComponent(a);
        const hi = (boxes[i + 3 + a] - v) * body.axisScale.getComponent(a);
        if (lo < bestPen) { bestPen = lo; bestAxis = a; bestSign = -1; }
        if (hi < bestPen) { bestPen = hi; bestAxis = a; bestSign = 1; }
      }
      const surf = this._tmpClosest.copy(local);
      surf.setComponent(bestAxis, bestSign > 0 ? boxes[i + 3 + bestAxis] : boxes[i + bestAxis]);
      surf.applyMatrix4(body.matrixWorld);
      center.copy(surf).addScaledVector(body.axisDir[bestAxis], bestSign * radius);
      hit = true;
    }
    return hit;
  }

  /**
   * Casts a ray against simplified collision. Returns `{ distance, point, body }` or null.
   * Intended for ground probes and movement; use SpatialIndex.raycast for exact picking.
   */
  raycast(origin, direction, maxDistance = Infinity) {
    this._ensureBuilt();
    const far = Number.isFinite(maxDistance) ? maxDistance : 1e5;
    const end = this._tmpV.copy(direction).multiplyScalar(far).add(origin);
    this._tmpBox.min.set(Math.min(origin.x, end.x), Math.min(origin.y, end.y), Math.min(origin.z, end.z));
    this._tmpBox.max.set(Math.max(origin.x, end.x), Math.max(origin.y, end.y), Math.max(origin.z, end.z));

    let best = null;
    let bestT = far;

    this._queryBox(this._tmpBox, (body) => {
      const t = this._rayBody(body, origin, direction, bestT);
      if (t !== null && t <= bestT) {
        bestT = t;
        best = body;
      }
    });

    if (!best) return null;
    return {
      distance: bestT,
      point: new THREE.Vector3().copy(direction).multiplyScalar(bestT).add(origin),
      body: best,
      object: best.owner,
    };
  }

  _rayBody(body, origin, direction, maxT) {
    const shape = body.shape;

    if (shape.type === 'sphere') {
      // Solved in local space (t is shared with world space because d is the transformed unit direction),
      // so uniform, non-uniform and mirrored scales all hit the correct ellipsoid.
      const s = shape.sphere;
      const lo = this._tmpOrigin.copy(origin).applyMatrix4(body.inverse);
      const ld = this._tmpDir.copy(direction).add(origin).applyMatrix4(body.inverse).sub(lo);
      const oc = this._tmpN.set(lo.x - s.x, lo.y - s.y, lo.z - s.z);
      const a = ld.lengthSq();
      if (a < 1e-18) return null;
      const b = oc.dot(ld);
      const c = oc.lengthSq() - s.r * s.r;
      const disc = b * b - a * c;
      if (disc < 0) return null;
      const sq = Math.sqrt(disc);
      let t = (-b - sq) / a;
      if (t < 0) t = (-b + sq) / a;
      return t >= 0 && t <= maxT ? t : null;
    }

    const o = this._tmpOrigin.copy(origin).applyMatrix4(body.inverse);
    const d = this._tmpDir.copy(direction).add(origin).applyMatrix4(body.inverse).sub(o);
    const boxes = body.boxes;
    let bestT = null;

    for (let i = 0; i < boxes.length; i += 6) {
      let t0 = 0;
      let t1 = maxT;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        const oa = o.getComponent(a);
        const da = d.getComponent(a);
        const lo = boxes[i + a];
        const hi = boxes[i + 3 + a];
        if (Math.abs(da) < 1e-12) {
          if (oa < lo || oa > hi) { ok = false; break; }
        } else {
          let ta = (lo - oa) / da;
          let tb = (hi - oa) / da;
          if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
          if (ta > t0) t0 = ta;
          if (tb < t1) t1 = tb;
          if (t0 > t1) { ok = false; break; }
        }
      }
      if (ok && (bestT === null || t0 < bestT)) bestT = t0;
    }
    return bestT;
  }

  /**
   * Debug / Collision view-mode hook. Calls `cb({ type, matrixWorld, min, max, center, radius, body })` for
   * every generated shape piece (box or sphere) in the scene. Nothing here renders anything by itself.
   */
  forEachShape(cb) {
    this._ensureBuilt();
    const min = new THREE.Vector3();
    const max = new THREE.Vector3();
    for (const body of this.bodies) {
      if (body.ignored) continue;
      const shape = body.shape;
      if (shape.type === 'sphere') {
        const s = shape.sphere;
        cb({
          type: 'sphere',
          matrixWorld: body.matrixWorld,
          center: new THREE.Vector3(s.x, s.y, s.z),
          radius: s.r,
          body,
        });
        continue;
      }
      const boxes = body.boxes;
      for (let i = 0; i < boxes.length; i += 6) {
        min.set(boxes[i], boxes[i + 1], boxes[i + 2]);
        max.set(boxes[i + 3], boxes[i + 4], boxes[i + 5]);
        cb({ type: 'box', matrixWorld: body.matrixWorld, min, max, body });
      }
    }
  }

  getStats() {
    this._ensureBuilt();
    return { ...this.stats, revision: this.revision };
  }

  dispose() {
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    if (this._warmHandle !== null) {
      if (typeof cancelIdleCallback === 'function') cancelIdleCallback(this._warmHandle);
      clearTimeout(this._warmHandle);
      this._warmHandle = null;
    }
    this.bodies = [];
    this._grid.clear();
    this._globalBodies = [];
  }
}
