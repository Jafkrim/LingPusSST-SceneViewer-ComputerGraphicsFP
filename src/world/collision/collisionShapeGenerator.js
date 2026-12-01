import * as THREE from 'three';
import collisionSettings from '@/config/collisionSettings.json';

const GEN_CFG = collisionSettings.autoGenerate;

/**
 * Auto-generated "simple collision" (Unreal-style) for a BufferGeometry.
 *
 * Instead of testing against every render triangle, each unique geometry is converted once into a small
 * set of local-space boxes (or one sphere for sphere presets). Many instances share the same CollisionShape.
 *
 * Algorithm (box decomposition):
 *   1. Voxelise the triangle surface into a coarse grid (resolution adapts until the box budget is met).
 *   2. Track a *tight* AABB per voxel (triangle AABB ∩ voxel) so floors/walls keep their true height/thickness.
 *   3. Greedily merge occupied voxels into larger boxes.
 *   4. Fallback to the single bounding box if the budget cannot be met.
 *
 * Surface voxelisation (not solid fill) keeps interiors walkable: rooms stay hollow, walls become boxes.
 */
export class CollisionShape {
  constructor({ type, boxes = null, sphere = null, bounds, source }) {
    this.type = type; // 'boxes' | 'sphere'
    this.boxes = boxes; // Float32Array [minX, minY, minZ, maxX, maxY, maxZ] * n
    this.sphere = sphere; // { x, y, z, r } in local space
    this.bounds = bounds; // THREE.Box3 (local)
    this.source = source; // 'voxel' | 'aabb' | 'preset'
    this.revision = 0;
  }

  get boxCount() {
    return this.boxes ? this.boxes.length / 6 : 0;
  }
}

const _cache = new WeakMap();

export function getCollisionShape(geometry, { presetType = null } = {}) {
  if (!geometry) return null;
  const cacheKey = geometry;
  const cached = _cache.get(cacheKey);
  if (cached !== undefined) return cached;
  const shape = generateCollisionShape(geometry, { presetType });
  _cache.set(cacheKey, shape);
  return shape;
}

export function invalidateCollisionShape(geometry) {
  if (geometry) _cache.delete(geometry);
}

export function generateCollisionShape(geometry, { presetType = null } = {}) {
  const pos = geometry.attributes?.position;
  if (!pos || pos.count === 0) return null;

  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bounds = geometry.boundingBox.clone();
  if (bounds.isEmpty()) return null;

  if (GEN_CFG.primitiveFromPreset && presetType === 'sphere') {
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    return new CollisionShape({
      type: 'sphere',
      sphere: { x: center.x, y: center.y, z: center.z, r: Math.max(size.x, size.y, size.z) * 0.5 },
      bounds,
      source: 'preset',
    });
  }

  const boxes = voxelDecompose(geometry, bounds) ?? singleBox(bounds);
  return new CollisionShape({
    type: 'boxes',
    boxes, // NOT inflated here: minimum thickness is applied in WORLD units per body (see collisionWorld)
    bounds,
    source: boxes.length / 6 === 1 ? 'aabb' : 'voxel',
  });
}

function singleBox(bounds) {
  return new Float32Array([
    bounds.min.x, bounds.min.y, bounds.min.z,
    bounds.max.x, bounds.max.y, bounds.max.z,
  ]);
}

function voxelDecompose(geometry, bounds) {
  const size = bounds.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim <= 0) return null;

  let reducible = null;
  for (const res of GEN_CFG.resolutionSteps) {
    const result = voxelise(geometry, bounds, size, maxDim, res);
    if (!result) continue;
    const n = result.length / 6;
    if (n <= GEN_CFG.maxBoxesPerShape) return result;
    // Remember the finest result that is still cheap enough to reduce.
    if (!reducible && n <= GEN_CFG.reduceInputMax) reducible = result;
  }
  // Over budget at every resolution: merge the cheapest pairs instead of one giant AABB that would fill empty space.
  return reducible ? reduceBoxes(reducible, GEN_CFG.maxBoxesPerShape) : null;
}

