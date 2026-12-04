import { buttonCreate }  from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }   from '../../../ui-kit/widget/panelCreate.js';
import { sectionCreate } from '../../../ui-kit/widget/sectionCreate.js';
import { fieldCreate, fieldProblem } from '../../../ui-kit/widgetRender.js';
import { nameHumanize }  from '../../../shared/naming/nameHumanize.js';

const opened = new Set();   // ids of the sections the user opened, kept while the screen is rebuilt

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

// The settings screen, built only from the ui descriptions: one section per module that has some, one field per described setting.
// A setting with `restart: true` in its ui entry is marked: the module reads it only when it starts.
// settings: { title, backLabel, resetLabel, restartMark, titleJoin }
export function settingsBuild(ctx, api) {
  const get     = ctx.settings.get;
  const service = ctx.service.require('settings');

  const sections = service.ids().flatMap((id) => {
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

    return [sectionCreate({
      title    : id.split('.').map(nameHumanize).join(get('titleJoin')),
      children : [...fields, reset],
      open     : opened.has(id),
      onToggle : (open) => (open ? opened.add(id) : opened.delete(id)),
    })];
  });

  return panelCreate({
    title    : get('title'),
    children : [...sections, buttonCreate({ label: get('backLabel'), onClick: () => api.home() })],
  });
}
