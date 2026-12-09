// Indexes every asset inside scanned packs (models, prefabs, scenes, environments, audio, thumbnails)
// into both a flat list and a hierarchical directory tree for the Content Browser.
function extOf(name) {
  const lower = String(name).toLowerCase();
  if (lower.endsWith('.scene.json')) return '.scene.json';
  if (lower.endsWith('.prefab.json')) return '.prefab.json';
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot) : '';
}

function makeNode(name, logicalPath, extra = {}) {
  return { name, logicalPath, directories: [], files: [], ...extra };
}

function findOrAddDir(parent, name, logicalPath, extra = {}) {
  let child = parent.directories.find((d) => d.name === name);
  if (!child) {
    child = makeNode(name, logicalPath, extra);
    parent.directories.push(child);
  }
  return child;
}

export function assetIndex(manifest, sources, { rootLabel = 'content' } = {}) {
  const assets = [];
  const byPath = new Map();
  const root   = makeNode(rootLabel, '');

  for (const source of sources) {
    const srcNode = findOrAddDir(root, source.root, source.root, { source: source.id, writable: source.writable });
    for (const pack of manifest?.packs ?? []) {
      if (pack.source !== source.root) continue;
      const packLogical = `${source.root}/${pack.id}`;
      const packNode    = findOrAddDir(srcNode, pack.id, packLogical, { pack: pack.id, source: source.id, writable: source.writable });

      for (const [folder, relList] of Object.entries(pack.assets ?? {})) {
        const folderLogical = `${packLogical}/${folder}`;
        const folderNode    = findOrAddDir(packNode, folder, folderLogical, { folder, folderRule: folder, pack: pack.id, source: source.id, writable: source.writable });

        for (const rel of relList ?? []) {
          const clean = String(rel).replace(/\\/g, '/');
          const inside = clean.startsWith(`${folder}/`) ? clean.slice(folder.length + 1) : clean;
          const parts  = inside.split('/').filter(Boolean);
          const fileName = parts.pop() ?? clean;

          let parentNode = folderNode;
          let accPath    = folderLogical;
          for (const dirName of parts) {
            accPath    = `${accPath}/${dirName}`;
            parentNode = findOrAddDir(parentNode, dirName, accPath, { folder, folderRule: folder, pack: pack.id });
          }

          const ext         = extOf(fileName);
          const baseName    = ext ? fileName.slice(0, -ext.length) : fileName;
          const logicalPath = `${packLogical}/${clean}`;
          const item = {
            logicalPath,
            fileName,
            name     : baseName,
            ext,
            folder,
            category : folder,
            pack     : pack.id,
            source   : source.id,
            writable : source.writable,
            url      : `${pack.url}${clean}`,
          };

          parentNode.files.push(item);
          assets.push(item);
          byPath.set(logicalPath, item);
        }
      }
    }
  }

  return {
    assets,
    tree  : root,
    asset : (logicalPath) => byPath.get(logicalPath) ?? null,
    node(logicalPath = '') {
      const clean = String(logicalPath ?? '').replace(/^\/+|\/+$/g, '');
      if (!clean) return root;
      let cur = root;
      for (const seg of clean.split('/')) {
        cur = cur.directories.find((d) => d.name === seg);
        if (!cur) return null;
      }
      return cur;
    },
  };
}
