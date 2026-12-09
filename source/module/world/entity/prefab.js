// Entity builder for prefab JSON assets ({ type: 'prefab', path: '<logicalPath>' }).
import { Group } from 'three';
import { transformApply } from '../lib/transformKeep.js';

export const activate = (ctx, { store }) => ({
  async build(entity) {
    const asset   = entity.asset ?? {};
    const path    = asset.path ?? asset.logicalPath;
    const content = ctx.service.get('content');
    const url     = (path ? content?.asset(path)?.url : null) ?? asset.url ?? path;
    if (!url) throw new Error(`prefab entity "${entity.id}" has no resolvable url or path`);

    const res = await globalThis.fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const prefab = await res.json();

    const group = new Group();
    group.name = entity.name ?? prefab.name ?? 'Prefab';
    const partBuilder = store.builder('model');

    for (const child of prefab.children ?? []) {
      const childPath = child.path ?? child.logicalPath;
      if (!childPath || !partBuilder) continue;
      const obj = await partBuilder.build({
        id    : `${entity.id}:${child.name ?? 'part'}`,
        name  : child.name ?? ctx.settings.get('defaultPartName'),
        asset : { type: 'model', path: childPath, noBatch: true },
      });
      if (!obj) continue;
      obj.name = child.name ?? ctx.settings.get('defaultPartName');
      transformApply(obj, child.transform);
      group.add(obj);
    }
    return group;
  },
});
