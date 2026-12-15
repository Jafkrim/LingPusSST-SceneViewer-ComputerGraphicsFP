// Host of the hud feature. Plugin folder: element (one file per thing that stays on screen while playing: crosshair, prompt). Not clickable.
// An element plugin receives api = {} and returns { build() }, build() returns the element to show. The id of an element is its file name.
// An element may also export update(ctx, frame), which runs every frame while it is shown. Elements are shown in plugin order inside the layer
// named by the setting "mount". Provides the "hud" service: ids() and element(id) (the built element, or null).
import '../../ui-kit/style/widget.css';
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';

let tracker = null;
const built = new Map();   // file name -> element on show

export default {
  init(ctx) {
    ctx.service.provide('hud', {
      ids    : () => [...built.keys()],
      element: (id) => built.get(id) ?? null,
    });
  },

  async activate(ctx) {
    const mount = document.querySelector(ctx.settings.get('mount'));
    if (!mount) throw new Error(`mount "${ctx.settings.get('mount')}" is not in the page`);
    ctx.scope.add(() => { built.clear(); mount.replaceChildren(); });

    // every sync (activation and each mode change) builds the elements again
    const draw = () => {
      built.clear();
      for (const { handle, value } of tracker.entries()) {
        try {
          built.set(handle.file, value.build());
        } catch (error) {
          ctx.log.error(`element "${handle.file}" build failed: ${error.message}`);
        }
      }
      mount.replaceChildren(...built.values());
    };

    tracker = pluginTrack(ctx, 'element');
    await tracker.start(draw);
  },

  update(frame) {
    tracker?.update(frame);
  },

  deactivate() {
    tracker?.clear();
  },
};
