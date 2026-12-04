// Copies the triangles of a mesh into a new geometry with the positions in WORLD space (the mesh's current matrixWorld applied).
// The copy holds only `position` and an index, so it is small and can be given to a BVH. The caller disposes it.
// A mirrored mesh (negative scale) turns its triangles inside out; the winding is flipped back so front faces stay front faces.
// Returns null for a mesh without positions or without a whole triangle.
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const point = new Vector3();

export function geometryBake(mesh) {
  const source   = mesh.geometry;
  const position = source?.getAttribute('position');
  if (!position || position.count < 3) return null;

  const matrix   = mesh.matrixWorld;
  const flip     = matrix.determinant() < 0;
  const positions = new Float32Array(position.count * 3);

  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(matrix);
    positions.set([point.x, point.y, point.z], i * 3);
  }

  const index = source.index ? source.index.array.slice() : Uint32Array.from({ length: position.count }, (_, i) => i);
  if (flip) {
    for (let i = 0; i + 2 < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
