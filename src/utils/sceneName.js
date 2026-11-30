/** Strips `.scene.json` or `.json` suffix and folder prefix from a scene filename. */
export function stripSceneExtension(fileName) {
  const base = String(fileName ?? '')
    .split(/[\\/]/)
    .pop()
    .trim();
  if (!base) return '';
  return base.replace(/\.scene\.json$/i, '').replace(/\.json$/i, '');
}

/** Generates a collision-free `BaseName` or `BaseName_N` across `scene.traverse`. */
export function makeUniqueSceneName(scene, baseName) {
  const cleanBase = String(baseName ?? 'Object').trim() || 'Object';
  const existing = new Set();
  scene?.traverse?.((obj) => {
    if (obj?.name) existing.add(obj.name);
  });
  if (!existing.has(cleanBase)) return cleanBase;
  let index = 1;
  while (existing.has(`${cleanBase}_${index}`)) index += 1;
  return `${cleanBase}_${index}`;
}
