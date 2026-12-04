// Runs one call of a plugin for a host and never throws. Returns { ok: true, result } or { ok: false, reason }.
// The result is awaited, so a plugin may return a promise. Hosts use it to run an action, a command or a popup build,
// so one broken plugin cannot break the caller.
//
//   fn   () => any, the call to make
//   log  optional logger (ctx.log); a failure is logged at error level
//   name optional words for the log line ('action "toggle"')
export async function callSafe(fn, { log = null, name = 'call' } = {}) {
  try {
    return { ok: true, result: await fn() };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    log?.error(`${name} failed: ${reason}`);
    return { ok: false, reason };
  }
}
