import { buttonCreate }  from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }   from '../../../ui-kit/widget/panelCreate.js';
import { sectionCreate } from '../../../ui-kit/widget/sectionCreate.js';
import { fieldCreate, fieldProblem } from '../../../ui-kit/widgetRender.js';
import { nameHumanize }  from '../../../shared/naming/nameHumanize.js';

const opened = new Set();   // ids of the sections the user opened: kept while the screen is built again (a reset), emptied when it is opened

// options of a dropdown can name the plugin files of a host: { plugins: { host, kind } } (a new theme preset appears by itself)
function optionsOf(entry, service) {
  const from = entry.options?.plugins;
  return from ? service.files(from.host, from.kind) : entry.options;
}

// the ui entries of a settings id that can be shown: [[setting, entry], ...]
const shownOf = (service, id) => Object.entries(service.ui(id)).filter(([, entry]) => !fieldProblem(entry));

// Warns once per ui entry that cannot be shown (unknown type, missing option); the setting is then not shown.
export function settingsCheck(ctx) {
  const service = ctx.service.require('settings');

  for (const id of service.ids()) {
    for (const [key, entry] of Object.entries(service.ui(id))) {
      const problem = fieldProblem(entry);
      if (problem) ctx.log.warn(`setting "${id}.${key}": ${problem}, not shown`);
    }
  }
}

// The sections as a tree: the id parts split at the separator make the path (camera.walk: Camera, then Walk inside it).
// A node has the id of the settings of that path (null when only things below it have settings) and its children, in id order.
function treeBuild(ids, separator) {
  const root = { children: new Map() };

  for (const id of ids) {
    let node = root;
    const path = [];
    for (const name of id.split(separator)) {
      path.push(name);
      if (!node.children.has(name)) node.children.set(name, { name, path: path.join(separator), id: null, children: new Map() });
      node = node.children.get(name);
    }
    node.id = id;
  }
  return root;
}

// The settings screen, built only from the ui descriptions: a section for every part of every settings id, so camera.walk is a section
// inside the Camera section and the list stays short. A section holds the fields of its own id, then its Reset button, then the sections below it.
// A setting with `restart: true` in its ui entry is marked: the module reads it only when it starts.
// options.refresh: true keeps the sections open (the screen is built again after a reset); an opened screen starts with every section closed.
// settings: { title, backLabel, resetLabel, restartMark, idSeparator, panelSize }. Back is the footer of the panel: it stays while the sections scroll.
export function settingsBuild(ctx, api, { refresh = false } = {}) {
  if (!refresh) opened.clear();
  const get     = ctx.settings.get;
  const service = ctx.service.require('settings');

  // the fields of one settings id and its Reset button, or [] when there is nothing to show
  const fieldsOf = (id) => {
    const handle = service.handle(id);
    const shown  = shownOf(service, id);
    if (!handle || !shown.length) return [];

    const fields = shown.map(([key, entry]) => fieldCreate({
      ...entry,
      options  : optionsOf(entry, service),
      label    : (entry.label ?? nameHumanize(key)) + (entry.restart ? get('restartMark') : ''),
      value    : handle.get(key),
      onChange : (value) => handle.set(key, value),
    }));
    const reset = buttonCreate({
      label   : get('resetLabel'),
      onClick : () => { shown.forEach(([key]) => handle.reset(key)); api.refresh(); },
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
      onToggle : (open) => (open ? opened.add(node.path) : opened.delete(node.path)),
    })];
  };

  return panelCreate({
    title    : get('title'),
    size     : get('panelSize'),
    children : [...treeBuild(service.ids(), get('idSeparator')).children.values()].flatMap(sectionOf),
    footer   : [buttonCreate({ label: get('backLabel'), onClick: () => api.home() })],
  });
}
