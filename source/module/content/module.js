// Host of the content feature. Plugin folder: source (engine = read-only, user = writable).
// Provides the "content" service: sources, packs, scenes, assets, tree, asset(logicalPath), saveScene(...), onChange.
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { assetIndex }  from './lib/assetIndex.js';
import { sceneIndex }  from './lib/sceneIndex.js';
import { sourceCheck } from './lib/sourceCheck.js';

let tracker = null;
const warned = new Set();

const sources = () => (tracker?.entries() ?? [])
  .filter(({ value }) => !sourceCheck(value))
  .map(({ handle, value }) => ({ id: handle.file, root: value.root, writable: value.writable, label: value.label || handle.file, notice: value.notice ?? '' }));

export default {
  init(ctx) {
    const once = (text) => { if (!warned.has(text)) { warned.add(text); ctx.log.warn(text); } };
    const manifest = () => ctx.service.require(ctx.settings.get('manifestService'));
    const index = () => sceneIndex(manifest(), sources(), {
      idSeparator : ctx.settings.get('idSeparator'),
      sceneFolder : ctx.settings.get('sceneFolder'),
    }, once);
    const catalog = () => assetIndex(manifest(), sources(), { rootLabel: ctx.settings.get('rootLabel') });

    ctx.service.provide('content', {
      sources,
      source       : (id) => sources().find((item) => item.id === id) ?? null,
      packs        : () => index().packs,
      scenes       : (pack) => index().scenes.filter((scene) => pack === undefined || scene.pack === pack),
      scene        : (id) => index().scene(id),
      sceneId      : (pack, name) => index().idOf(pack, name),
      defaultScene : (pack) => index().pack(pack)?.defaultScene ?? null,
      assets       : ({ folder, pack } = {}) => catalog().assets.filter(
        (item) => (!folder || item.folder === folder) && (!pack || item.pack === pack)
      ),
      tree         : () => catalog().tree,
      directory    : (logicalPath) => catalog().node(logicalPath),
      asset        : (logicalPath) => catalog().asset(logicalPath),
      async saveScene({ source, pack, name, data, createOnly = false }) {
        const write = ctx.service.get(ctx.settings.get('writeService'));
        if (!write?.endpoint) return { ok: false, reason: 'Content write endpoint is unavailable (dev server required).' };
        const srcInfo = sources().find((s) => s.id === source || s.root === source);
        if (!srcInfo?.writable) return { ok: false, reason: `Source "${source}" is read-only.` };
        if (!pack || !name) return { ok: false, reason: 'Pack id and scene name are required.' };

        const cleanName = String(name).replace(/\.scene\.json$/i, '').replace(/^\/+|\/+$/g, '');
        const encodedName = cleanName.split('/').filter(Boolean).map(encodeURIComponent).join('/');
        const url = `${write.endpoint}/${encodeURIComponent(srcInfo.id)}/${encodeURIComponent(pack)}/${encodedName}.scene.json`;
        const headers = { 'Content-Type': 'application/json' };
        if (createOnly) headers['If-None-Match'] = '*';
        const response = await globalThis.fetch(url, {
          method  : 'PUT',
          headers,
          body    : JSON.stringify(data, null, 2),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) return { ok: false, reason: body?.error ?? `HTTP ${response.status}` };
        return { ok: true, sceneId: index().idOf(pack, cleanName), url: body.path ?? url, pack, name: cleanName };
      },
      onChange : (fn) => ctx.service.get(ctx.settings.get('watchService'))?.(fn) ?? (() => {}),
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
