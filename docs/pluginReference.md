# Plugin Reference

Contracts, file formats and APIs a plugin author needs.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## Plugin Contract per Host

The host defines what a plugin receives (`api`, 2nd argument of `activate`) and returns. Plugin id = file name inside its kind.

| Host / kind | `api` received | Plugin returns / must do | Notes |
| :--- | :--- | :--- | :--- |
| `camera/mode` | `{ pose, orthoHalfHeight: { get, set }, gizmoDragging(), requestFov(fov), fovTarget(), projection(), lens() }` (`pose` changed in place) | Optional `{ isNavigating?, canResetFov?, getTarget?, onExternalPose? }`. Never touch the camera object. Optional `serializeState`/`restoreState` for own data (crouch, orbit target). | Mode per app mode: setting `modeFor = { <app mode>: <file> }`. Per-mode settings read by the host: `start`, `onSwitchFrom` (`inherit` / `restore-own`), `useSpawn`, `action`, `keys` |
| `input/device` | `{ suspended(), press(code, ev), release(code, ev), look(dx, dy), wheel(payload, ev), pinch(delta), pointerDown(p), pointerMove(p, locked), pointerUp(p), clear() }` | Optional `{ lock: { request, release, active }, setCursorHidden?(hidden) }` | Other modules add keys with `input.bind(action, codes)` |
| `world/entity` | `{ scene, store }` | `{ build(entity) -> Object3D, catalog?(), defaultPosition?() }` | File name = asset `type` (`shape`/`light` default to `[0, 0, 0]`) |
| `world/collider` | `{ scene, store }` | `{ shapes(object) -> BufferGeometry[] }` in WORLD space | Static & batched proxies. Solid set builds BVH and disposes geometries |
| `world/system` | `{ scene, store }` | Work done in `activate`/`update`, optional `{ serialize? }` (`sceneSerialize`), cleanup by `ctx.scope` | Order by `index` (`sceneLoad` before `spatial`, which has `index = 10`) |
| `world/environment` | `{ scene, store }` | Same as system. Optional drop-in. Should register `{ id, label, getVisible, setVisible }` in `store.environments`. | e.g. `sky` sets `scene.background`; `viewportGuides` attaches/updates editor grids and registers in `store.guides`; cleanup in `ctx.scope.add` |
| `rendering/style` | `{ renderer, scene, camera }` (live getters) | `{ render(frame), resize?(w, h) }` | One runs: setting `style` |
| `rendering/viewMode` | `{ renderer, scene, camera }` (live getters) | Optional `{ beforeRender?(api), afterRender?(api) }` (and/or setup/restore in `activate`/`ctx.scope`) | One runs: setting `viewMode`. Bound keys `view.mode.1..6` switch modes at runtime |
| `rendering/postProcess` | `{ renderer, scene, camera }` (live getters) | `{ render(frame), resize?(w, h) }` | Runs after style, in `index` then id order. Must preserve frame (`renderer.autoClear = false`). Host calls module-exported `update(ctx, frame)` before render |
| `theme/preset` | `{}` | `{ id, name, tokens }` | One applies: setting `preset`. Host writes `--lp-*` CSS variables and emits `theme:applied` |
| `menu/screen` | `{ show(id), home(), refresh() }` | `{ build(options) -> element }` | `options.refresh` true = rebuilt, false = just opened. First screen per mode: setting `entry` |
| `content/source` | `{}` | `{ root, writable }` | `root` = folder under `content/`. Unusable result = warned and left out |
| `interaction/action` | `{}` | `{ run(target, params) }` | Run via `interaction.run(id, target, params)` -> `{ ok, result }` or `{ ok:false, reason }`, never throws |
| `hud/element` | `{}` | `{ build() -> element }` | Optional `update(ctx, frame)` each frame while shown. Mounted in setting `mount`. Not clickable |
| `popup/item` | `{}` | `{ build(params, { close(value) }) -> element }` | Open via `popup.open(id, params)`. Same id again closes the first. Settings: `mount`, `closeOnModeChange` |
| `editor/tool` | `{ selection }` | Work in `activate`/`update`/`ctx.on` | Only the chosen tool runs: setting `tool` |
| `editor/panel` | `{ selection }` | `{ title, slot, build(), dockMeta? }` (`slot`: `'top' \| 'right' \| 'bottom' \| 'overlay'`) | Host docks it via `panelDock` in a ui-kit layout inside setting `mount` |
| `editor/inspectorSection` | `{ selection }` | `{ title, supports(selection), build(selection) }` | Asked by `editor.sections(selection)` |
| `editor/command` | `{ selection }` | `{ run(params) }` | Run via `editor.run(id, params)` |

