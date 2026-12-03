import path from 'node:path';

export function fileWatch(server, { paths, shouldReload, onInvalidate, virtualIds = [], delay = 50 }) {
  server.watcher.add(paths);

  let timer;
  const trigger = (file, event) => {
    if (!shouldReload(path.resolve(file), event)) return;

    clearTimeout(timer);
    timer = setTimeout(() => {
      onInvalidate?.();
      for (const id of virtualIds) {
        const mod = server.moduleGraph.getModuleById(id);
        if (mod) server.moduleGraph.invalidateModule(mod);
      }
      server.ws.send({ type: 'full-reload' });
    }, delay);
  };

  for (const event of ['add', 'unlink', 'change']) {
    server.watcher.on(event, (file) => trigger(file, event));
  }
}
