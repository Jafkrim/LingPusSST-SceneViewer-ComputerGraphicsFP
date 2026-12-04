import { clockAdvance }     from './lib/clockAdvance.js';
import { contextCreate }    from './lib/contextCreate.js';
import { guardUnload }      from './lib/guardUnload.js';
import { launchKeep }       from './lib/launchKeep.js';
import { manifestRead }     from './lib/manifestRead.js';
import { modeCollect }      from './lib/modeCollect.js';
import { moduleImport }     from './lib/moduleImport.js';
import { moduleSort }       from './lib/moduleSort.js';
import { pageHook }         from './lib/pageHook.js';
import { pageReload }       from './lib/pageReload.js';
import { partCollect }      from './lib/partCollect.js';
import { savedFetch }       from './lib/savedFetch.js';
import { uiCheck }          from './lib/uiCheck.js';
import { settingsLayerSet } from './settingsResolve.js';
import busCreate            from './busCreate.js';
import logWrite             from './logWrite.js';
import loopRun              from './loopRun.js';
import modeSwitch           from './modeSwitch.js';
import moduleRun            from './moduleRun.js';
import pluginRun            from './pluginRun.js';
import scopeOpen            from './scopeOpen.js';
import serviceRegister      from './serviceRegister.js';
import sessionKeep          from './sessionKeep.js';
import settingsBind         from './settingsBind.js';
import settingsResolve      from './settingsResolve.js';
import settingsSave         from './settingsSave.js';

