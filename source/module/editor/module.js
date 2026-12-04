// Host of the editor feature. Plugin folders: tool, panel, inspectorSection, command. The id of a plugin is its file name.
// Every plugin receives api = { selection } (the same object the "editor" service has as `selection`).
//   tool              runs only while it is the chosen one (setting "tool"); the plugin does its work in activate/update and with ctx.on.
//   panel             returns { title, build() }, build() returns the content; the host puts it in a ui-kit panel in the layer of setting "mount".
//   inspectorSection  returns { title, supports(selection), build(selection) }; an inspector panel asks for them with editor.sections().
//   command           returns { run(params) }; run it with editor.run(id, params).
// Provides the "editor" service:
//   selection.get() / selection.set(list)   the selected ids (any JSON-able values); set emits editor:selectionChanged { selection }
//   tool.get() / tool.set(file)             the chosen tool; set is false when no such tool runs here; emits editor:toolChanged { tool }
//   sections(selection)                     [{ id, title, element }] of the inspector sections that apply (default: the current selection)
//   commands(), run(id, params)             run resolves { ok: true, result } or { ok: false, reason } and never throws
import { callSafe }    from '../../shared/plugin/callSafe.js';
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { panelDock }   from './lib/panelDock.js';
import { sectionList } from './lib/sectionList.js';

let tracker = null;
let items   = [];   // the selection

const of = (kind) => (tracker?.entries() ?? []).filter(({ handle }) => handle.kind === kind);

export default {
  init(ctx) {
    const selection = {
      get: () => [...items],
      set(list) {
        items = [...list];
        ctx.emit('editor:selectionChanged', { selection: [...items] });
      },
    };
    const tool = {
      get: () => ctx.settings.get('tool'),
      set(file) {
        if (file !== '' && !ctx.plugins('tool').some((handle) => handle.file === file)) return false;
        ctx.settings.set('tool', file);   // the settings change below does the rest, also when the settings screen changes it
        return true;
      },
    };

    // one tool at a time: changing the setting (here or in the settings screen) switches it
    ctx.settings.onChange((value, key) => {
      if (key !== 'tool' || !tracker) return;
      tracker.sync().then(() => ctx.emit('editor:toolChanged', { tool: value }));
    });

    ctx.service.provide('editor', {
      selection,
      tool,
      sections: (list = items) => sectionList(of('inspectorSection'), list, ctx.log),
      commands: () => of('command').filter(({ value }) => typeof value?.run === 'function').map(({ handle }) => handle.file),
      async run(id, params = {}) {
        const found = of('command').find(({ handle, value }) => handle.file === id && typeof value?.run === 'function');
        if (!found) return { ok: false, reason: `no command "${id}" in mode "${ctx.mode.current}"` };
        return callSafe(() => found.value.run(params), { log: ctx.log, name: `command "${id}"` });
      },
    });
  },

  async activate(ctx) {
    const mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);
    ctx.scope.add(() => mount.replaceChildren());

    const api = { selection: ctx.service.get('editor').selection };
    tracker = pluginTrack(ctx, ['tool', 'panel', 'inspectorSection', 'command'], {
      api,
      pick: (handle) => handle.kind !== 'tool' || handle.file === ctx.settings.get('tool'),
    });
    await tracker.start(() => panelDock(mount, of('panel'), ctx.log));
  },

  update(frame) {
    tracker?.update(frame);
  },

  deactivate() {
    tracker?.clear();
  },
};
