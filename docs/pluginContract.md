# Plugin Contract

The file format of a plugin and what each host provides to and expects from its plugins.

A plugin is one `.js` file in `source/module/<feature>/<kind>/`. Plugin id is `<host>.<file>`. See [Extending the Engine](extendingEngine.md) for the procedure to add one.

## Plugin File Format

A plugin file has named exports only. All are optional.

| Export | Kind | Meaning |
| :--- | :--- | :--- |
| `appModes` | meta | App modes the plugin runs in. Omitted means the host's `appModes`. |
| `index` | meta | Order inside the host (low first, then id). Default 0. |
| `activate(ctx, api)` | hook | Start. The return value is what the host defines (see [Host Contracts](#host-contracts)). |
| `update(ctx, frame)` | hook | Called every frame. |
| `deactivate(ctx)` | hook | Stop. Usually not needed: the scope cleans up. |
| `serializeState` / `restoreState` | hook | Keep own data between visits. The host decides when (for example camera). |

Rules:

- `appModes` and `index` must be **literals on their own line starting with `export const`**. The scanner reads the file text, not the module.
- A plugin's app modes come from its own `appModes`, never from its folder. One `camera/mode/walk.js` serves player and editor.
- The host `module.js` (default export) is different: `init(ctx)`, `activate(ctx)`, `update(frame)`, `deactivate(ctx)`, `dispose()`.

### Error Isolation

| Event | Result |
| :--- | :--- |
| `activate` throws | Plugin is `failed` |
| `update` throws 3 times in a row | Plugin is `failed` |
| Any other role throws | Logged only |

A failed plugin never stops the app. The console prints the reason.

### Frame Object

`frame` is one reused object. Do not keep a reference to it.

| Field | Meaning |
| :--- | :--- |
| `frame` | Frame counter |
| `mode` | Current app mode |
| `dt` | Frame delta in seconds, clamped to the kernel `maxDelta` setting |
| `rawDt` | Frame delta in seconds before clamping |
| `elapsed` | Accumulated `dt` |
| `gameDt` | Game-time delta from the kernel clock. Use it for movement. |
| `gameElapsed` | Elapsed game time |
| `steps`, `stepDt` | Number of whole fixed steps this frame and the size of one step |
| `alpha` | Remainder of the fixed-step accumulator, as a fraction of one step |

## Host Contracts

The host defines what a plugin receives (`api`, the second argument of `activate`) and what it returns. Plugin id equals its file name inside its kind.

| Host / kind | `api` received | Plugin returns / must do | Notes |
| :--- | :--- | :--- | :--- |
| `camera/mode` | `{ pose, orthoHalfHeight: { get, set }, gizmoDragging(), requestFov(fov), fovTarget(), projection(), lens() }` (`pose` is changed in place) | Optional `{ isNavigating?, canResetFov?, getTarget?, onExternalPose? }`. Never touch the camera object. Optional `serializeState` / `restoreState` for own data (crouch, orbit target). | Mode per app mode: setting `modeFor = { <app mode>: <file> }`. Per-mode settings read by the host: `start`, `onSwitchFrom` (`inherit` / `restore-own`), `useSpawn`, `action`, `keys` |
| `input/device` | `{ suspended(), press(code, ev), release(code, ev), look(dx, dy), wheel(payload, ev), pinch(delta), pointerDown(p), pointerMove(p, locked), pointerUp(p), clear() }` | Optional `{ lock: { request, release, active }, setCursorHidden?(hidden) }` | Other modules add keys with `input.bind(action, codes)` |
| `world/entity` | `{ scene, store }` | `{ build(entity) -> Object3D, catalog?(), defaultPosition?(), preset?(presetType) -> { asset, category, metadata } }` | File name is the asset `type`. `catalog`, `defaultPosition` and `preset` make the entity available in the toolbar preset menus (`light` does). An asset type with no plugin warns and is placed as an empty group. |
| `world/collider` | `{ scene, store }` | `{ shapes(object) -> BufferGeometry[] }` in WORLD space | Static and batched proxies. The solid set builds the BVH and disposes the geometries. |
| `world/system` | `{ scene, store }` | Work done in `activate` / `update`. Optional `{ serialize? }` (`sceneSerialize`). Cleanup through `ctx.scope`. | Ordered by `index` (`sceneLoad` before `spatial`, which has `index = 10`) |
| `world/environment` | `{ scene, store }` | Same as system. Optional drop-in. Should register `{ id, label, getVisible, setVisible }` in `store.environments`. | `sky` sets `scene.background`. `viewportGuides` attaches and updates editor grids and registers in `store.guides`. Cleanup in `ctx.scope.add`. |
| `rendering/style` | `{ renderer, scene, camera }` (live getters) | `{ render(frame), resize?(w, h) }` | One runs: setting `style` |
| `rendering/viewMode` | `{ renderer, scene, camera }` (live getters) | Optional `{ beforeRender?(api), afterRender?(api) }` (and/or setup and restore in `activate` / `ctx.scope`) | One runs: setting `viewMode`. Bound keys `view.mode.1..6` switch modes at runtime. |
| `rendering/postProcess` | `{ renderer, scene, camera }` (live getters) | `{ render(frame), resize?(w, h) }` | Runs after style, in `index` then id order. Must preserve the frame (`renderer.autoClear = false`). The host calls a module-exported `update(ctx, frame)` before render. |
| `theme/preset` | `{}` | `{ id, name, tokens }` | One applies: setting `preset`. The host writes `--lp-*` CSS variables and emits `theme:applied`. |
| `menu/screen` | `{ show(id), home(), refresh() }` | `{ build(options) -> element }` | `options.refresh` true means rebuilt, false means just opened. First screen per mode: setting `entry`. |
| `content/source` | `{}` | `{ root, writable, label?, notice? }` | `root` is a folder under `content/`. `label` and `notice` are shown in the Save dialog. An unusable result is warned about and left out. |
| `interaction/action` | `{}` | `{ run(target, params) }` | Run via `interaction.run(id, target, params)`, which returns `{ ok, result }` or `{ ok: false, reason }` and never throws |
| `hud/element` | `{}` | `{ build() -> element }` | Optional `update(ctx, frame)` each frame while shown. Mounted in setting `mount`. Not clickable. |
| `popup/item` | `{}` | `{ build(params, { close(value) }) -> element }` | Open via `popup.open(id, params)`. The same id again closes the first. Settings: `mount`, `closeOnModeChange`. |
| `editor/tool` | `{ selection }` | Work in `activate` / `update` / `ctx.on` | Only the chosen tool runs: setting `tool` |
| `editor/panel` | `{ selection }` | `{ title, slot, build(), dockMeta? }` (`slot`: `'top' \| 'right' \| 'bottom' \| 'overlay'`) | The host docks it via `panelDock` in a ui-kit layout inside setting `mount` |
| `editor/inspectorSection` | `{ selection }` | `{ title, supports(selection), build(selection) }` | Asked by `editor.sections(selection)` |
| `editor/command` | `{ selection }` | `{ run(params) }` | Run via `editor.run(id, params)` |

`rendering/pass` is reserved. The host does not read it yet, so `npm run check` warns about files there.

## World Host Details

The world host `store` holds:

| Member | Content |
| :--- | :--- |
| `info` | `{ id, name, hdri }` |
| `roots` | `{ entities, lighting }` |
| `entities` | `Map` of id to `{ data, object }` |
| `environments`, `guides`, `hdri`, `batchPool`, `shadowFit` | Registries and shared state |
| `builder(type)`, `collider(name)` | Lookup of entity builders and colliders |
| `solids.add(object, colliderName, owner)` | Returns `remove()` |
| `spawnEntity`, `removeEntity` | Entity lifecycle |
| `schemaVersion`, `spawnCategory`, `defaultSceneName` | Scene settings |

Collider choice per entity, in order:

1. `asset.collision`
2. Setting `colliderByType[asset.type]`
3. Setting `colliderDefault`

No geometry means no solid.

## Related

- Plugin context: [Runtime API](runtimeApi.md#ctx-api)
- Settings of a plugin: [Configuration](configuration.md)
- Rules every plugin must follow: [Import Rules](importRules.md#engine-rules)
