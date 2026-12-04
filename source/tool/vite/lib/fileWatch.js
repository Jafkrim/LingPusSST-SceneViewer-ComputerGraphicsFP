import path from 'node:path';

// onEvent (optional) sees every event first, for example to mark a cache stale without reloading the page
// reload: false still invalidates (the next page load sees the change) but does not reload the open page
// hot: true pushes the invalidated virtual modules to the open page as a hot update (the page does not reload; the modules must accept it)
export function fileWatch(server, { paths, shouldReload, onInvalidate, onEvent, virtualIds = [], delay = 50, reload = true, hot = false }) {
  server.watcher.add(paths);

  let timer;
  const trigger = (file, event) => {
    onEvent?.(path.resolve(file), event);
    if (!shouldReload(path.resolve(file), event)) return;

    clearTimeout(timer);
    timer = setTimeout(() => {
      onInvalidate?.();
      for (const id of virtualIds) {
        const mod = server.moduleGraph.getModuleById(id);
        if (!mod) continue;
        server.moduleGraph.invalidateModule(mod);
        if (hot && !reload) server.reloadModule(mod);
      }
      if (reload) server.ws.send({ type: 'full-reload' });
    }, delay);
  };

  for (const event of ['add', 'unlink', 'change']) {
    server.watcher.on(event, (file) => trigger(file, event));
  }
}
