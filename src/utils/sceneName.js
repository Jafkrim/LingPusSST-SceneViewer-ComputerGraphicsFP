/** Strips `.scene.json` or `.json` suffix and folder prefix from a scene filename. */
export function stripSceneExtension(fileName) {
  const base = String(fileName ?? '')
    .split(/[\\/]/)
    .pop()
    .trim();
  if (!base) return '';
  return base.replace(/\.scene\.json$/i, '').replace(/\.json$/i, '');
}

/** Strips a trailing `.N` duplicate suffix (`SpotLight.2` -> `SpotLight`). */
export function stripDuplicateSuffix(name) {
  return String(name ?? '').replace(/\.\d+$/, '');
}

/**
 * Generates a collision-free `BaseName`, `BaseName.1`, `BaseName.2`, ... across `scene.traverse`.
 * Pass `exclude` (an object) to ignore that object's own current name, e.g. when renaming.
 */
export function makeUniqueSceneName(scene, baseName, { exclude = null } = {}) {
  const requested = String(baseName ?? 'Object').trim() || 'Object';
  const existing = new Set();
  scene?.traverse?.((obj) => {
    if (obj && obj !== exclude && obj.name) existing.add(obj.name);
  });
  if (!existing.has(requested)) return requested;

  const stem = stripDuplicateSuffix(requested) || requested;
  let index = 1;
  while (existing.has(`${stem}.${index}`)) index += 1;
  return `${stem}.${index}`;
}
