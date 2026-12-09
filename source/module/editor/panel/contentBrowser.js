// Bottom docked Content Browser: live content.tree()/assets(), lazy 3D thumbnails, search/filters, double-click open/spawn, drag-to-viewport.
import { assetGridCreate }   from '../../../ui-kit/widget/assetGridCreate.js';
import { assetPreviewCreate } from '../lib/assetPreview.js';

export const index = 30;

const PLACEABLE_EXTS = new Set(['.glb', '.gltf', '.prefab.json']);

export function activate(ctx) {
  return {
    title : ctx.settings.get('title'),
    slot  : 'bottom',
    build() {
      const content = ctx.service.require('content');
      const editor  = ctx.service.require('editor');
      const world   = ctx.service.require('world');

      const preview = assetPreviewCreate({
        content,
        size      : ctx.settings.get('previewResolution'),
        dracoPath : ctx.settings.get('dracoDecoderPath'),
      });

      const grid = assetGridCreate({
        title           : ctx.settings.get('title'),
        dragThresholdPx : ctx.settings.get('assetDragThreshold'),
        async onActivate(item) {
          if (item.ext === '.scene.json') {
            await editor.run('loadScene', { logicalPath: item.logicalPath });
          } else if (item.ext === '.hdr' || item.ext === '.exr') {
            await world.setHdri(item.logicalPath);
          } else if (PLACEABLE_EXTS.has(item.ext)) {
            const spawned = await world.spawnAsset(item.logicalPath);
            if (spawned) editor.selection.set([spawned.data.id]);
          }
        },
        onHoverAsset(item) {
          preview.request(item).then((url) => { if (url) grid.setThumbnail(item.logicalPath, url); });
        },
        onDragStart({ item, clientX, clientY }) {
          if (!PLACEABLE_EXTS.has(item.ext)) return;
          editor.placement.start({ kind: 'asset', logicalPath: item.logicalPath }, clientX, clientY);
        },
        onDragMove({ clientX, clientY }) {
          editor.placement.move(clientX, clientY);
        },
        onDragEnd({ clientX, clientY, cancelled }) {
          editor.placement.end({ clientX, clientY, cancelled });
        },
      });

      const refresh = () => {
        const assets = content.assets();
        grid.setContent({ tree: content.tree(), assets });
        for (const item of assets.slice(0, 24)) {
          preview.request(item).then((url) => { if (url) grid.setThumbnail(item.logicalPath, url); });
        }
      };

      refresh();
      const unsubWatch = content.onChange(refresh);

      ctx.scope.add(() => {
        unsubWatch?.();
        preview.dispose();
        grid.dispose();
      });

      return grid.root;
    },
  };
}
