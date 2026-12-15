import { buttonCreate }  from './buttonCreate.js';
import { sectionCreate } from './sectionCreate.js';
import { fieldCreate, fieldProblem } from '../widgetRender.js';
import { nameHumanize }  from '../../shared/naming/nameHumanize.js';

function optionsOf(entry, service) {
  const from = entry.options?.plugins;
  return from ? service.files(from.host, from.kind) : entry.options;
}

export const settingsShownOf = (service, id) =>
  Object.entries(service.ui(id)).filter(([, entry]) => !fieldProblem(entry));

function treeBuild(ids, separator) {
  const root = { children: new Map() };
  for (const id of ids) {
    let node = root;
    const path = [];
    for (const name of id.split(separator)) {
      path.push(name);
      if (!node.children.has(name)) {
        node.children.set(name, { name, path: path.join(separator), id: null, children: new Map() });
      }
      node = node.children.get(name);
    }
    node.id = id;
  }
  return root;
}

// Builds hierarchical accordion sections for all registered settings handles.
export function settingsTreeCreate({
  service,
  separator = '.',
  resetLabel = 'Reset defaults',
  restartMark = ' *',
  opened = new Set(),
  onRefresh = null,
}) {
  const fieldsOf = (id) => {
    const handle = service.handle(id);
    const shown  = settingsShownOf(service, id);
    if (!handle || !shown.length) return [];

    const fields = shown.map(([key, entry]) => fieldCreate({
      ...entry,
      options  : optionsOf(entry, service),
      label    : (entry.label ?? nameHumanize(key)) + (entry.restart ? restartMark : ''),
      value    : handle.get(key),
      onChange : (value) => handle.set(key, value),
    }));
    const reset = buttonCreate({
      label   : resetLabel,
      onClick : () => {
        shown.forEach(([key]) => handle.reset(key));
        onRefresh?.();
      },
    });
    return [...fields, reset];
  };

  const sectionOf = (node) => {
    const own   = node.id ? fieldsOf(node.id) : [];
    const below = [...node.children.values()].flatMap(sectionOf);
    if (!own.length && !below.length) return [];

    return [sectionCreate({
      title    : nameHumanize(node.name),
      children : [...own, ...below],
      open     : opened.has(node.path),
      onToggle : (isOpen) => (isOpen ? opened.add(node.path) : opened.delete(node.path)),
    })];
  };

  return [...treeBuild(service.ids(), separator).children.values()].flatMap(sectionOf);
}
