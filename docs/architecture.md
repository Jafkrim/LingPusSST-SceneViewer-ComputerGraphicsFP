# Architecture

Runtime structure: boot sequence, frame loop, app modes, and module wiring.

## Layers

| Layer | Responsibility |
| :--- | :--- |
| `app` | Browser entry. Hands virtual modules to the kernel. |
| `core` | Kernel. Lifecycles only. Knows nothing about THREE, canvas, DOM, or input. |
| `config` | Default settings. Plain data, no logic. |
| `module` | Features. Each is a host plus plugins. |
| `ui-kit` | Shared UI building blocks. |
| `shared` | Stateless browser helpers. |
| `tool` | Node code. Never shipped to the browser. |

Allowed imports between layers are listed in [Import Rules](importRules.md).

## Boot Flow

1. **`npm run dev`** starts Vite with `vite.config.js`.
   - Registers the plugins from `source/tool/vite/`. See [Vite Tooling](viteTooling.md).
   - Scans `content/`, `source/config/module/`, and `source/module/` at start.
   - The console prints a table of every module and plugin with the app modes it runs in.
   - Results reach the browser as virtual modules.
2. **Page loads.** `source/app/index.html` provides five empty layers, bottom to top:

   | Layer | Holds |
   | :--- | :--- |
   | `#viewport` | 3D canvas |
   | `#hud` | Always-on-screen information |
   | `#editor` | Editor panels |
   | `#screen` | Menu screens |
   | `#popup` | On-demand popups |

   `source/app/main.js` imports the virtual modules and calls `bootStart`.
3. **`bootStart`** (`source/core/`, the only kernel entry):
   1. Read `saved/config/core.json`.
   2. Resolve settings of every kernel system.
   3. Check the module manifest.
   4. Order modules: phase, then `index`, then id.
   5. Work out app modes.
   6. Enter start mode `menu`.
   7. Start the frame loop.
4. **Frame loop.** Four phases run in order every frame: `input`, `simulate`, `render`, `ui`.

## App Modes

Allowed transitions (`coreSettings.js`, `modeSwitch.transitions`):

| From | To |
| :--- | :--- |
| `menu` (start) | `playing`, `editing` |
| `playing` | `paused`, `editing` |
| `paused` | `playing`, `editing`, `menu` |
| `editing` | `playing`, `menu` |

- `paused` runs only the phases `input`, `render`, and `ui`. Other modes run all four.
- After entering a mode, the chunks of its likely next modes are prefetched in the background (`prefetch` setting).

### Menu

Only modules that run in `menu` are active: `input`, `content`, `theme`, `popup`, `menu`.

- `main` screen: Open, Settings, Exit.
- Open leads to the `scenes` screen: one card per scene from `contentScan`, grouped by content source (Engine Content and User Content).
- Settings is generated from the `ui` exports of all settings files. A new setting appears with no screen edit.

### Playing

Choosing a scene requests mode `playing` with scene id `<pack id>:<scene name>` (example: `lingPusITS:lingpus-2026`). In v1 this is done by a page reload carrying a launch request, so 3D modules start clean.

1. `world` loads the scene:
   1. `sceneLoad` reads the file.
   2. `entity` plugins (`light`, `model` with Draco, Meshopt, and `BatchedMesh`, `prefab`) build objects into the `WorldEntities` and `LightingRig` containers.
   3. `spatial` builds a solid set (BVH). One `collider` plugin (`mesh`, `bounds`, `none`) serves each object and is kept in sync incrementally.
   4. `environment` plugins (`sky`, `lighting`, `fog`, `hdri`, `viewportGuides`) are added.
2. `camera` runs hybrid `walk` mode from the `playerStart` entity: capsule, gravity, jump, step-up, slopes, inertial acceleration and deceleration, `turnAroundBoost`, toggled `crouch`, gait head bob, and landing spring.
3. `rendering` draws with the `pr` style and the active `viewMode` (`lit` by default, with live Reversed-Z when supported).
4. `input` holds the pointer lock.
5. "Loading" means the module chunks of the mode are fetched on demand.

### Paused

- Losing pointer lock (Esc) requests `paused`.
- The `pause` screen offers Resume, Open editor, Settings, Main menu.
- Resume returns to `playing`.

### Editing

Open editor requests `editing`. This activates:

| Area | Contents |
| :--- | :--- |
| Docked workspace | `toolbar`, `sidebar`, `contentBrowser`, `stats`, `viewportGizmo` |
| Transform tools | `select`, `translate`, `rotate`, `scale` |
| Viewport guides | `viewportGuides`: infinite ground grid, orthographic planes, XYZ axes, with per-layer visibility toggles |
| Overlays | `selectionOutline`, `transformGizmo` |
| Camera switching | `walk`, `surveyor`, `drone`, projection toggle, camera preset pie menu, panel and settings pie menu |
| View modes | `lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision` |
| Scene commands | New scene (seeded from settings), load (scene list or local file), save (quick save over the open scene, Save As with pack list and overwrite check, download) |

The key bound to `app.play` returns to `playing`. Default key assignments are in `source/config/module/input/` and `source/config/module/editor/`.

## Modules

Wiring comes from each `source/module/<feature>/module.json`. An empty value means the default (`appModes`: every mode, `index`: 0).

| Module | appModes | phase | index | requires |
| :--- | :--- | :--- | ---: | :--- |
| `content` | all | simulate | -100 | - |
| `theme` | all | ui | -100 | - |
| `input` | all | input | 0 | - |
| `popup` | all | ui | 100 | theme |
| `menu` | menu, paused | ui | 0 | theme |
| `world` | playing, paused, editing | simulate | 0 | content |
| `camera` | playing, paused, editing | simulate | 10 | input, world |
| `interaction` | playing | simulate | 20 | input, world, camera |
| `rendering` | playing, paused, editing | render | 0 | world, camera |
| `hud` | playing | ui | 0 | theme |
| `editor` | editing | ui | 0 | input, content, theme, world, camera, rendering |

`module.json` keys are described in [Runtime API](runtimeApi.md#modulejson-keys).

Every feature consists of `module.json` (wiring), `module.js` (host code), and `lib/` (private helpers). Plugins live in kind folders next to them. See [Project Structure](projectStructure.md) and [Plugin Contract](pluginContract.md).
