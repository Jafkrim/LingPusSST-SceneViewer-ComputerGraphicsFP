# Runtime API

What a module or plugin can use at runtime: the `ctx` object, services, bus events, parts, and browser console tools.

## ctx API

`ctx` is frozen. One instance exists per module or plugin.

| Member | Use |
| :--- | :--- |
| `ctx.id`, `ctx.log` (`debug` / `info` / `warn` / `error`), `ctx.clock` | Identity, logger, clock |
| `ctx.settings.get(name)` / `all()` / `set` / `reset` | Read and change settings. An unknown name throws. |
| `ctx.settings.onChange(fn)` | React to setting changes. Cleaned at deactivate. |
| `ctx.service.provide(name, api)` | Offer a service (host `init`). Ends with the module. |
| `ctx.service.get(name)` / `require(name)` | Use another feature's service. `get` returns null if missing. `require` throws. |
| `ctx.on(type, fn)` / `ctx.emit(type, payload)` | Bus. `on` is cleaned at deactivate. |
| `ctx.scope.add(disposer)` | Register cleanup. Runs at deactivate. |
| `ctx.scope.get(name)` / `open(name)` | Named scopes |
| `ctx.mode.current` / `params` / `request(next, params)` / `guard(fn)` | App mode info, mode change request, guard on mode change |
| `ctx.part(name)` | Items offered under a part name |
| `ctx.session` | Per-module saved memory (`saved/session/`) |
| `ctx.plugins(kind)` | **Hosts only.** Handles of plugins of a kind. |

Cleanup is automatic: register with `ctx.on`, `ctx.scope.add`, and `ctx.settings.onChange` in `activate`, and the kernel cleans up at `deactivate`.

## Talking to Other Features

A feature never imports another feature's file. It uses one of three channels.

| Channel | Use for | Example |
| :--- | :--- | :--- |
| Service | Ask a feature something | `ctx.service.require('spatial').groundAt(...)` |
| Bus event | Tell everyone something happened | `ctx.on('input:click', ...)`, `ctx.emit(...)` |
| Part | Add items into another module's list | `module.json`: `parts` (declare a named list) and `contributes` (add to someone's list), read by `ctx.part(name)` |

Part rules:

- An item without its own `appModes` follows its module's `appModes`.
- Contributing to an undeclared part, or declaring one name twice, only warns.

## Services

Provided by modules: `settings`, `input`, `world`, `spatial`, `camera`, `rendering`, `theme`, `content`, `hud`, `popup`, `interaction`, `editor`.

Provided by `app/main.js`: `content-manifest`, `content-watch`, `content-write`.

## Bus Events

| Feature | Events |
| :--- | :--- |
| Kernel | `mode:changed`, `settings:changed`, `module:failed`, `module:progress`, `bus:error`, `app:flush` |
| `theme` | `theme:applied` |
| `input` | `input:click`, `input:lockChanged`, `input:action`, `input:actionUp`, `input:wheel`, `input:pinch`, `input:pointerDown`, `input:pointerMove`, `input:pointerUp` |
| `world` | `world:sceneLoaded`, `world:sceneIdChanged`, `world:entityAdded`, `world:entityRemoved`, `world:transformUpdated`, `world:entityTransformed`, `world:environmentChanged`, `world:hdriChanged`, `world:timeOfDayChanged`, `world:setTimeOfDay`, `world:changed` |
| `camera` | `camera:modeChanged`, `camera:activeCameraChanged`, `camera:lensChanged` |
| `rendering` | `rendering:resized`, `rendering:viewModeChanged`, `rendering:reversedZChanged` |
| `interaction` | `interaction:focusChanged`, `interaction:ran` |
| `editor` | `editor:selectionChanged`, `editor:toolChanged`, `editor:spaceChanged`, `editor:panelVisibilityChanged`, `editor:hudChanged`, `editor:sceneSaved`, `editor:historyChanged` |

## module.json Keys

| Key | Meaning | Default |
| :--- | :--- | :--- |
| `name` | Display name | - |
| `appModes` | App modes the module runs in | Every mode |
| `phase` | `input`, `simulate`, `render`, or `ui` | `simulate` |
| `index` | Order inside the phase | 0 |
| `requires` | Module ids that must be active in the mode, otherwise the module is skipped with a message | - |
| `parts` | Named lists this module declares | - |
| `contributes` | Items this module adds to lists declared by others | - |

The wiring of every module is listed in [Architecture](architecture.md#modules).

## Browser Console Tools

Available while the dev server runs:

```js
lingpus.mode.current                       // 'menu' | 'playing' | 'paused' | 'editing'
lingpus.modules.status()                   // every module: idle | active | failed
lingpus.plugins.status()                   // every plugin: idle | ready | active | failed
lingpus.service.get('rendering').stats()   // geometries, textures, calls, triangles
```

A `failed` entry means the console already printed the reason.
