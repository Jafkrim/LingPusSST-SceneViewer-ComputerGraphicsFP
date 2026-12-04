// The ctx one module or plugin receives. on / scope / guard / onChange end with the activation; services end with the module.
// plugins: (kind) => handles, given to hosts only; a plugin has no plugins of its own.
export function contextCreate(entry, { bus, services, session, settings, scopes, parts, mode, clock, lifetime, isFailed, plugins = null, log }) {
  const { id } = entry;
  let activation = null;
  const target = () => activation ?? lifetime;

  const ctx = Object.freeze({
    id,
    log,
    clock,
    session : session.open(id),

    settings: {
      get      : settings.get,
      set      : settings.set,
      reset    : settings.reset,
      all      : settings.all,
      onChange : (fn) => settings.onChange(fn, target()),
    },

    service: {
      provide : (name, api) => lifetime.add(services.provide(name, api, id)),
      get     : (name) => services.get(name),
      require : (name) => services.require(name, id),
    },

    on   : (type, fn) => bus.on(type, fn, target()),
    emit : (type, payload) => bus.emit(type, payload),

    scope: {
      add : (disposer) => target().add(disposer),
      get : (name) => scopes.get(name) ?? null,
      open(name) {
        scopes.get(name)?.close();

        const scope = target().open(name);
        scopes.set(name, scope);
        scope.add(() => { if (scopes.get(name) === scope) scopes.delete(name); });
        return scope;
      },
    },

    mode: {
      get current() { return mode.current(); },
      get params()  { return mode.params(); },
      request : (next, params, options) => mode.request(next, params, options),
      guard   : (fn) => mode.guard(fn, target()),
    },

    part: (name) => parts.get(name, mode.current(), (from) => !isFailed(from)),

    ...(plugins && { plugins }),
  });

  return {
    ctx,

    activate() {
      activation = lifetime.open('activation');
    },

    deactivate() {
      activation?.close();
      activation = null;
    },

    dispose() {
      activation = null;
      lifetime.close();
    },
  };
}
