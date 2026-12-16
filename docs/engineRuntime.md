# Engine Runtime

How the application boots, which modes it has, and which modules run in each mode.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## Boot Flow

1. **`npm run dev`** starts Vite with `vite.config.js`.
   - Registers 7 plugins from `source/tool/vite/` (see [Vite Plugins](viteTooling.md)).
   - Scans `content/`, `source/config/module/`, `source/module/` at start.
   - Console prints a table of every module/plugin with the app modes it runs in.
   - Results reach the browser as virtual modules.
2. **Page loads.** `source/app/index.html` gives 5 empty layers, bottom to top:

   | Layer | Holds |
   | :--- | :--- |
   | `#viewport` | 3D canvas |
   | `#hud` | always-on-screen info |
   | `#editor` | editor panels |
   | `#screen` | menu screens |
   | `#popup` | on-demand popups |

   `source/app/main.js` imports the virtual modules and calls `bootStart`.
3. **`bootStart`** (`source/core/`, the only kernel entry):
   1. Read `saved/config/core.json`.
   2. Resolve settings of every kernel system.
   3. Check the module manifest.
   4. Order modules: phase, then `index`, then id.
   5. Work out app modes.
   6. Enter start mode `menu`.
   7. Start the frame loop.
4. **Frame loop** runs 4 phases in order every frame: `input` -> `simulate` -> `render` -> `ui`.
5. **Menu mode.** Only modules that run in `menu` are active: `input`, `content`, `theme`, `popup`, `menu`.
   - `main` screen: Open, Settings, Exit.
   - Open -> `scenes` screen: one card per scene from `contentScan`, grouped Engine Content (read-only) and User Content (writable).
   - Settings -> generated from `ui` of all settings files. A new setting appears with no screen edit.
6. **Choose a scene** -> request mode `playing` with scene id `<pack id>:<scene name>` (example `lingPusITS:lingpus-2026`).
   - v1 does this by page reload carrying a launch request, so 3D modules start clean.
7. **Playing.**
   - `world` loads the scene:
     1. `sceneLoad` reads the file.
     2. `entity` plugins (`box`, `shape`, `light`, `model` with Draco/Meshopt/`BatchedMesh`, `prefab`) build objects into `WorldEntities` / `LightingRig` containers.
     3. `spatial` makes a solid set (BVH), one `collider` plugin (`mesh`, `bounds`, `none`) per object (kept in sync incrementally).
     4. `environment` plugins (`sky`, `lighting`, `fog`, `globalIllumination`, `hdri`) are added.
   - `camera` runs hybrid `walk` mode (capsule, gravity, jump, step-up, slopes + inertial accel/decel, `turnAroundBoost`, toggled `crouch`, gait head bob, and landing spring) from the `playerStart` entity.
   - `rendering` draws with the `pr` style and active `viewMode` (`lit` by default, with live Reversed-Z enabled when supported).
   - `input` holds the pointer lock.
   - "Loading" = module chunks of the mode fetched on demand.
8. **Pause and back.**
   - Losing pointer lock (Esc) -> request `paused`. `pause` screen: Resume, Open editor, Settings, Main menu.
   - Resume -> `playing`.
   - Open editor -> `editing`. Activates the docked editor workspace (`toolbar`, `sidebar`, `contentBrowser`, `stats`, `viewportGizmo`), transform tools (`select`, `translate`, `rotate`, `scale`), `viewportGuides` (infinite floor grid, ortho planes, XYZ axes alongside scene environment with per-layer visibility toggles), `selectionOutline` & `transformGizmo` overlays, multi-camera switching (`walk` `1`, `surveyor` `2`, `drone` `3`, projection toggle `Y`, camera preset pie menu `` ` ``, panel/settings pie menu `Tab`), viewport view modes (`4`–`9`), and `Alt+S` / `Alt+O` / `Alt+N` save/load/new scene commands. Key bound to `app.play` (default `P`) -> `playing`.

## App Modes

Allowed transitions (`coreSettings.js` -> `modeSwitch.transitions`):

| From | To |
| :--- | :--- |
| `menu` (start) | `playing`, `editing` |
| `playing` | `paused`, `editing` |
| `paused` | `playing`, `editing`, `menu` |
| `editing` | `playing`, `menu` |

- `paused` runs only phases `input`, `render`, `ui`. Other modes run all four.
- After entering a mode, the chunks of its likely next modes are prefetched in the background (`prefetch` setting).

## Modules

Wiring from each `source/module/<feature>/module.json`. Empty = default (`appModes`: every mode, `index`: 0).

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

## Saved Data

| What | Where | Content |
| :--- | :--- | :--- |
| Changed settings | `saved/config/` | Only the difference from defaults |
| Module memory between visits | `saved/session/` | e.g. camera pose per scene: `<pack>/<scene>/camera.json` (the pack and scene names are lower-cased) |

## Browser Console Tools

Available while the dev server runs:

```js
lingpus.mode.current                       // 'menu' | 'playing' | 'paused' | 'editing'
lingpus.modules.status()                   // every module: idle | active | failed
lingpus.plugins.status()                   // every plugin: idle | ready | active | failed
lingpus.service.get('rendering').stats()   // geometries, textures, calls, triangles
```

---

Previous: [Project Overview](projectOverview.md) | Next: [Vite Tooling](viteTooling.md) | [Documentation index](../README.md#documentation)
