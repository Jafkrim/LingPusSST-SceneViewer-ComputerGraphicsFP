// Host of the editor feature. Plugin folders: tool, panel, inspectorSection, command.
// Coordinates viewport picking, transform gizmos, asset/preset drag-placement, dock layout, selection, and shortcuts.
import { callSafe }              from '../../shared/plugin/callSafe.js';
import { pluginTrack }           from '../../shared/plugin/pluginTrack.js';
import { panelDock }             from './lib/panelDock.js';
import { placementSessionCreate } from './lib/placementSession.js';
import { sectionList }           from './lib/sectionList.js';

let tracker   = null;
let dockCtrl  = null;
let items     = [];
let pieOpen   = false;

const of = (kind) => (tracker?.entries() ?? []).filter(({ handle }) => handle.kind === kind);

export default {
  init(ctx) {
    const get = ctx.settings.get;

    const selection = {
      get: () => [...items],
      set(list) {
        items = [...new Set(list)];
        ctx.emit('editor:selectionChanged', { selection: [...items] });
      },
    };

    const tool = {
      get: () => get('tool'),
      set(file) {
        if (file !== '' && !ctx.plugins('tool').some((h) => h.file === file)) return false;
        ctx.settings.set('tool', file);
        return true;
      },
    };

    const space = {
      get    : () => (get('space') === 'local' ? 'local' : 'global'),
      set    : (next) => ctx.settings.set('space', next === 'local' ? 'local' : 'global'),
      toggle : () => space.set(space.get() === 'local' ? 'global' : 'local'),
    };

    const panel = {
      states     : () => ({ ...(get('panelsVisible') ?? {}) }),
      visible    : (id) => (dockCtrl ? dockCtrl.isPanelVisible(id) : get('panelsVisible')?.[id] !== false),
      setVisible(id, next) {
        const val = Boolean(next);
        ctx.settings.set('panelsVisible', { ...(get('panelsVisible') ?? {}), [id]: val });
        dockCtrl?.setPanelVisible(id, val);
        ctx.emit('editor:panelVisibilityChanged', { id, visible: val });
      },
      toggle : (id) => panel.setVisible(id, !panel.visible(id)),
    };

    const hud = {
      hidden    : () => Boolean(get('hudHidden')),
      setHidden(next) {
        const val = Boolean(next);
        ctx.settings.set('hudHidden', val);
        dockCtrl?.setHudHidden(val);
        ctx.emit('editor:hudChanged', { hidden: val });
      },
      toggle : () => hud.setHidden(!hud.hidden()),
    };

    const uniformScale = {
      get : () => Boolean(get('uniformScale')),
      set : (next) => ctx.settings.set('uniformScale', Boolean(next)),
    };

    const placement = placementSessionCreate({ ctx, getSettings: () => get('placement') });

    ctx.settings.onChange((value, key) => {
      if (key === 'tool' && tracker) {
        tracker.sync().then(() => ctx.emit('editor:toolChanged', { tool: value }));
      } else if (key === 'space') {
        ctx.emit('editor:spaceChanged', { space: space.get() });
      } else if (key === 'hudHidden') {
        dockCtrl?.setHudHidden(Boolean(value));
      } else if (key === 'panelsVisible' && dockCtrl && value) {
        for (const [id, v] of Object.entries(value)) dockCtrl.setPanelVisible(id, v);
      }
    });

    const service = {
      selection,
      tool,
      space,
      panel,
      hud,
      uniformScale,
      placement,
      snapGridSize : () => get('snapGridSize'),
      sections     : (list = items) => sectionList(of('inspectorSection'), list, ctx.log),
      commands     : () => of('command').filter(({ value }) => typeof value?.run === 'function').map(({ handle }) => handle.file),
      async run(id, params = {}) {
        const found = of('command').find(({ handle, value }) => handle.file === id && typeof value?.run === 'function');
        if (!found) return { ok: false, reason: `no command "${id}" in mode "${ctx.mode.current}"` };
        return callSafe(() => found.value.run(params), { log: ctx.log, name: `command "${id}"` });
      },
    };
    ctx.service.provide('editor', service);
  },

  async activate(ctx) {
    const mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);
    const ed = ctx.service.require('editor');

    const api = { selection: ed.selection };
    tracker = pluginTrack(ctx, ['tool', 'panel', 'inspectorSection', 'command'], {
      api,
      pick: (handle) => handle.kind !== 'tool' || handle.file === ctx.settings.get('tool'),
    });

    const buildDock = () => {
      dockCtrl?.dispose();
      dockCtrl = panelDock(mount, of('panel'), ctx.log, {
        sidebarWidthPx         : ctx.settings.get('sidebarWidthPx'),
        contentBrowserHeightPx : ctx.settings.get('contentBrowserHeightPx'),
        panelsVisible          : ctx.settings.get('panelsVisible'),
        hudHidden              : ctx.settings.get('hudHidden'),
        onResizeSidebar        : (w) => ctx.settings.set('sidebarWidthPx', w),
        onResizeBottom         : (h) => ctx.settings.set('contentBrowserHeightPx', h),
      });
    };

    ctx.scope.add(() => {
      ed.placement.cancel();
      dockCtrl?.dispose();
      dockCtrl = null;
      mount.replaceChildren();
    });

    ctx.on('world:entityRemoved', ({ id }) => {
      if (items.includes(id)) ed.selection.set(items.filter((x) => x !== id));
    });
    ctx.on('world:sceneLoaded', () => {
      if (items.length) ed.selection.set([]);
    });

    ctx.on('input:action', async ({ action, code }) => {
      const cam = ctx.service.get('camera');
      const navigating = Boolean(cam?.isNavigating?.());

      if (!navigating) {
        if (action === 'gizmo.none')           { ed.tool.set('select'); return; }
        if (action === 'gizmo.translate')      { ed.tool.set('translate'); return; }
        if (action === 'gizmo.rotate')         { ed.tool.set('rotate'); return; }
        if (action === 'gizmo.scale')          { ed.tool.set('scale'); return; }
      }

      if (action === 'gizmo.toggleSpace')      { ed.run('toggleSpace'); return; }
      if (action === 'scene.new')              { ed.run('newScene'); return; }
      if (action === 'scene.load')             { ed.run('loadScene'); return; }
      if (action === 'scene.save')             { ed.run('saveScene'); return; }
      if (action === 'scene.delete')           { ed.run('deleteSelection'); return; }
      if (action === 'editor.toggleHud')       { ed.run('toggleHud'); return; }
      if (action === 'editor.toggleContentBrowser') { ed.panel.toggle('contentBrowser'); return; }

      if (action === 'tool.cancel') {
        if (ed.placement.active()) ed.placement.cancel();
        else if (items.length) ed.selection.set([]);
        return;
      }

      if ((action === 'editor.piePanels' || action === 'editor.pieCamera') && !pieOpen) {
        const popup = ctx.service.get('popup');
        const input = ctx.service.get('input');
        if (!popup || !input) return;
        pieOpen = true;
        const ptr   = input.pointer();
        const isCam = action === 'editor.pieCamera';
        const spec  = ctx.settings.get('pieMenus')[isCam ? 'camera' : 'panels'];
        const pieItems = isCam
          ? spec.items
          : spec.items.map((it) => ({ ...it, active: it.id === 'settings' ? false : ed.panel.visible(it.id) }));

        const res = await popup.open('pieMenu', {
          ...spec,
          items    : pieItems,
          holdCode : code,
          centerX  : ptr.clientX,
          centerY  : ptr.clientY,
        });
        pieOpen = false;
        const chosen = res?.value?.selected;
        if (!chosen) return;
        if (isCam) cam?.setViewPreset?.(chosen.id);
        else if (chosen.id === 'settings') ed.run('openSettings');
        else ed.panel.toggle(chosen.id);
      }
    });

    await tracker.start(buildDock);
  },

  update(frame) {
    tracker?.update(frame);
  },

  deactivate() {
    items   = [];
    pieOpen = false;
    dockCtrl?.dispose();
    dockCtrl = null;
    tracker?.clear();
  },
};
