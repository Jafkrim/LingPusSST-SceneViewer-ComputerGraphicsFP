// Glue every host needs: keep the plugins of some kinds activated while their app mode is current.
// The kernel stops a plugin when the mode leaves its appModes, but only the host knows how to start one again, so a host
// creates one tracker in activate() and calls start(). Updates are serialised, so a quick double mode change cannot overlap.
//
//   kinds  one plugin kind or a list ('mode', ['system', 'environment']); order of the list is activation order
//   api    what plugin.activate(ctx, api) receives: an object, or (handle) => object
//   pick   (handle) => boolean, for hosts that run one plugin of a kind (the chosen camera mode, the render style)
//   before (handle) => void, runs just before a plugin is activated (restoreState goes here)
export function pluginTrack(ctx, kinds, { api = {}, pick = null, before = null } = {}) {
  const kindList = [kinds].flat();
  const live     = new Map();   // plugin id -> { handle, value }: activated by this tracker and not pruned yet
  let queue      = Promise.resolve();

  const all = () => kindList.flatMap((kind) => ctx.plugins(kind));

  async function run() {
    const handles = all();
    const wanted  = new Set(handles.filter((handle) => !pick || pick(handle)).map((handle) => handle.id));

    for (const handle of handles) {
      if (handle.active && !wanted.has(handle.id)) handle.deactivate();
    }
    for (const [id, item] of live) {
      if (!item.handle.active) live.delete(id);
    }
    for (const handle of handles) {
      if (handle.active || !wanted.has(handle.id)) continue;

      before?.(handle);
      const value = await handle.activate(typeof api === 'function' ? api(handle) : api);
      if (handle.active) live.set(handle.id, { handle, value });
    }
  }

  const sync = () => (queue = queue.then(run, run));

  return {
    sync,

    // call in activate(): syncs now and again on every mode change; after() runs once each sync is done
    async start(after = null) {
      const step = () => sync().then(() => after?.());
      ctx.on('mode:changed', () => step().catch((error) => ctx.log.error(`plugin sync failed: ${error.message}`)));
      await step();
    },

    // plugins this tracker activated, including ones the kernel just stopped (read them before the next sync to save their state)
    seen    : () => [...live.values()].map((item) => item.handle),
    entries : () => [...live.values()].filter((item) => item.handle.active),
    update  : (frame) => { for (const { handle } of live.values()) if (handle.active && handle.has('update')) handle.update(frame); },
    clear   : () => live.clear(),
  };
}
