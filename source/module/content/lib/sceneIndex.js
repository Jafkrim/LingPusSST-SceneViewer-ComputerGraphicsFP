// Packs and scenes of the scanned content. A scene id is <pack id><idSeparator><scene name>: no source and no path in it.
// Pack ids are unique across sources (contentScan refuses a duplicate), so an id always names one scene.
// sources: [{ id, root, writable }] from the content service. warn(text) is called once per problem by the caller's set.
export function sceneIndex(manifest, sources, { idSeparator, sceneFolder }, warn = () => {}) {
  const suffix = manifest?.folders?.[sceneFolder]?.suffix?.[0] ?? null;
  if (!suffix) warn(`content: no scene file ending known for folder "${sceneFolder}" (contentScan.folders), no scene is listed`);

  const idOf  = (pack, name) => `${pack}${idSeparator}${name}`;
  const packs = [];
  const scenes = [];

  for (const pack of manifest?.packs ?? []) {
    const source = sources.find((item) => item.root === pack.source);
    if (!source)                          { warn(`content: pack "${pack.id}" is in "${pack.source}", which no content source reads, left out`); continue; }
    if (pack.id.includes(idSeparator))    { warn(`content: pack id "${pack.id}" contains "${idSeparator}", left out`); continue; }

    const own = [];
    // asset paths are relative to the pack and start with the folder: scenes/<name><suffix>, scenes/<sub>/<name><suffix>
    const prefix = `${sceneFolder}/`;
    for (const rel of suffix ? pack.assets?.[sceneFolder] ?? [] : []) {
      const name = rel.slice(prefix.length, -suffix.length);
      own.push({ id: idOf(pack.id, name), pack: pack.id, name, source: source.id, writable: source.writable, url: `${pack.url}${rel}` });
    }
    own.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    scenes.push(...own);

    // pack.json "defaultScene" is a path inside the pack: <sceneFolder>/<name><suffix>
    const wanted  = pack.meta?.defaultScene;
    const named   = typeof wanted === 'string' && suffix && wanted.startsWith(prefix) && wanted.endsWith(suffix) ? idOf(pack.id, wanted.slice(prefix.length, -suffix.length)) : null;
    const fallback = own[0]?.id ?? null;

    packs.push({
      id           : pack.id,
      name         : pack.meta?.name ?? pack.id,
      source       : source.id,
      writable     : source.writable,
      thumbnail    : pack.meta?.thumbnail ? `${pack.url}${pack.meta.thumbnail}` : null,
      defaultScene : named && own.some((scene) => scene.id === named) ? named : fallback,
    });
  }

  return {
    packs,
    scenes,
    idOf,
    scene : (id) => scenes.find((scene) => scene.id === id) ?? null,
    pack  : (id) => packs.find((pack) => pack.id === id) ?? null,
  };
}