World host `store`: `info { id, name, hdri }`, `roots { entities, lighting }`, `entities Map id -> { data, object }`, `environments Map`, `guides`, `hdri`, `timeOfDay`, `batchPool`, `shadowFit`, `builder(type)`, `collider(name)`, `solids.add(object, colliderName, owner) -> remove()`, `spawnEntity`, `removeEntity`, `schemaVersion`, `spawnCategory`, `defaultSceneName`.

Collider choice per entity, in order: `asset.collision` -> setting `colliderByType[asset.type]` -> setting `colliderDefault`. No geometry = no solid.

## Plugin File Format

Plugin = one `.js` file in `source/module/<feature>/<kind>/`. Exports only:

| Export | Kind | Meaning |
| :--- | :--- | :--- |
| `appModes` | meta | App modes the plugin runs in. Omitted = host's `appModes`. |
| `index` | meta | Order inside the host (low first, then id). Default 0. |
| `activate(ctx, api)` | hook | Start. Return value is what the host defines (table above). |
| `update(ctx, frame)` | hook | Every frame. |
| `deactivate(ctx)` | hook | Stop. Usually not needed: scope cleans up. |
| `serializeState` / `restoreState` | hook | Keep own data between visits (host decides when, e.g. camera). |

- `appModes` and `index` must be **literals on their own line starting with `export const`**: the scanner reads the file text, not the module.
- Host `module.js` (default export) is different: `init(ctx)`, `activate(ctx)`, `update(frame)`, `deactivate(ctx)`, `dispose()`.
- Error isolation: `activate` error = plugin `failed`. 3 `update` errors in a row = `failed`. Other roles only log. A failed plugin never stops the app; the console prints why.

`frame` (one reused object, do not keep it): `frame, mode, dt, rawDt, elapsed, gameDt, gameElapsed, steps, stepDt, alpha`. Use `gameDt` for movement.

## Settings File Format

Path: `source/config/module/<feature>/<feature>Settings.js` (host) or `.../<feature>/<kind>/<file>Settings.js` (plugin).

```js
// <comment each key: what it is, unit, allowed values>
export default { size: 16 };                       // all defaults, plain data, no imports of logic
export const ui = {                                // optional: shows the key on the settings screen
  size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 },
};
```

| `ui` type | Required options |
| :--- | :--- |
| `slider` | `min`, `max` (`step` optional) |
| `number` | none enforced (`min`, `max`, `step` optional) |
| `checkbox` | - |
| `dropdown` | `options` |
| `readonly` | - |
| `color` | - |
| `keymap` | - |

- `type` is required; `label` is the text shown. Keys without a `ui` entry are not shown.
- A missing option or unknown type is reported at the settings screen (`fieldProblem`).
- Host file name must be exactly `<host>Settings.js`. A settings file without a matching host/plugin gives warning `settings-no-module`.
- Saved user changes use the same key names: `saved/config/<host>.json` or `<host>/<file>.json`. An unknown key throws `[settings] unknown setting`.
- World host: when a plugin's setting changes, that plugin restarts (joined after `restartDelay` ms) together with those listed in `restartAlso`. Plugins in `inPlace` are left running.

## ctx API

`ctx` is frozen, one per module/plugin.

