import { guardAsk }        from './lib/guardAsk.js';
import { transitionCheck } from './lib/transitionCheck.js';

export default function modeSwitch({ start, transitions, phases, changedEvent, prefetch, prefetchDelay }, { moduleRun, bus, log, reload, known }) {
  const guards = new Set();
  let current = null;
  let params  = {};
  let busy    = false;
  let pending = null;   // the mode the running change goes to, so a second request for it is not a conflict

  const refuse = (reason) => {
    log.warn(`mode change refused: ${reason}`);
    return { ok: false, reason };
  };

  async function switchTo(mode, nextParams) {
    const before = { current, params };
    current = mode;
    params  = nextParams;
    try {
      await moduleRun.enter(mode);
    } catch (error) {
      current = before.current;
      params  = before.params;
      throw error;
    }
  }

  function prefetchPlan(mode) {
    for (const target of Object.hasOwn(prefetch, mode) ? prefetch[mode] : []) {
      setTimeout(() => moduleRun.preload(target), prefetchDelay);
    }
  }

  async function run(mode, nextParams, { check, reload: wantReload = false }) {
    // two inputs can ask for the same change in one moment (a key and a pointer lock loss): the second one is already being served
    if (busy && mode === pending) {
      log.debug(`mode change to "${mode}" is already running`);
      return { ok: true, pending: true };
    }
    if (busy) return refuse('a mode change is already running');
    if (!known.has(mode)) return refuse(`unknown mode "${mode}"`);
    if (check && mode === current) {
      log.debug(`already in "${mode}"`);
      return { ok: true, unchanged: true };
    }

    const from = current;
    if (check) {
      const verdict = transitionCheck(transitions, from, mode);
      if (!verdict.ok) return refuse(verdict.reason);
    }

    busy    = true;
    pending = mode;
    try {
      if (check) {
        const answer = await guardAsk(guards, { from, to: mode, params: nextParams, reload: wantReload });
        if (!answer.allow) return refuse(answer.reason);
      }
      if (wantReload) {
        reload(mode, nextParams);
        return { ok: true, reloading: true };
      }

      await switchTo(mode, nextParams);
      bus.emit(changedEvent, { from, to: mode, params: nextParams });
      prefetchPlan(mode);
      return { ok: true };
    } finally {
      busy    = false;
      pending = null;
    }
  }

  return {
    guards,
    get current() { return current; },
    get params()  { return params; },
    get start()   { return start; },

    phasesFor: (mode) => (Object.hasOwn(phases, mode) ? phases[mode] : null),

    guard(fn, scope) {
      guards.add(fn);
      const off = () => guards.delete(fn);
      scope?.add(off);
      return off;
    },

    // first entry (boot or after a reload launch): no transition check, no guards
    begin   : (mode, nextParams = {}) => run(mode, nextParams, { check: false }),
    request : (mode, nextParams = {}, options = {}) => run(mode, nextParams, { check: true, ...options }),
  };
}