// The only entry of core. app/main.js passes the three virtual modules it imported.
// provide: { <service name>: <api> } services the app layer adds before any module runs (for example the content manifest).
// options: per-system overrides, e.g. { loopRun: { maxDelta: 0.05 } }. env: browser globals, replaceable in tests.
export default async function bootStart({ manifest, config = {}, saved = {}, provide = {}, options = {}, env = globalThis } = {}) {
  const { folder, name, idSeparator } = settingsResolve('userSettings', options.userSettings);
  const client = savedFetch({ endpoint: saved.endpoint ?? null, fetch: env.fetch?.bind(env), idSeparator });
  settingsLayerSet(await client.read(folder, name));

  const resolve = (system) => settingsResolve(system, options[system]);
  const boot  = resolve('bootStart');
  const loop  = resolve('loopRun');
  const modes = resolve('modeSwitch');
  const run   = resolve('moduleRun');

  const log      = logWrite(resolve('logWrite'), env);
  const coreLog  = log.tag('core');
  const warn     = (text) => coreLog.warn(text);

  const bus      = busCreate(resolve('busCreate'), { onError: (error, type) => coreLog.error(`handler of "${type}" threw: ${error.message}`) });
  const services = serviceRegister();
  for (const [name, api] of Object.entries(provide)) services.provide(name, api, boot.provideOwner);   // data the app layer hands in (virtual modules)
  const keep     = resolve('sessionKeep');
  const kept     = client.enabled ? (await client.collect(keep.folder))?.files ?? {} : {};   // the saved session, one request
  const session  = sessionKeep(keep, env, { saved: client, files: kept, idSeparator, warn: (text) => coreLog.warn(text) });
  const save     = settingsSave(resolve('settingsSave'), { saved: client, folder, log: coreLog });
  const store    = settingsBind(resolve('settingsBind'), { saved: client, save, folder, bus, log: coreLog });
  const clock    = clockAdvance({ timeScale: loop.timeScale });
  const scopes   = new Map();
  const scopeError = (error, scope) => coreLog.error(`disposer in scope "${scope}" threw: ${error.message}`);
  const launch   = launchKeep(session.open(boot.launchNamespace), boot.launchKey);

  const read    = manifestRead(manifest, { ...resolve('manifestRead'), phases: loop.phases, anyMode: modes.anyMode, warn });
  const entries = moduleSort(read.modules, loop.phases);
  const plugged = read.plugins;

  const found = modeCollect([...entries, ...plugged], { transitions: modes.transitions, phaseMap: modes.phases, phases: loop.phases, start: modes.start, anyMode: modes.anyMode });
  for (const id of found.unreachable) warn(`mode "${id}" is used but no transition leads to it`);
  for (const { mode, phase } of found.badPhases) warn(`modeSwitch.phases: "${mode}" lists unknown phase or mode "${phase}"`);
  if (!found.modes.includes(modes.start)) throw new Error(`[boot] start mode "${modes.start}" is not a known mode (${found.modes.join(', ')})`);

  const parts = partCollect(entries, { anyMode: modes.anyMode, warn });

  // default settings of a module: source/config/module/<host>[/<kind>/<file>]Settings.js, detected by sourceConfigScan
  const isPlain   = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const configs   = isPlain(config?.settings) ? config.settings : {};
  const moduleIds = new Set([...entries, ...plugged].map((entry) => entry.id));
  for (const id of Object.keys(configs)) {
    if (!moduleIds.has(id)) warn(`settings file for "${id}" has no module or plugin of that name`);
    else if (!isPlain(configs[id])) warn(`settings file of module "${id}" must export an object, ignored`);
  }
  const defaultsOf = (id) => (isPlain(configs[id]) ? configs[id] : {});

  // Settings with a ui description are opened now (the handles are shared with the modules, see settingsBind), so a settings screen
  // can read and change them at any time, also for modules that are not loaded in the current mode.
  const uiMap   = uiCheck(config?.ui, { settings: defaultsOf, moduleIds, warn });
  const handles = new Map(await Promise.all([...uiMap.keys()].map(async (id) => [id, await store.open(id, defaultsOf(id))])));
  const files   = (host, kind) => plugged.filter((entry) => entry.host === host && entry.kind === kind).sort((a, b) => a.index - b.index || (a.file < b.file ? -1 : 1)).map((entry) => entry.file);

  services.provide(boot.settingsService, Object.freeze({
    ids    : () => [...uiMap.keys()].sort(),
    ui     : (id) => structuredClone(uiMap.get(id) ?? {}),
    handle : (id) => handles.get(id) ?? null,
    files,
  }), 'core');

  // modeSwitch and moduleRun need each other; contexts only reach the machine after both exist
  let machine;
  let runner;
  let pluginsRunner;
  const modeFacade = {
    current : () => machine.current,
    params  : () => machine.params,
    request : (...args) => machine.request(...args),
    guard   : (fn, scope) => machine.guard(fn, scope),
  };

  const importer = moduleImport({ onProgress: (done, total) => bus.emit(run.progressEvent, { done, total }) });

  // a module (host) gets ctx.plugins(kind); a plugin does not (it has a host field)
  const contextFor = async (entry) =>
    contextCreate(entry, {
      bus, services, session, scopes, parts, clock,
      settings : await store.open(entry.id, defaultsOf(entry.id)),
      mode     : modeFacade,
      isFailed : (id) => runner.isFailed(id),
      plugins  : entry.host === undefined ? (kind) => pluginsRunner.list(entry.id, kind, machine.current) : null,
      log      : log.tag(entry.id),
      lifetime : scopeOpen(entry.id, scopeError),
    });

  pluginsRunner = pluginRun(resolve('pluginRun'), { entries: plugged, contextFor, bus, log: coreLog, anyMode: modes.anyMode });
  runner        = moduleRun(run, { entries, importer, contextFor, plugins: pluginsRunner, bus, log: coreLog, anyMode: modes.anyMode, phases: loop.phases });

  machine = modeSwitch(modes, {
    moduleRun : runner,
    bus,
    log       : coreLog,
    known     : new Set(found.modes),
    reload    : (mode, params) => {
      launch.write(mode, params);
      session.flush();
      save.flush();
      pageReload(env);
    },
  });

  const looper = loopRun(loop, {
    clock,
    env,
    log       : coreLog,
    active    : runner.active,
    mode      : () => machine.current,
    phasesFor : machine.phasesFor,
    onFail    : runner.fail,
    now       : () => env.performance.now(),
  });

  const unhook = [
    guardUnload(env, machine.guards, boot.unloadEvent),
    pageHook(env, boot.flushOn, () => { bus.emit(boot.flushEvent, {}); session.flush(); save.flush(); }),
  ];

  const launched  = launch.take();
  const knownMode = launched && found.modes.includes(launched.mode);
  if (launched && !knownMode) warn(`launch request for unknown mode "${launched.mode}" ignored`);

  const first = await machine.begin(knownMode ? launched.mode : modes.start, knownMode ? launched.params : {});
  if (!first.ok) throw new Error(`[boot] could not enter the first mode: ${first.reason}`);

  if (typeof env.requestAnimationFrame === 'function') looper.start();
  else warn('no requestAnimationFrame here: the loop is not started, call app.loop.tick(dt) to step it');

  return Object.freeze({
    bus,
    clock,
    log,
    session,
    mode     : machine,
    loop     : looper,
    modules  : runner,
    plugins  : pluginsRunner,
    service  : services,
    async dispose() {
      looper.stop();
      unhook.forEach((off) => off());
      await runner.dispose();
      session.dispose();
      save.flush();
    },
  });
}