| Member | Use |
| :--- | :--- |
| `ctx.id`, `ctx.log` (`debug/info/warn/error`), `ctx.clock` | Identity, logger, clock |
| `ctx.settings.get(name)` / `all()` / `set` / `reset` | Read settings. Unknown name throws. |
| `ctx.settings.onChange(fn)` | React to setting changes. Cleaned at deactivate. |
| `ctx.service.provide(name, api)` | Offer a service (host `init`). Ends with the module. |
| `ctx.service.get(name)` / `require(name)` | Use another feature's service. `get` -> null if missing. `require` -> throws. |
| `ctx.on(type, fn)` / `ctx.emit(type, payload)` | Bus. `on` cleaned at deactivate. |
| `ctx.scope.add(disposer)` | Register cleanup. Runs at deactivate. |
| `ctx.scope.get(name)` / `open(name)` | Named scopes |
| `ctx.mode.current` / `params` / `request(next, params)` / `guard(fn)` | App mode info, mode change request, guard on mode change |
| `ctx.part(name)` | Items offered under a part name (see below) |
| `ctx.session` | Per-module saved memory (`saved/session/`) |
| `ctx.plugins(kind)` | **Hosts only.** Handles of plugins of a kind. |

## Talking to Other Features

Never import another feature's file. Use one of:

| Way | Use for | Example |
| :--- | :--- | :--- |
| Service | Ask a feature something | `ctx.service.require('spatial').groundAt(...)` |
| Bus event | Tell everyone something happened | `ctx.on('input:click', ...)`, `ctx.emit(...)` |
| Part | Add items into another module's list | `module.json`: `parts` (declare a named list) / `contributes` (add to someone's list), read by `ctx.part(name)` |

Part rules: an item without its own `appModes` follows its module's `appModes`. Contributing to an undeclared part, or declaring one name twice, only warns.

Services: `settings`, `input`, `world`, `spatial`, `camera`, `rendering`, `theme`, `content`, `hud`, `popup`, `interaction`, `editor`. Provided by `app/main.js`: `content-manifest`, `content-watch`, `content-write`.

Bus events: `mode:changed`, `settings:changed`, `module:failed`, `module:progress`, `bus:error`, `app:flush`, `theme:applied`, `input:click`, `input:lockChanged`, `input:action`, `input:actionUp`, `input:wheel`, `input:pinch`, `input:pointerDown`, `input:pointerMove`, `input:pointerUp`, `world:sceneLoaded`, `world:entityAdded`, `world:entityRemoved`, `world:transformUpdated`, `world:entityTransformed`, `world:environmentChanged`, `world:hdriChanged`, `world:timeOfDayChanged`, `world:setTimeOfDay`, `world:activateCameraPreset`, `world:cameraPresetStateChanged`, `world:changed`, `camera:modeChanged`, `camera:activeCameraChanged`, `camera:lensChanged`, `rendering:resized`, `rendering:viewModeChanged`, `rendering:reversedZChanged`, `interaction:focusChanged`, `interaction:ran`, `editor:selectionChanged`, `editor:toolChanged`, `editor:spaceChanged`, `editor:panelVisibilityChanged`, `editor:hudChanged`, `editor:sceneSaved`, `editor:historyChanged`.

`module.json` keys: `appModes` (default every mode), `phase` (`input` | `simulate` | `render` | `ui`, default `simulate`), `index` (default 0), `requires` (module ids that must be active in the mode, else the module is skipped with a message), `parts`, `contributes`, `name`.

## Import Rules

Enforced by `npm run check` (`source/config/checkSettings.js`).

| Layer | May import | npm packages | `virtual:` | Browser globals |
| :--- | :--- | :--- | :--- | :--- |
| `app` | core, config, shared, ui-kit | any | yes | yes |
| `core` | core, config, shared | none | no | no |
| `config` | config | none | no | no |
| `module` | shared, ui-kit, **own feature `lib/` only** | any | no | yes |
| `shared` | shared | none | no | no |
| `ui-kit` | ui-kit, shared | any | no | yes |
| `tool` | tool, config | any (+ `node:`) | no | no |

---

Previous: [Extending the Engine](extendingEngine.md) | Next: [Content Guide](contentGuide.md) | [Documentation index](../README.md#documentation)
