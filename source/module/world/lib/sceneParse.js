// Checks a parsed .scene.json: { version, name, entities: [{ id, name, category, asset?, transform?, metadata? }] }.
// Returns { scene, problems }. scene is null when the file cannot be used at all; a bad entity is left out and listed in problems.
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const vector  = (value) => Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));

export function sceneParse(json, { version }) {
  const problems = [];
  if (!isPlain(json))                 return { scene: null, problems: ['the file is not a scene object'] };
  if (json.version !== version)       return { scene: null, problems: [`scene version ${JSON.stringify(json.version)} is not supported (expected ${version})`] };
  if (!Array.isArray(json.entities))  return { scene: null, problems: ['"entities" must be a list'] };

  const seen     = new Set();
  const entities = [];

  json.entities.forEach((entity, index) => {
    const label = `entity ${index}`;
    if (!isPlain(entity))                                          return problems.push(`${label} is not an object`);
    if (typeof entity.id !== 'string' || entity.id === '')         return problems.push(`${label} has no "id"`);
    if (seen.has(entity.id))                                       return problems.push(`${label}: id "${entity.id}" is used twice`);
    if (entity.asset !== undefined && (!isPlain(entity.asset) || typeof entity.asset.type !== 'string')) return problems.push(`${label} "${entity.id}": "asset" needs a "type"`);

    const t = entity.transform ?? {};
    for (const key of ['position', 'rotation', 'scale']) {
      if (t[key] !== undefined && !vector(t[key])) return problems.push(`${label} "${entity.id}": transform.${key} must be three numbers`);
    }

    seen.add(entity.id);
    entities.push({
      id       : entity.id,
      name     : typeof entity.name === 'string' ? entity.name : entity.id,
      category : typeof entity.category === 'string' ? entity.category : '',
      ...(entity.asset !== undefined && { asset: entity.asset }),
      transform: { ...(t.position && { position: t.position }), ...(t.rotation && { rotation: t.rotation }), ...(t.scale && { scale: t.scale }) },
      metadata : isPlain(entity.metadata) ? entity.metadata : {},
    });
  });

  return { scene: { name: typeof json.name === 'string' ? json.name : '', entities }, problems };
}
