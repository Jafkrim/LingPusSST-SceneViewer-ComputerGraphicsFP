// Applies persisted PBR material overrides (entity.metadata.material) onto an entity's meshes.
export function applyMaterialOverrides(object, overrides) {
  if (!object || !overrides || typeof overrides !== 'object') return;
  object.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (typeof overrides.color === 'string' && mat.color?.set) {
        mat.color.set(overrides.color);
      }
      if (typeof overrides.roughness === 'number' && 'roughness' in mat) {
        mat.roughness = overrides.roughness;
      }
      if (typeof overrides.metalness === 'number' && 'metalness' in mat) {
        mat.metalness = overrides.metalness;
      }
      if (typeof overrides.emissive === 'string' && mat.emissive?.set) {
        mat.emissive.set(overrides.emissive);
      }
      if (typeof overrides.emissiveIntensity === 'number' && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = overrides.emissiveIntensity;
      }
      if (typeof overrides.opacity === 'number' && 'opacity' in mat) {
        mat.opacity     = overrides.opacity;
        mat.transparent = overrides.opacity < 0.999;
        mat.needsUpdate = true;
      }
    }
  });
}
