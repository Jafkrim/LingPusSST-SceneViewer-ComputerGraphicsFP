function downloadLocalJson(fileName, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = fileName;
  a.click();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function activate(ctx) {
  return {
    async run(params = {}) {
      const world   = ctx.service.require('world');
      const content = ctx.service.require('content');
      const popup   = ctx.service.get('popup');
      const get     = ctx.settings.get;

      let pack = params.pack ?? get('defaultPack');
      let name = params.name ?? (world.sceneName() || get('defaultName'));
      let mode = params.local ? 'local' : 'workspace';

      if (!params.silent && popup) {
        const currentId = world.sceneId();
        const writablePacks = content.packs().filter((p) => {
          const src = content.source(p.source);
          return src?.writable;
        });
        const idPack = currentId?.includes(':') ? currentId.split(':')[0] : null;
        const initialPack = (idPack && writablePacks.some((p) => p.id === idPack))
          ? idPack
          : (writablePacks[0]?.id ?? pack);

        const res = await popup.open('confirm', {
          title          : get('title'),
          confirmLabel   : get('saveLabel'),
          secondaryLabel : get('downloadLabel'),
          fields : [
            { id: 'pack', label: get('packLabel'), value: initialPack },
            { id: 'name', label: get('nameLabel'), value: name },
          ],
        });
        if (!res?.value?.confirmed && !res?.value?.secondary) return { cancelled: true };
        pack = res.value.values?.pack || initialPack;
        name = res.value.values?.name || name;
        if (res.value.secondary) mode = 'local';
      }

      world.setSceneName(name);
      const data = world.serialize();
      if (!data) throw new Error('Scene serializer is not active.');

      if (mode === 'local') {
        const fileName = `${name.replace(/\.scene\.json$/i, '')}${get('extension')}`;
        downloadLocalJson(fileName, data);
        ctx.emit('editor:sceneSaved', { mode: 'local', fileName, count: data.entities.length });
        return { mode: 'local', fileName };
      }

      const result = await content.saveScene({ source: 'user', pack, name, data });
      if (!result.ok) {
        if (popup) {
          const fallback = await popup.open('confirm', {
            title        : 'Workspace Save Unavailable',
            message      : `${result.reason} Download local ${get('extension')} file instead?`,
            confirmLabel : get('downloadLabel'),
          });
          if (fallback?.value?.confirmed) {
            const fileName = `${name.replace(/\.scene\.json$/i, '')}${get('extension')}`;
            downloadLocalJson(fileName, data);
            return { mode: 'local', fileName };
          }
        }
        throw new Error(result.reason);
      }
      ctx.emit('editor:sceneSaved', { mode: 'workspace', ...result, count: data.entities.length });
      return result;
    },
  };
}
