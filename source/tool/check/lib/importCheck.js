import path          from 'node:path';
import { layerFind } from './layerFind.js';

const packageName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

// Checks one import of one file against the layer rules. Returns a message, or null when it is allowed.
export function importCheck({ spec, file, from, layers, root }) {
  const { name, layer, feature } = from;

  if (spec.startsWith('node:')) return layer.builtins ? null : `${name} must not import ${spec} (Node only code belongs in source/tool)`;
  if (spec.startsWith('virtual:')) return layer.virtual ? null : `${name} must not import ${spec} (only the app entry reads virtual modules)`;

  if (!spec.startsWith('.')) {
    if (spec.startsWith('/')) return `${name} imports the absolute path ${spec}`;
    const pack = packageName(spec);
    if (layer.packages === '*' || layer.packages.includes(pack)) return null;
    return `${name} must not import the package "${pack}"${name === 'core' || name === 'shared' ? ' (no three.js and no DOM here)' : ''}`;
  }

  const target = path.resolve(path.dirname(file), spec);
  const to     = layerFind(layers, root, target);
  if (!to) return `${name} imports ${spec}, which is outside every layer`;

  if (to.name === name) {
    if (layer.scope !== 'feature') return layer.allow.includes(name) ? null : `${name} must not import another ${name} file`;
    if (to.feature !== feature) return `feature "${feature}" imports a file of feature "${to.feature}" (use a service, the bus or parts)`;

    const folder = to.rest[1];
    const own    = to.rest.length > 2 && layer.own.includes(folder);   // <feature>/<folder>/<file>
    return own ? null : `feature "${feature}" imports ${spec}: inside its own feature only ${layer.own.map((x) => `${x}/`).join(', ')} may be imported`;
  }

  if (layer.allow.includes(to.name)) return null;
  return `${name} must not import ${to.name} code (${spec}); allowed: ${layer.allow.join(', ') || 'nothing'}`;
}
