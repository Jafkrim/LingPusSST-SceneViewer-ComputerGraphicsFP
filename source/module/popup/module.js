// Host of the popup feature. Plugin folder: item (one file per thing that appears on demand and goes away: confirm, notice, pie menu).
// An item plugin receives api = {} and returns { build(params, api) }; build returns the element to show and api = { close(value) } ends it.
// The id of an item is its file name. Provides the "popup" service:
//   open(id, params)  shows the item and resolves { ok: true, value } when it closes (value is what close() got, undefined when closed from outside),
//                     or { ok: false, reason } when the item does not exist in this mode or its build failed. Opening an id again closes the first one.
//   close(id, value)  closes one item (false when it is not open); closeAll()  closes everything; ids()  the items that can be opened now.
// Setting "mount": the layer popups are shown in. Setting "closeOnModeChange": close everything when the app mode changes.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';

let tracker = null;
let mount   = null;
const shown = new Map();   // id -> { element, done }

function close(id, value) {
  const item = shown.get(id);
  if (!item) return false;
  shown.delete(id);
  item.element.remove();
  item.done({ ok: true, value });
  return true;
}

const closeAll = () => { for (const id of [...shown.keys()]) close(id); };

export default {
  init(ctx) {
    ctx.service.provide('popup', {
      ids: () => (tracker?.entries() ?? []).filter(({ value }) => typeof value?.build === 'function').map(({ handle }) => handle.file),
      close,
      closeAll,

      open(id, params = {}) {
        const found = (tracker?.entries() ?? []).find(({ handle }) => handle.file === id);
        if (!found || typeof found.value?.build !== 'function') {
          return Promise.resolve({ ok: false, reason: `no item "${id}" in mode "${ctx.mode.current}"` });
        }
        close(id);

        return new Promise((done) => {
          let element = null;
          try {
            element = found.value.build(params, { close: (value) => close(id, value) });
          } catch (error) {
            ctx.log.error(`item "${id}" build failed: ${error.message}`);
            return done({ ok: false, reason: error.message });
          }
          shown.set(id, { element, done });
          mount.append(element);
        });
      },
    });
  },

  async activate(ctx) {
    mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);
    ctx.scope.add(() => { closeAll(); mount.replaceChildren(); });
    ctx.on('mode:changed', () => { if (ctx.settings.get('closeOnModeChange')) closeAll(); });

    tracker = pluginTrack(ctx, 'item');
    await tracker.start();
  },

  deactivate() {
    tracker?.clear();
  },
};
