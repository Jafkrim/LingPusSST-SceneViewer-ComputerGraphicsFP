# Plugin Contracts

[← Back to README](../README.md)

The host defines what a plugin receives (`api`, the 2nd argument of `activate`) and what it returns. Plugin id = file name inside its kind.

| Host / kind | `api` received | Plugin returns / must do | Notes |
| :--- | :--- | :--- | :--- |
| `camera/mode` | `{ pose }` (host's object, change in place) | Nothing. Never touch the camera object. Optional `serializeState` / `restoreState` for own data (crouch, orbit target). | Mode per app mode: setting `modeFor = { <app mode>: <file> }`. Per-mode settings read by the host: `start`, `onSwitchFrom` (`inherit` / `restore-own`), `useSpawn`, `action`, `keys` |
| `input/device` | `{ press(code), release(code), look(dx, dy), clear() }` | Optional `{ lock: { request, release, active } }` | Other modules add keys with `input.bind(action, codes)` |
| `world/entity` | `{ scene, store }` | `{ build(entity) -> Object3D }` | File name = asset `type` |
| `world/collider` | `{ scene, store }` | `{ shapes(object) -> BufferGeometry[] }` in WORLD space | Static. The solid set builds the BVH and disposes geometries |
| `world/system` | `{ scene, store }` | Work done in `activate` / `update`, cleanup by `ctx.scope` | Order by `index` (`sceneLoad` before `spatial`, which has `index = 10`) |
| `world/environment` | `{ scene, store }` | Same as system. Optional drop-in. | E.g. `sky` sets `scene.background` and restores it in `ctx.scope.add` |
| `rendering/style` | `{ renderer, scene, camera }` | `{ render(frame) }` | One runs: setting `style` |
| `rendering/postProcess` | `{ renderer, scene, camera }` | `{ render(frame) }` | Runs after style, every frame, in `index` then id order. Must not clear the frame (set `renderer.autoClear = false` around its own render, then restore it) |
| `theme/preset` | `{}` | `{ id, name, tokens }` | One applies: setting `preset`. The host writes each token as a CSS variable (names in `ui-kit/style/tokenContract.js`, `colorBackground` → `--lp-color-background`) |
| `menu/screen` | `{ show(id), home(), refresh() }` | `{ build(options) -> element }` | `options.refresh` true = rebuilt, false = just opened. First screen per mode: setting `entry` |
| `content/source` | `{}` | `{ root, writable }` | `root` = folder under `content/`. An unusable result is warned about and left out |
| `interaction/action` | `{}` | `{ run(target, params) }` | Run via `interaction.run(id, target, params)` → `{ ok, result }` or `{ ok: false, reason }`, never throws |
| `hud/element` | `{}` | `{ build() -> element }` | Optional `update(ctx, frame)` each frame while shown. Mounted in setting `mount`. Not clickable |
| `popup/item` | `{}` | `{ build(params, { close(value) }) -> element }` | Open via `popup.open(id, params)`. The same id again closes the first. Settings: `mount`, `closeOnModeChange` |
| `editor/tool` | `{ selection }` | Work in `activate` / `update` / `ctx.on` | Only the chosen tool runs: setting `tool` |
| `editor/panel` | `{ selection }` | `{ title, build() }` | The host docks it in a ui-kit panel inside setting `mount` |
| `editor/inspectorSection` | `{ selection }` | `{ title, supports(selection), build(selection) }` | Asked by `editor.sections()` |
| `editor/command` | `{ selection }` | `{ run(params) }` | Run via `editor.run(id, params)` |

## World host store

The `store` passed to world plugins holds:

| Member | Meaning |
| :--- | :--- |
| `info` | `{ id, name }` |
| `entities` | `Map` id → `{ data, object }` |
| `builder(type)` | Entity builder lookup |
| `collider(name)` | Collider lookup |
| `solids.add(object, colliderName, owner)` | Adds a solid, returns `remove()` |
| `schemaVersion` | Scene schema version |
| `spawnCategory` | Category that marks the spawn point |

## Collider choice

Per entity, in order:

1. `asset.collision`
2. setting `colliderByType[asset.type]`
3. setting `colliderDefault`

No geometry means no solid.

## Related

- Exports a plugin may have: [Plugin File Format](pluginFileFormat.md)
- What `ctx` offers: [ctx API](ctxApi.md)
