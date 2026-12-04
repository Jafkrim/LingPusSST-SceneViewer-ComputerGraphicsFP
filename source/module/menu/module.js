// Host of the menu feature. Plugin folder: screen. A screen returns { build(options) } and build() returns the element to show; options.refresh is true when the screen on show is built again (a change inside it) and false when it is opened. The id of a screen is its file name.
// A screen receives api = { show(id), home(), refresh() }: home shows the entry screen of the current app mode again, refresh builds the shown screen again.
// Setting "entry": current app mode -> screen id shown first in that mode.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';

let tracker = null;
let mount   = null;

export default {
  async activate(ctx) {
    mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);
    ctx.scope.add(() => mount.replaceChildren());

    let shown = null;   // id of the screen on show
    const show = (id, options = { refresh: false }) => {
      const screen = tracker.entries().find((item) => item.handle.file === id)?.value;
      if (!screen) return ctx.log.warn(`no screen "${id}" in mode "${ctx.mode.current}"`);
      shown = id;
      mount.replaceChildren(screen.build(options));
    };
    const refresh = () => { if (shown) show(shown, { refresh: true }); };
    const home = () => {
      const id = ctx.settings.get('entry')[ctx.mode.current];
      if (id) show(id);
      else { shown = null; mount.replaceChildren(); }
    };
    // the entry screen is built once per mode: activate and mode:changed both call this
    let entryMode = null;
    const showEntry = () => {
      if (entryMode === ctx.mode.current) return;
      entryMode = ctx.mode.current;
      home();
    };

    tracker = pluginTrack(ctx, 'screen', { api: { show, home, refresh } });
    await tracker.start(showEntry);
  },

  deactivate() {
    tracker?.clear();
  },
};
