import path from 'node:path';

const inside = (dir, file) => file === dir || file.startsWith(`${dir}${path.sep}`);

// Which layer (and, for a feature layer, which feature) an absolute path belongs to. null = in none.
export function layerFind(layers, root, file) {
  for (const [name, layer] of Object.entries(layers)) {
    const dir = path.resolve(root, layer.dir);
    if (!inside(dir, file)) continue;

    const rest = path.relative(dir, file).split(path.sep);
    return { name, layer, feature: layer.scope === 'feature' ? rest[0] : null, rest };
  }
  return null;
}
