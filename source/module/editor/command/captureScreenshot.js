// Hides viewport guides and editor overlays for 1 frame, renders a clean frame, and downloads a PNG.
function timestampSlug() {
  const d   = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function activate(ctx) {
  return {
    run(params = {}) {
      const rendering = ctx.service.require('rendering');
      const world     = ctx.service.require('world');
      const camera    = ctx.service.require('camera');
      const settings  = ctx.service.get('settings');
      const renderer  = rendering.renderer;
      if (!renderer || !world.scene || !camera.object) return { captured: false, reason: 'renderer unavailable' };

      const guideHandle = settings?.handle?.('world.viewportGuides') ?? null;
      const guideKeys   = ctx.settings.get('guideKeys') ?? [];
      const savedGuides = new Map();

      if (guideHandle) {
        for (const key of guideKeys) {
          savedGuides.set(key, Boolean(guideHandle.get(key)));
          if (savedGuides.get(key)) guideHandle.set(key, false);
        }
      }

      let dataUrl = null;
      try {
        // Render pure scene (no selectionOutline / transformGizmo editor overlays)
        renderer.render(world.scene, camera.object);
        const bloom = rendering.overlay?.('bloomGrade');
        bloom?.render?.();
        dataUrl = renderer.domElement.toDataURL(
          params.mimeType ?? ctx.settings.get('mimeType'),
          params.quality ?? ctx.settings.get('quality')
        );
      } finally {
        if (guideHandle) {
          for (const [key, prev] of savedGuides) {
            if (prev) guideHandle.set(key, true);
          }
        }
      }

      const sceneSlug = String(world.sceneName?.() || ctx.settings.get('filePrefix')).replace(/[^A-Za-z0-9_-]+/g, '-');
      const filename  = params.filename || `${sceneSlug}-${timestampSlug()}.png`;

      const link = document.createElement('a');
      link.href     = dataUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();

      ctx.log.info(`captured clean screenshot "${filename}"`);
      return { captured: true, filename };
    },
  };
}
