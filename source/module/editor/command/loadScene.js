async function pickLocalJsonFile(extension) {
  if (typeof globalThis.showOpenFilePicker === 'function') {
    const [handle] = await globalThis.showOpenFilePicker({
      multiple : false,
      types    : [{ description: `Scene (${extension})`, accept: { 'application/json': [extension, '.json'] } }],
    });
    const file = await handle.getFile();
    return { fileName: file.name, text: await file.text() };
  }
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type   = 'file';
    inp.accept = `${extension},.json`;
    inp.addEventListener('change', async () => {
      const file = inp.files?.[0];
      if (!file) { resolve(null); return; }
      resolve({ fileName: file.name, text: await file.text() });
    });
    inp.addEventListener('cancel', () => resolve(null));
    inp.addEventListener('error', reject);
    inp.click();
  });
}

export function activate(ctx, api) {
  return {
    async run(params = {}) {
      const world   = ctx.service.require('world');
      const content = ctx.service.require('content');

      if (params.sceneId) {
        api.selection.set([]);
        const ok = await world.loadScene(params.sceneId);
        return { loaded: ok, sceneId: params.sceneId };
      }

      if (params.logicalPath) {
        const asset = content.asset(params.logicalPath);
        const match = content.scenes().find((s) => params.logicalPath.endsWith(`/${s.fileName}`) || s.url === asset?.url);
        if (match) {
          api.selection.set([]);
          const ok = await world.loadScene(match.id);
          return { loaded: ok, sceneId: match.id };
        }
        if (asset?.url) {
          const res  = await globalThis.fetch(asset.url, { cache: 'no-store' });
          const json = await res.json();
          api.selection.set([]);
          const ok = await world.loadSceneData(json, { name: asset.name });
          return { loaded: ok, logicalPath: params.logicalPath };
        }
      }

      try {
        const picked = await pickLocalJsonFile(ctx.settings.get('extension'));
        if (!picked) return { cancelled: true };
        const json = JSON.parse(picked.text);
        const fallbackName = picked.fileName.replace(/\.scene\.json$/i, '').replace(/\.json$/i, '');
        api.selection.set([]);
        const ok = await world.loadSceneData(json, { name: json.name || fallbackName });
        return { loaded: ok, fileName: picked.fileName };
      } catch (err) {
        if (err?.name === 'AbortError') return { cancelled: true };
        throw err;
      }
    },
  };
}
