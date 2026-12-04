import { modeMatch }    from './lib/modeMatch.js';
import { pluginCheck }  from './lib/pluginCheck.js';

const message = (error) => (error instanceof Error ? error.message : String(error));
const text    = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Plugins: files in a host's plugin folders. The kernel loads them with their host, makes one ctx each, and hands the host
// handles through ctx.plugins(kind). The host decides when to call a hook; the kernel isolates errors and ends scopes.
export default function pluginRun({ metaKeys, hooks, maxErrors, failedEvent }, { entries, contextFor, bus, log, anyMode }) {
  const records = new Map(entries.map((entry) => [entry.id, { entry, module: null, context: null, handle: null, status: 'idle', counts: {}, error: null }]));

  const inMode = (rec, mode, hostIds) => hostIds.has(rec.entry.host) && modeMatch(rec.entry.appModes, mode, anyMode);
  const order  = (a, b) => a.entry.index - b.entry.index || text(a.entry.id, b.entry.id);

  function stop(rec) {
    if (rec.status !== 'active') return;
    try {
      rec.module[hooks.deactivate]?.(rec.context.ctx);
    } catch (error) {
      log.error(`plugin "${rec.entry.id}" ${hooks.deactivate} threw: ${message(error)}`);
    }
    rec.context.deactivate();
    rec.status = 'ready';
  }

  function fail(rec, stage, error) {
    if (rec.status === 'failed') return;

    stop(rec);
    rec.context?.dispose();
    rec.status = 'failed';
    rec.error  = { stage, message: message(error) };
    log.error(`plugin "${rec.entry.id}" failed during ${stage}: ${rec.error.message}`);
    bus.emit(failedEvent, { id: rec.entry.id, host: rec.entry.host, ...rec.error });
  }

  // one hook call: hook(ctx, ...args). Sync or async errors are caught; the role's error budget decides when the plugin fails.
  function call(rec, role, args) {
    if (rec.status === 'failed' || !rec.handle) return undefined;
    if (role === 'update' && rec.status !== 'active') return undefined;
    if (role === 'deactivate') {
      stop(rec);
      return undefined;
    }
    if (role === 'activate') {
      if (rec.status === 'active') { log.warn(`plugin "${rec.entry.id}" is already active`); return undefined; }
      rec.context.activate();
      rec.status = 'active';
    }

    const fn   = rec.module[hooks[role]];
    const done = () => { rec.counts[role] = 0; };
    const bad  = (error) => {
      rec.counts[role] = (rec.counts[role] ?? 0) + 1;
      log.error(`plugin "${rec.entry.id}" ${hooks[role]} threw: ${message(error)}`);
      if (role === 'activate') { rec.context.deactivate(); rec.status = 'ready'; }   // never active: no deactivate hook, just end its scope
      if (rec.counts[role] >= (maxErrors[role] ?? Infinity)) fail(rec, role, error);
      return undefined;
    };

    if (typeof fn !== 'function') return undefined;
    try {
      const out = fn(rec.context.ctx, ...args);
      if (out && typeof out.then === 'function') return out.then((value) => { done(); return value; }, bad);
      done();
      return out;
    } catch (error) {
      return bad(error);
    }
  }

  function handleCreate(rec) {
    const { entry } = rec;
    const handle = {
      id       : entry.id,
      host     : entry.host,
      kind     : entry.kind,
      file     : entry.file,
      index    : entry.index,
      appModes : [...entry.appModes],
      ctx      : rec.context.ctx,
      has      : (role) => typeof rec.module[hooks[role]] === 'function',
      get active() { return rec.status === 'active'; },
    };
    for (const role of Object.keys(hooks)) handle[role] = (...args) => call(rec, role, args);
    return Object.freeze(handle);
  }

  return {
    // plugins of the given hosts that run in the mode and still need their code loaded
    entriesFor: (mode, hostIds) =>
      [...records.values()].filter((rec) => rec.status === 'idle' && inMode(rec, mode, hostIds)).map((rec) => rec.entry),

    owns: (entry) => records.has(entry.id),

    // plugins that stay but no longer belong to the mode (or whose host left) are deactivated, last first
    sync(mode, hostIds) {
      for (const rec of [...records.values()].sort(order).reverse()) {
        if (rec.status === 'active' && !inMode(rec, mode, hostIds)) stop(rec);
      }
    },

    // takes the load results of this mode, then makes a ctx and a handle for every loaded plugin of the surviving hosts
    async open(mode, hostIds, results) {
      for (const { entry, module, error } of results) {
        const rec = records.get(entry.id);
        if (!rec || rec.status !== 'idle') continue;

        if (error) { fail(rec, 'load', error); continue; }
        const verdict = pluginCheck(module, entry, { metaKeys, hooks });
        if (verdict.fail) { fail(rec, 'load', new Error(verdict.fail)); continue; }
        for (const warning of verdict.warns) log.warn(`plugin "${entry.id}": ${warning}`);

        rec.module = module;
        rec.status = 'loaded';
      }

      const pending = [...records.values()].filter((rec) => rec.status === 'loaded' && inMode(rec, mode, hostIds));
      await Promise.all(pending.map(async (rec) => {
        try {
          rec.context = await contextFor(rec.entry);
          rec.handle  = handleCreate(rec);
          rec.status  = 'ready';
        } catch (error) {
          fail(rec, 'context', error);
        }
      }));
    },

    // the handles a host sees: loaded, not failed, in the mode, ordered by index then id
    list: (hostId, kind, mode) =>
      [...records.values()]
        .filter((rec) => rec.handle && rec.status !== 'failed' && rec.entry.host === hostId && (kind === undefined || rec.entry.kind === kind) && modeMatch(rec.entry.appModes, mode, anyMode))
        .sort(order)
        .map((rec) => rec.handle),

    // a host stops: its active plugins are deactivated first
    release(hostId) {
      for (const rec of [...records.values()].sort(order).reverse()) {
        if (rec.entry.host === hostId) stop(rec);
      }
    },

    dispose() {
      for (const rec of [...records.values()].sort(order).reverse()) {
        stop(rec);
        rec.context?.dispose();
      }
    },

    status: () => [...records.values()].map((rec) => ({ id: rec.entry.id, host: rec.entry.host, kind: rec.entry.kind, status: rec.status, error: rec.error })),
  };
}