/** Repeatedly merges the pair of boxes whose union wastes the least extra volume until `target` boxes remain. */
function reduceBoxes(flat, target) {
  const boxes = [];
  for (let i = 0; i < flat.length; i += 6) boxes.push(Array.from(flat.subarray(i, i + 6)));
  const vol = (b) => Math.max(b[3] - b[0], 1e-6) * Math.max(b[4] - b[1], 1e-6) * Math.max(b[5] - b[2], 1e-6);
  const union = (a, b) => [
    Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]),
    Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5]),
  ];
  while (boxes.length > target) {
    let bi = 0;
    let bj = 1;
    let best = Infinity;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const waste = vol(union(boxes[i], boxes[j])) - vol(boxes[i]) - vol(boxes[j]);
        if (waste < best) { best = waste; bi = i; bj = j; }
      }
    }
    boxes[bi] = union(boxes[bi], boxes[bj]);
    boxes.splice(bj, 1);
  }
  return new Float32Array(boxes.flat());
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

function voxelise(geometry, bounds, size, maxDim, res) {
  const voxel = maxDim / res;
  const nx = Math.max(1, Math.min(res, Math.round(size.x / voxel)));
  const ny = Math.max(1, Math.min(res, Math.round(size.y / voxel)));
  const nz = Math.max(1, Math.min(res, Math.round(size.z / voxel)));
  // A flat axis (size 0, e.g. a Plane) would give a 0-sized cell and NaN indices; use a unit cell there instead.
  const cs = [size.x / nx, size.y / ny, size.z / nz].map((v) => (v > 1e-9 ? v : 1));
  const min = bounds.min;
  const total = nx * ny * nz;

  const occupied = new Uint8Array(total);
  // tight[i*6..] = min xyz, max xyz of geometry inside the cell
  const tight = new Float32Array(total * 6);
  for (let i = 0; i < total; i++) {
    tight[i * 6] = tight[i * 6 + 1] = tight[i * 6 + 2] = Infinity;
    tight[i * 6 + 3] = tight[i * 6 + 4] = tight[i * 6 + 5] = -Infinity;
  }

  const pos = geometry.attributes.position;
  const index = geometry.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const dims = [nx, ny, nz];
  const idxOf = (x, y, z) => x + nx * (y + ny * z);

  const tmin = [0, 0, 0];
  const tmax = [0, 0, 0];
  const lo = [0, 0, 0];
  const hi = [0, 0, 0];
  const center = [0, 0, 0];
  const half = [cs[0] * 0.5, cs[1] * 0.5, cs[2] * 0.5];

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    _a.fromBufferAttribute(pos, i0);
    _b.fromBufferAttribute(pos, i1);
    _c.fromBufferAttribute(pos, i2);

    tmin[0] = Math.min(_a.x, _b.x, _c.x); tmax[0] = Math.max(_a.x, _b.x, _c.x);
    tmin[1] = Math.min(_a.y, _b.y, _c.y); tmax[1] = Math.max(_a.y, _b.y, _c.y);
    tmin[2] = Math.min(_a.z, _b.z, _c.z); tmax[2] = Math.max(_a.z, _b.z, _c.z);

    for (let k = 0; k < 3; k++) {
      lo[k] = Math.max(0, Math.min(dims[k] - 1, Math.floor((tmin[k] - min.getComponent(k)) / cs[k])));
      hi[k] = Math.max(0, Math.min(dims[k] - 1, Math.floor((tmax[k] - min.getComponent(k)) / cs[k])));
    }
    const single = lo[0] === hi[0] && lo[1] === hi[1] && lo[2] === hi[2];

    for (let z = lo[2]; z <= hi[2]; z++) {
      for (let y = lo[1]; y <= hi[1]; y++) {
        for (let x = lo[0]; x <= hi[0]; x++) {
          center[0] = min.x + (x + 0.5) * cs[0];
          center[1] = min.y + (y + 0.5) * cs[1];
          center[2] = min.z + (z + 0.5) * cs[2];
          if (!single && !triBoxOverlap(center, half, _a, _b, _c)) continue;

          const ci = idxOf(x, y, z);
          occupied[ci] = 1;
          const o = ci * 6;
          // triangle AABB clipped to the cell → tight bounds
          for (let k = 0; k < 3; k++) {
            const cmin = center[k] - half[k];
            const cmax = center[k] + half[k];
            const a = Math.max(tmin[k], cmin);
            const b = Math.min(tmax[k], cmax);
            if (a < tight[o + k]) tight[o + k] = a;
            if (b > tight[o + 3 + k]) tight[o + 3 + k] = b;
          }
        }
      }
    }
  }

  // Greedy merge of occupied cells into boxes.
  const visited = new Uint8Array(total);
  const out = [];
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const start = idxOf(x, y, z);
        if (!occupied[start] || visited[start]) continue;

        let ex = x;
        while (ex + 1 < nx && occupied[idxOf(ex + 1, y, z)] && !visited[idxOf(ex + 1, y, z)]) ex++;

        let ey = y;
        grow: while (ey + 1 < ny) {
          for (let xx = x; xx <= ex; xx++) {
            const i = idxOf(xx, ey + 1, z);
            if (!occupied[i] || visited[i]) break grow;
          }
          ey++;
        }

        let ez = z;
        growZ: while (ez + 1 < nz) {
          for (let yy = y; yy <= ey; yy++) {
            for (let xx = x; xx <= ex; xx++) {
              const i = idxOf(xx, yy, ez + 1);
              if (!occupied[i] || visited[i]) break growZ;
            }
          }
          ez++;
        }

        let bx0 = Infinity, by0 = Infinity, bz0 = Infinity;
        let bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity;
        for (let zz = z; zz <= ez; zz++) {
          for (let yy = y; yy <= ey; yy++) {
            for (let xx = x; xx <= ex; xx++) {
              const i = idxOf(xx, yy, zz);
              visited[i] = 1;
              const o = i * 6;
              if (tight[o] < bx0) bx0 = tight[o];
              if (tight[o + 1] < by0) by0 = tight[o + 1];
              if (tight[o + 2] < bz0) bz0 = tight[o + 2];
              if (tight[o + 3] > bx1) bx1 = tight[o + 3];
              if (tight[o + 4] > by1) by1 = tight[o + 4];
              if (tight[o + 5] > bz1) bz1 = tight[o + 5];
            }
          }
        }
        out.push(bx0, by0, bz0, bx1, by1, bz1);
      }
    }
  }

  return out.length > 0 ? new Float32Array(out) : null;
}

