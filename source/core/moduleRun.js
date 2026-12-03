import { modeMatch }   from './lib/modeMatch.js';
import { moduleCheck } from './lib/moduleCheck.js';
import { moduleSort }  from './lib/moduleSort.js';

const message = (error) => (error instanceof Error ? error.message : String(error));

export default function moduleRun({ hooks, failedEvent }, { entries, importer, contextFor, bus, log, anyMode, phases }) {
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

  async function enter(mode) {
    let wanted = requiresPrune(alive(moduleSort(entries.filter((e) => modeMatch(e.appModes, mode, anyMode)), phases)));

    const loaded = await importer.loadAll(wanted.filter((e) => !records.get(e.id).instance));
    for (const { entry, module, error } of loaded) {
      const rec = records.get(entry.id);
      if (error) { fail(rec, 'load', error); continue; }

      const problem = hookCheck(module);
      if (problem.fail) { fail(rec, 'load', new Error(problem.fail)); continue; }
      if (problem.warn) log.warn(`module "${entry.id}": ${problem.warn}`);
      rec.instance = module;
    }
    wanted = requiresPrune(alive(wanted));

    const keep = new Set(wanted.map((e) => e.id));
    for (const rec of activeRecords().reverse()) {
      if (!keep.has(rec.entry.id)) deactivate(rec);
    }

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

    for (const e of wanted) {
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
    for (const e of entries) {
      if (!modeMatch(e.appModes, mode, anyMode)) continue;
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
