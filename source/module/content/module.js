// Host of the content feature. Plugin folder: source (one file per content source: engine = read-only, user = writable).
// A source plugin receives api = {} and returns { root, writable }: root is a folder name under content/, writable says whether the app may write there.
// The id of a source is its file name. Provides the "content" service: sources() lists them, source(id) returns one (or null).
// A source that returns something unusable is warned about and left out.
// onChange(fn) tells when the scanned content changed while the app runs (the service named by setting watchService provides the subscription; without it nothing ever fires).
// The service also lists the scanned packs and scenes: packs(), scenes(pack?), scene(id), sceneId(pack, name), defaultScene(pack).
// A scene is { id, pack, name, source, writable, url }; its id is <pack id><idSeparator><name> (setting), never a path.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { sceneIndex } from './lib/sceneIndex.js';
import { sourceCheck } from './lib/sourceCheck.js';

let tracker = null;
const warned = new Set();   // sources already warned about, so a mode change does not repeat the warning

// usable sources in plugin order: [{ id, root, writable }]
const sources = () => (tracker?.entries() ?? [])
  .filter(({ value }) => !sourceCheck(value))
  .map(({ handle, value }) => ({ id: handle.file, root: value.root, writable: value.writable }));

export default {
  init(ctx) {
    const once  = (text) => { if (!warned.has(text)) { warned.add(text); ctx.log.warn(text); } };
    const index = () => sceneIndex(ctx.service.require(ctx.settings.get('manifestService')), sources(), { idSeparator: ctx.settings.get('idSeparator'), sceneFolder: ctx.settings.get('sceneFolder') }, once);

    ctx.service.provide('content', {
      sources,
      source       : (id) => sources().find((item) => item.id === id) ?? null,
      packs        : () => index().packs,
      scenes       : (pack) => index().scenes.filter((scene) => pack === undefined || scene.pack === pack),
      scene        : (id) => index().scene(id),
      sceneId      : (pack, name) => index().idOf(pack, name),
      defaultScene : (pack) => index().pack(pack)?.defaultScene ?? null,
      // fn() is called when the scanned content changed (dev: a file was added, renamed or removed); returns an unsubscribe function
      onChange     : (fn) => ctx.service.get(ctx.settings.get('watchService'))?.(fn) ?? (() => {}),
    });
  },

  async activate(ctx) {
    tracker = pluginTrack(ctx, 'source');
    await tracker.start(() => {
      for (const { handle, value } of tracker.entries()) {
        const problem = sourceCheck(value);
        if (problem && !warned.has(handle.file)) {
          warned.add(handle.file);
          ctx.log.warn(`source "${handle.file}" ${problem}, left out`);
        }
      }
    });
  },

  deactivate() {
    tracker?.clear();
  },
};