/** Akenine-Möller triangle / AABB separating-axis test. `c` = box centre, `h` = half extents. */
const _v0 = [0, 0, 0];
const _v1 = [0, 0, 0];
const _v2 = [0, 0, 0];
const _e = [0, 0, 0];

function triBoxOverlap(c, h, a, b, d) {
  _v0[0] = a.x - c[0]; _v0[1] = a.y - c[1]; _v0[2] = a.z - c[2];
  _v1[0] = b.x - c[0]; _v1[1] = b.y - c[1]; _v1[2] = b.z - c[2];
  _v2[0] = d.x - c[0]; _v2[1] = d.y - c[1]; _v2[2] = d.z - c[2];

  const edges = [
    [_v1[0] - _v0[0], _v1[1] - _v0[1], _v1[2] - _v0[2]],
    [_v2[0] - _v1[0], _v2[1] - _v1[1], _v2[2] - _v1[2]],
    [_v0[0] - _v2[0], _v0[1] - _v2[1], _v0[2] - _v2[2]],
  ];

  // 9 cross-product axes
  const verts = [_v0, _v1, _v2];
  for (let i = 0; i < 3; i++) {
    const f = edges[i];
    // axis = (1,0,0) x f, (0,1,0) x f, (0,0,1) x f
    const axes = [
      [0, -f[2], f[1]],
      [f[2], 0, -f[0]],
      [-f[1], f[0], 0],
    ];
    for (const ax of axes) {
      const p0 = ax[0] * verts[0][0] + ax[1] * verts[0][1] + ax[2] * verts[0][2];
      const p1 = ax[0] * verts[1][0] + ax[1] * verts[1][1] + ax[2] * verts[1][2];
      const p2 = ax[0] * verts[2][0] + ax[1] * verts[2][1] + ax[2] * verts[2][2];
      const r = h[0] * Math.abs(ax[0]) + h[1] * Math.abs(ax[1]) + h[2] * Math.abs(ax[2]);
      if (Math.min(p0, p1, p2) > r || Math.max(p0, p1, p2) < -r) return false;
    }
  }

  // 3 box face normals
  for (let k = 0; k < 3; k++) {
    const mn = Math.min(_v0[k], _v1[k], _v2[k]);
    const mx = Math.max(_v0[k], _v1[k], _v2[k]);
    if (mn > h[k] || mx < -h[k]) return false;
  }

  // triangle plane
  _e[0] = edges[0][1] * edges[1][2] - edges[0][2] * edges[1][1];
  _e[1] = edges[0][2] * edges[1][0] - edges[0][0] * edges[1][2];
  _e[2] = edges[0][0] * edges[1][1] - edges[0][1] * edges[1][0];
  const dist = _e[0] * _v0[0] + _e[1] * _v0[1] + _e[2] * _v0[2];
  const r = h[0] * Math.abs(_e[0]) + h[1] * Math.abs(_e[1]) + h[2] * Math.abs(_e[2]);
  return Math.abs(dist) <= r;
}
