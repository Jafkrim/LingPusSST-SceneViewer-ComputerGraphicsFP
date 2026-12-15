// Saves the scene into a writable content pack, or downloads it as a file.
//   params.dialog true  : always ask for pack and name (Save As)
//   params.pack, name   : save there without asking
//   params.local true   : download the file only
//   no params           : save over the scene that is open when its pack is writable, otherwise ask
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
  const cleanName = (name) => String(name ?? '').trim().replace(/\.scene\.json$/i, '').replace(/^\/+|\/+$/g, '');

  return {
    async run(params = {}) {
      const world   = ctx.service.require('world');
      const content = ctx.service.require('content');
      const popup   = ctx.service.get('popup');
      const get     = ctx.settings.get;
      const pattern = new RegExp(get('namePattern'));

      const currentId = world.sceneId();
      const current   = currentId ? content.scene(currentId) : null;
      const packs     = content.packs().filter((item) => item.writable);
      const sources   = new Map(content.sources().map((item) => [item.id, item]));

      let pack   = params.pack ?? null;
      let name   = params.name ?? null;
      let local  = Boolean(params.local);
      let asked  = false;

      if (!local && !pack && !name && current?.writable && params.dialog !== true) {
        pack = current.pack;
        name = current.name;
      }

      if (!local && (!pack || !name)) {
        if (!popup || !packs.length) {
          local = true;
        } else {
          const startPack = [current?.pack, get('defaultPack')].find((id) => packs.some((item) => item.id === id)) ?? packs[0].id;
          const notices   = [...new Set(packs.map((item) => sources.get(item.source)?.notice).filter(Boolean))].join(' ');
          let   problem   = '';
          let   draft     = { pack: startPack, name: cleanName(world.sceneName()) || get('defaultName') };

          for (;;) {
            const res = await popup.open('confirm', {
              title          : get('title'),
              message        : [problem, notices].filter(Boolean).join(' '),
              confirmLabel   : get('saveLabel'),
              secondaryLabel : get('downloadLabel'),
              fields : [
                { id: 'pack', label: get('packLabel'), value: draft.pack, options: packs.map((item) => ({ value: item.id, label: `${item.name} (${sources.get(item.source)?.label ?? item.source})` })) },
                { id: 'name', label: get('nameLabel'), value: draft.name },
              ],
            });
            if (!res?.value?.confirmed && !res?.value?.secondary) return { cancelled: true };
            draft = { pack: res.value.values?.pack || draft.pack, name: cleanName(res.value.values?.name) };
            if (res.value.secondary) { local = true; break; }
            if (!pattern.test(draft.name)) { problem = get('nameRule'); continue; }

            const targetId = content.sceneId(draft.pack, draft.name);
            if (targetId !== currentId && content.scene(targetId)) {
              const sure = await popup.open('confirm', {
                title        : get('overwriteTitle'),
                message      : get('overwriteMessage').replace('{scene}', targetId),
                confirmLabel : get('overwriteLabel'),
              });
              if (!sure?.value?.confirmed) { problem = ''; continue; }
            }
            pack  = draft.pack;
            name  = draft.name;
            asked = true;
            break;
          }
        }
      }

      if (asked) world.setSceneName(name);
      const data = world.serialize();
      if (!data) throw new Error('Scene serializer is not active.');

      const fileBase = cleanName(local ? (name || world.sceneName()) : name).replace(/\//g, '-') || get('defaultName');
      const download = () => {
        const fileName = `${fileBase}${get('extension')}`;
        downloadLocalJson(fileName, data);
        ctx.emit('editor:sceneSaved', { mode: 'local', fileName, count: data.entities.length });
        return { mode: 'local', fileName };
      };
      if (local) return download();

      const target = packs.find((item) => item.id === pack);
      const result = await content.saveScene({ source: target?.source ?? get('defaultSource'), pack, name: cleanName(name), data });
      if (!result.ok) {
        if (popup) {
          const fallback = await popup.open('confirm', {
            title        : get('failTitle'),
            message      : `${result.reason} ${get('failMessage')}`,
            confirmLabel : get('downloadLabel'),
          });
          if (fallback?.value?.confirmed) return download();
        }
        throw new Error(result.reason);
      }
      world.setSceneId(result.sceneId);
      ctx.emit('editor:sceneSaved', { mode: 'workspace', ...result, count: data.entities.length });
      return result;
    },
  };
}
