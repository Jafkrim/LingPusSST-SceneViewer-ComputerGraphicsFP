# ctx API

[← Back to README](../README.md)

`ctx` is frozen, one per module or plugin.

| Member | Use |
| :--- | :--- |
| `ctx.id`, `ctx.log` (`debug/info/warn/error`), `ctx.clock` | Identity, logger, clock |
| `ctx.settings.get(name)` / `all()` / `set` / `reset` | Read settings. An unknown name throws. |
| `ctx.settings.onChange(fn)` | React to setting changes. Cleaned at deactivate. |
| `ctx.service.provide(name, api)` | Offer a service (host `init`). Ends with the module. |
| `ctx.service.get(name)` / `require(name)` | Use another feature's service. `get` returns null if missing. `require` throws. |
| `ctx.on(type, fn)` / `ctx.emit(type, payload)` | Bus. `on` is cleaned at deactivate. |
| `ctx.scope.add(disposer)` | Register cleanup. Runs at deactivate. |
| `ctx.scope.get(name)` / `open(name)` | Named scopes |
| `ctx.mode.current` / `params` / `request(next, params)` / `guard(fn)` | App mode info, mode change request, guard on mode change |
| `ctx.part(name)` | Items offered under a part name ([parts](featureCommunication.md#parts)) |
| `ctx.session` | Per-module saved memory (`saved/session/`) |
| `ctx.plugins(kind)` | **Hosts only.** Handles of plugins of a kind. |
