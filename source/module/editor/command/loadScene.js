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

      const popup  = ctx.service.get('popup');
      const scenes = content.scenes();
      if (popup && scenes.length) {
        const sources = new Map(content.sources().map((item) => [item.id, item.label]));
        const open    = world.sceneId();
        const res = await popup.open('confirm', {
          title          : ctx.settings.get('title'),
          confirmLabel   : ctx.settings.get('loadLabel'),
          secondaryLabel : ctx.settings.get('localLabel'),
          fields : [{
            id      : 'scene',
            label   : ctx.settings.get('pickLabel'),
            value   : scenes.some((item) => item.id === open) ? open : scenes[0].id,
            options : scenes.map((item) => ({ value: item.id, label: `${item.pack} / ${item.name} (${sources.get(item.source) ?? item.source})` })),
          }],
        });
        if (!res?.value?.confirmed && !res?.value?.secondary) return { cancelled: true };
        if (res.value.confirmed) {
          const sceneId = res.value.values?.scene;
          api.selection.set([]);
          const ok = await world.loadScene(sceneId);
          return { loaded: ok, sceneId };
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
