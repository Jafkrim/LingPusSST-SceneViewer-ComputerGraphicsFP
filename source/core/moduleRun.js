import { modeMatch }   from './lib/modeMatch.js';
import { moduleCheck } from './lib/moduleCheck.js';
import { moduleSort }  from './lib/moduleSort.js';

const message = (error) => (error instanceof Error ? error.message : String(error));

// plugins: the pluginRun of the same kernel. Hosts and their plugins are loaded together, and a host's plugins stop before it does.
export default function moduleRun({ hooks, failedEvent }, { entries, importer, contextFor, plugins, bus, log, anyMode, phases }) {
  const hookNames = new Set(Object.values(hooks));
  const records   = new Map(entries.map((entry) => [entry.id, { entry, status: 'idle', instance: null, handle: null, item: null, error: null, initDone: false }]));
  let list = [];

  const activeRecords = () =>
    moduleSort([...records.values()].filter((r) => r.status === 'active').map((r) => r.entry), phases).map((e) => records.get(e.id));

  const rebuild = () => {
    list = activeRecords().map((r) => r.item).filter(Boolean);
  };

  function deactivate(rec) {
    if (rec.item) rec.item.live = false;
    plugins.release(rec.entry.id);
    try {
      rec.instance[hooks.deactivate]?.(rec.handle.ctx);
    } catch (error) {
      log.error(`module "${rec.entry.id}" deactivate threw: ${message(error)}`);
    }
    rec.handle.deactivate();
    rec.item   = null;
    rec.status = 'inited';
  }

  function fail(rec, stage, error) {
    if (rec.status === 'failed') return;
    const { id } = rec.entry;

    if (rec.status === 'active') deactivate(rec);
    if (rec.initDone) {
      try {
        rec.instance[hooks.dispose]?.();
      } catch (disposeError) {
        log.error(`module "${id}" dispose threw: ${message(disposeError)}`);
      }
    }
    rec.handle?.dispose();

    rec.status = 'failed';
    rec.error  = { stage, message: message(error) };
    log.error(`module "${id}" failed during ${stage}: ${rec.error.message}`);
    bus.emit(failedEvent, { id, ...rec.error });
    rebuild();
  }

  // a module whose required modules are not part of this mode is skipped for this mode only
  function requiresPrune(wanted) {
    let kept = wanted;
    for (;;) {
      const ids     = new Set(kept.map((e) => e.id));
      const missing = kept.map((e) => [e, moduleCheck(e, ids)]).filter(([, why]) => why);
      if (!missing.length) return kept;

      for (const [, why] of missing) log.warn(`${why}; skipped`);
      const skip = new Set(missing.map(([e]) => e.id));
      kept = kept.filter((e) => !skip.has(e.id));
    }
  }

  function hookCheck(instance) {
    for (const key of Object.keys(instance)) {
      if (!hookNames.has(key)) return { warn: `unknown key "${key}" (hooks: ${[...hookNames].join(', ')})` };
    }
    for (const name of hookNames) {
      if (instance[name] !== undefined && typeof instance[name] !== 'function') return { fail: `"${name}" must be a function` };
    }
    return {};
  }

  const alive = (wanted) => wanted.filter((e) => records.get(e.id).status !== 'failed');

  // Activation order: the order of the phases, except that an interface module (phase "ui") whose required modules are already activated goes first, so the
  // menu is on screen while the world, the scene and the renderer are still starting (they are slow on the first load). Frame order is not changed (see rebuild).
  function activationOrder(wanted) {
    const placed = new Set(records ? [...records.values()].filter((r) => r.status === 'active').map((r) => r.entry.id) : []);
    const early  = [];
    const rest   = [...wanted];
    for (let moved = true; moved;) {
      moved = false;
      for (const e of rest) {
        if (e.phase !== 'ui' || !(e.requires ?? []).every((id) => placed.has(id))) continue;
        early.push(e);
        placed.add(e.id);
        rest.splice(rest.indexOf(e), 1);
        moved = true;
        break;
      }
    }
    return [...early, ...rest];
  }

  async function enter(mode) {
    let wanted = requiresPrune(alive(moduleSort(entries.filter((e) => modeMatch(e.appModes, mode, anyMode)), phases)));

    const hostIds = (list) => new Set(list.map((e) => e.id));
    const loaded  = await importer.loadAll([
      ...wanted.filter((e) => !records.get(e.id).instance),
      ...plugins.entriesFor(mode, hostIds(wanted)),
    ]);

    for (const { entry, module, error } of loaded) {
      if (plugins.owns(entry)) continue;

      const rec = records.get(entry.id);
      if (error) { fail(rec, 'load', error); continue; }

      const instance = module?.default ?? module;
      const problem  = hookCheck(instance);
      if (problem.fail) { fail(rec, 'load', new Error(problem.fail)); continue; }
      if (problem.warn) log.warn(`module "${entry.id}": ${problem.warn}`);
      rec.instance = instance;
    }
    wanted = requiresPrune(alive(wanted));

    const keep = hostIds(wanted);
    plugins.sync(mode, keep);
    for (const rec of activeRecords().reverse()) {
      if (!keep.has(rec.entry.id)) deactivate(rec);
    }

    await plugins.open(mode, keep, loaded.filter(({ entry }) => plugins.owns(entry)));

    const fresh = wanted.filter((e) => records.get(e.id).status === 'idle');
    await Promise.all(fresh.map(async (e) => {
      const rec = records.get(e.id);
      try {
        rec.handle = await contextFor(e);
      } catch (error) {
        fail(rec, 'context', error);
      }
    }));

    for (const e of fresh) {
      const rec = records.get(e.id);
      if (rec.status === 'failed') continue;
      try {
        await rec.instance[hooks.init]?.(rec.handle.ctx);
        rec.initDone = true;
        rec.status   = 'inited';
      } catch (error) {
        fail(rec, 'init', error);
      }
    }

    for (const e of activationOrder(wanted)) {
      const rec = records.get(e.id);
      if (rec.status !== 'inited') continue;
      try {
        rec.handle.activate();
        await rec.instance[hooks.activate]?.(rec.handle.ctx);
        rec.status = 'active';
        rec.item   = typeof rec.instance[hooks.update] === 'function'
          ? { id: e.id, phase: e.phase, live: true, update: (frame) => rec.instance[hooks.update](frame) }
          : null;
      } catch (error) {
        fail(rec, 'activate', error);
      }
    }

    rebuild();
  }

  function preload(mode) {
    const hosts = entries.filter((e) => modeMatch(e.appModes, mode, anyMode));

    for (const e of [...hosts, ...plugins.entriesFor(mode, new Set(hosts.map((h) => h.id)))]) {
      importer.load(e).catch((error) => log.debug(`prefetch of "${e.id}" failed: ${message(error)}`));
    }
  }

  async function dispose() {
    for (const rec of activeRecords().reverse()) deactivate(rec);

    for (const e of [...entries].reverse()) {
      const rec = records.get(e.id);
      if (rec.initDone && rec.status !== 'failed') {
        try {
          await rec.instance[hooks.dispose]?.();
        } catch (error) {
          log.error(`module "${e.id}" dispose threw: ${message(error)}`);
        }
      }
      rec.handle?.dispose();
    }
    plugins.dispose();
    rebuild();
  }

  return {
    enter,
    preload,
    dispose,
    active   : () => list,
    fail     : (id, error) => { const rec = records.get(id); if (rec) fail(rec, 'update', error); },
    isFailed : (id) => records.get(id)?.status === 'failed',
    status   : () => [...records.values()].map((r) => ({ id: r.entry.id, status: r.status, error: r.error })),
  };
}
