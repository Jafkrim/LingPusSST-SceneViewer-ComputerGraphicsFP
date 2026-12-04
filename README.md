# LingPusSST's Scene Viewer

Three.js scene player and editor on a modular, plugin-style engine. Computer Graphics (Class C) final project, Informatics Engineering 2026. First content pack: Lingkar Perpustakaan ITS Surabaya.

## Team 8 - LingPusSST

| NRP | Member Name |
| :--- | :--- |
| 5025241040 | Ja'far Balyan Al Karim |
| 5025241107 | Muhammad Zahran Rizki Primanda |
| 5025241111 | Hanif Aqil Janardana |
| 5025241223 | Muhammad Akhdan Alwaafy |

## Table of Contents

1. [Quick Start](#quick-start)
   - [Install](#install)
   - [Run](#run)
2. [Project Overview](#project-overview)
   - [What It Is](#what-it-is)
   - [Design Rules](#design-rules)
3. [Engine Runtime](#engine-runtime)
   - [Boot Flow](#boot-flow)
   - [App Modes](#app-modes)
   - [Modules](#modules)
   - [Vite Plugins](#vite-plugins)
   - [Saved Data](#saved-data)
   - [Browser Console Tools](#browser-console-tools)
4. [Project Structure](#project-structure)
   - [Root](#root)
   - [content](#content)
   - [saved](#saved)
   - [source](#source)
   - [Naming Rules](#naming-rules)
5. [Extending the Engine](#extending-the-engine)
   - [Fixed vs Programmable](#fixed-vs-programmable)
   - [What Can Be Added](#what-can-be-added)
   - [Plugin Contract per Host](#plugin-contract-per-host)
   - [Plugin File Format](#plugin-file-format)
   - [Settings File Format](#settings-file-format)
   - [ctx API](#ctx-api)
   - [Talking to Other Features](#talking-to-other-features)
   - [Import Rules](#import-rules)
   - [Adapt to the Engine Rules](#adapt-to-the-engine-rules)
   - [Add a Plugin Step by Step](#add-a-plugin-step-by-step)
   - [Add a Whole New Feature](#add-a-whole-new-feature)
   - [Add Content](#add-content)
6. [Development Progress](#development-progress)
   - [Engine](#engine)
   - [Content](#content-1)

---

### Quick Start

#### Install

1. Install [Node.js](https://nodejs.org/) `>=22.12.0` and npm (`engines` in `package.json`).
2. Clone the repository:
   ```bash
   git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
   ```
3. Navigate to the project directory:
   ```bash
   cd LingPusSST-SceneViewer-ComputerGraphicsFP
   ```
4. Install dependencies:
   ```bash
   npm install
   ```

#### Run

```bash
npm run dev
```

- Open `http://localhost:12169`.
- Dev server is the only supported way to run: saving settings and scenes goes through dev-server endpoints.
- Port is fixed (`strictPort`): if busy, Vite stops, it does not pick another port.

---

### Project Overview

#### What It Is

- Loads a scene file (`*.scene.json`) from a content pack.
- Player walks the scene in first person with collision.
- Editor mode exists but is still being built (stub camera only).
- Everything visible or tunable is a **module** or **plugin**, found by folder scanning.
- Every default value is a settings file. The engine has no hardcoded content.
- Stack: Three.js (`three`), `three-mesh-bvh` (collision queries), Vite (dev server + build-time scanning). Plain JavaScript modules, no framework.

#### Design Rules

| Rule | How the code does it |
| :--- | :--- |
| Manageable | One purpose per file. File name says what/where + what it does. |
| Modular | Feature = folder. Plugin = file. Nothing is registered by hand: scanners find them. |
| Scalable | Add a file, not an edit. No host, list or manifest changes when adding a plugin. |
| Configurable | Every number, name, color, key, selector is in a `*Settings.js`. User changes saved as a diff in `saved/config/`. Settings screen is generated from `ui` descriptions. |
| No hardcode | `ctx.settings.get(name)` only. Reading an unknown name throws. |
| Strict separation of concern | Layers with import rules, enforced by `npm run check`. Features talk only through services, bus and parts. |

---

### Engine Runtime

#### Boot Flow

1. **`npm run dev`** starts Vite with `vite.config.js`.
   - Registers 7 plugins from `source/tool/vite/` (see [Vite Plugins](#vite-plugins)).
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
4. **Frame loop** runs 4 phases in order every frame: `input` → `simulate` → `render` → `ui`.
5. **Menu mode.** Only modules that run in `menu` are active: `input`, `content`, `theme`, `popup`, `menu`.
   - `main` screen: Open, Settings, Exit.
   - Open → `scenes` screen: one card per scene from `contentScan`, grouped Engine Content (read-only) and User Content (writable).
   - Settings → generated from `ui` of all settings files. A new setting appears with no screen edit.
6. **Choose a scene** → request mode `playing` with scene id `<pack id>:<scene name>` (example `lingPusITS:lingpus-2026`).
   - v1 does this by page reload carrying a launch request, so 3D modules start clean.
7. **Playing.**
   - `world` loads the scene:
     1. `sceneLoad` reads the file.
     2. One `entity` plugin per asset type builds objects.
     3. `spatial` makes a solid set (BVH), one `collider` plugin per object.
     4. `environment` plugins (sky, lighting, ground, landmarks) are added.
   - `camera` runs `walk` mode (capsule, gravity, jump, step-up, slopes) from the `playerStart` entity.
   - `rendering` draws with the `pr` style.
   - `input` holds the pointer lock.
   - "Loading" = module chunks of the mode fetched on demand.
8. **Pause and back.**
   - Losing pointer lock (Esc) → request `paused`. `pause` screen: Resume, Open editor, Settings, Main menu.
   - Resume → `playing`.
   - Open editor → `editing` (`surveyor` camera, stub with fixed pose). Key bound to `app.play` (default `P`) → `playing`.

#### App Modes

Allowed transitions (`coreSettings.js` → `modeSwitch.transitions`):

| From | To |
| :--- | :--- |
| `menu` (start) | `playing`, `editing` |
| `playing` | `paused`, `editing` |
| `paused` | `playing`, `editing`, `menu` |
| `editing` | `playing`, `menu` |

- `paused` runs only phases `input`, `render`, `ui`. Other modes run all four.
- After entering a mode, the chunks of its likely next modes are prefetched in the background (`prefetch` setting).

#### Modules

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

#### Vite Plugins

All in `source/tool/vite/`. Defaults in `source/config/viteSettings.js`. `vite.config.js` only lists them (no logic).

| Plugin | Job | Virtual module |
| :--- | :--- | :--- |
| `serverHttps` | Optional HTTPS/HTTP2 (off by default) | - |
| `contentScan` | Scans `content/`, serves it, pushes live list updates | `virtual:content-manifest` |
| `contentWrite` | Dev-only write guard: `PUT /content-write/<source>/<pack>/<scene name>.scene.json` | `virtual:content-write` |
| `sourceConfigScan` | Scans `source/config/module/**/*Settings.js` (+ optional `ui` export) | `virtual:config-manifest` |
| `sourceModuleScan` | Scans `source/module/` for hosts and plugins, prints the startup table | `virtual:module-manifest` |
| `savedSync` | Reads/writes `saved/config` and `saved/session` over `PUT /saved-sync` | `virtual:saved-sync` |
| `sourceAppRoot` | Sets app root `source/app`, build out `dist`, port 12169, `strictPort` | - |

Limits (all in `viteSettings.js`):

| Guard | Rule |
| :--- | :--- |
| `contentWrite` name | Each part matches `^[A-Za-z0-9_-]+$`; max 3 parts (`castle/hall/door`); Windows reserved names (`con`, `prn`, `aux`, `nul`, `com1-9`, `lpt1-9`) refused; max 4 MB (4194304 B) |
| `contentWrite` pack | A scene in a missing pack creates it with `pack.json` (`createPack`, `packMeta`) |
| `contentWrite` writable | Decided by the DEFAULT settings of the content sources, never by `saved/config` |
| `savedSync` file | `<folder>/<segment>[/<segment>]<.json>`, folders `config` and `session`, max depth 3, max 256 KB (262144 B), `vite.json` protected |
| `savedSync` empty | `PUT {}` (nothing differs from defaults) deletes the file and its empty folders |

#### Saved Data

| What | Where | Content |
| :--- | :--- | :--- |
| Changed settings | `saved/config/` | Only the difference from defaults |
| Module memory between visits | `saved/session/` | e.g. camera pose per scene: `<pack>/<scene>/camera.json` (the pack and scene names are lower-cased) |

#### Browser Console Tools

Available while the dev server runs:

```js
lingpus.mode.current                       // 'menu' | 'playing' | 'paused' | 'editing'
lingpus.modules.status()                   // every module: idle | active | failed
lingpus.plugins.status()                   // every plugin: idle | ready | active | failed
lingpus.service.get('rendering').stats()   // geometries, textures, calls, triangles
```

---

### Project Structure

Folder trees below show files and what they are for. Comments start with `#`.

#### Root

```text
.
├── vite.config.js      # Registers the 7 Vite plugins. No logic.
├── package.json        # Scripts (dev, check), dependencies, Node version
├── package-lock.json   # Locked dependency versions
├── .editorconfig       # UTF-8, LF, 2 spaces, final newline
├── .gitattributes      # LF endings + list of asset extensions content may use
├── .gitignore          # Ignores node_modules, dist, logs, .env, saved/, content/userContent/ (keeps .gitkeep)
├── LICENSE             # MIT
├── README.md           # This file
├── source/             # All project code
├── content/            # Scenes and assets, scanned by contentScan
└── saved/              # Per-user data, git-ignored (only .gitkeep tracked)
```

#### content

Path rule: `content/<source>/<pack>/<folder>/...`

```text
content/
├── engineContent/               # Ships with the project. Tracked in git. Read-only for the app.
│   └── lingPusITS/              # One content pack
│       ├── pack.json            # Pack metadata: id, name, version, defaultScene, thumbnail
│       ├── audio/               # .m4a .mp3 .ogg .wav
│       ├── environments/        # .exr .hdr
│       ├── models/              # Any extension listed in .gitattributes (glb, gltf, bin, ...)
│       ├── prefabs/             # *.prefab.json
│       ├── scenes/              # *.scene.json (lingpus-2026.scene.json)
│       └── thumbnails/          # .jpg .jpeg .png .webp (scene card picture: lingpus-2026.webp)
└── userContent/                 # Made by users (scenes saved from the editor). Git-ignored.
```

A file is accepted when its folder allows its suffix, or its extension is allowed for the folder AND listed in `.gitattributes`.

`.gitattributes` extension list: `m4a mp3 ogg wav exr hdr jpg jpeg png webp bin glb gltf`.

#### saved

```text
saved/
├── config/        # Only settings a user changed: core.json, vite.json, <module>.json, <module>/<plugin>.json
├── session/       # What modules keep between visits, one folder per pack and one per scene (camera pose: <pack>/<scene>/camera.json, e.g. lingpusits/lingpus-2026/camera.json)
├── autosaves/     # Reserved for editor autosaves
├── logs/          # Reserved for log files
└── screenshots/   # Reserved for screenshots
```

#### source

```text
source/
├── app/                        # What the browser loads first
│   ├── index.html              # The 5 layers (viewport, hud, editor, screen, popup)
│   ├── main.js                 # Hands virtual modules to bootStart, exposes `lingpus` to the console
│   └── style.css               # Imports ui-kit tokens, positions the layers
│
├── config/                     # Default settings. Plain data, no logic.
│   ├── projectSettings.js      # Values shared by all settings files (scope, hidden prefix)
│   ├── viteSettings.js         # Defaults of every Vite plugin
│   ├── coreSettings.js         # Defaults of every kernel system (modes, phases, loop)
│   ├── checkSettings.js        # Layers and import rules used by npm run check
│   └── module/                 # One settings file per module and plugin, same folders as source/module
│                               # <host>/<host>Settings.js and <host>/<kind>/<file>Settings.js
│
├── core/                       # Kernel: lifecycles only. Knows nothing about THREE, canvas, DOM or input.
│   ├── bootStart.js            # The only entry
│   ├── moduleRun.js            # Module lifecycle
│   ├── pluginRun.js            # Plugin lifecycle
│   ├── modeSwitch.js           # App modes and transitions
│   ├── loopRun.js              # Frame loop and phases
│   ├── busCreate.js            # Event bus
│   ├── serviceRegister.js      # Services
│   ├── scopeOpen.js            # Scopes (auto cleanup)
│   ├── sessionKeep.js          # Session storage
│   ├── settingsBind.js         # Settings get/set/onChange
│   ├── settingsSave.js         # Saves the settings diff
│   ├── settingsResolve.js      # Defaults + saved = settings
│   ├── logWrite.js             # Logger
│   └── lib/                    # Single-purpose kernel helpers
│
├── module/                     # Features, as <feature>/<plugin kind>/<file>.js
│   ├── input/                  # Keyboard, mouse, keybinds, pointer lock          # kind: device/
│   ├── camera/                 # Camera ownership, pose saving, walk, surveyor    # kind: mode/
│   ├── world/                  # Loaded scene, entities, collision, environment   # kinds: entity/ collider/ system/ environment/
│   ├── rendering/              # Renderer and look of the frame                   # kinds: style/ postProcess/ (pass/ viewMode/ reserved)
│   ├── content/                # Where scenes come from (engine, user)            # kind: source/
│   ├── theme/                  # Colors and UI scale as CSS variables             # kind: preset/
│   ├── menu/                   # Full-screen menu screens                         # kind: screen/
│   ├── interaction/            # Look at object, press key, something happens     # kind: action/
│   ├── hud/                    # Always-on-screen info, not clickable             # kind: element/
│   ├── popup/                  # Appears on demand, goes away                     # kind: item/
│   └── editor/                 # Everything for editing a scene                   # kinds: tool/ panel/ inspectorSection/ command/
│       # every feature = module.json (wiring) + module.js (host code) + lib/ (private helpers)
│
├── ui-kit/                     # Shared UI building blocks
│   ├── style/                  # token.css (default values), tokenContract.js, widget.css
│   ├── widget/                 # Layout: button, panel, section, item, shelf. Fields: slider, number, checkbox, dropdown, readonly, color, keymap
│   ├── lib/fieldBuild.js       # Label row used by field widgets
│   └── widgetRender.js         # Maps a `ui` type from a settings file to its widget
│
├── shared/                     # Stateless browser helpers: math/, naming/, disposal/, plugin/
│
└── tool/                       # Node code, never shipped to the browser
    ├── vite/                   # The 7 Vite plugins, settingsResolve.js, lib/ helpers
    └── check/                  # npm run check: import-rule + plugin-wiring checker (no dependencies)
```

#### Naming Rules

- Files: camelCase, **what/where + what it does**: `sourceAppRoot`, `contentScan`, `savedSync`, `settingsResolve`, `bootStart`.
- Settings files: `<domain>Settings.js`.
- Tool-fixed names stay as is: `vite.config.js`, `package.json`, `index.html`, `module.json`, `pack.json`.
- Plugin file name = plugin id part. Letters only.
- Name starting with `.` = skipped by every scanner (this is how to disable a module or plugin).

---

### Extending the Engine

Design comes from the graphics pipeline: fixed stages are provided by the engine, programmable stages are written by whoever adds a feature.

#### Fixed vs Programmable

| | Fixed pipeline (engine provides, nobody edits to add a feature) | Programmable pipeline (team writes) |
| :--- | :--- | :--- |
| Kernel | `source/core`: modes, 4 frame phases, module/plugin lifecycles with error isolation, bus, services, scopes, settings + session storage | - |
| Hosts | `module.js` of each feature: defines the contract (what a plugin receives and returns). A host never lists its plugins. | - |
| UI | ui-kit tokens, panels, sections, field widgets | A new widget file only if a field type is missing |
| Scanners | `source/tool/vite`: find content, settings, modules, plugins by folder and file name | - |
| Settings screen | Built from `ui` descriptions | `export const ui` in a settings file |
| Features | - | **Plugin file** (named exports, all optional) + **settings file** (defaults + optional `ui`) |

- Plugin id = `<host>.<file>`.
- Plugin app modes come from its own `appModes`, never from its folder. One `camera/mode/walk.js` serves player and editor, no duplicate folder.

#### What Can Be Added

| What | Where | Needs |
| :--- | :--- | :--- |
| Camera mode (walk, fly, drone...) | `module/camera/mode/` | plugin + settings |
| Input device | `module/input/device/` | plugin + settings |
| Asset type builder (box now; glb, prefab later) | `module/world/entity/` | plugin + settings |
| Collider kind (mesh, bounds, none) | `module/world/collider/` | plugin + settings |
| World system (scene load, serialize, spatial) | `module/world/system/` | plugin + settings |
| Environment feature (sky, lighting, ground, fog...) | `module/world/environment/` | plugin + settings |
| Rendering style (pr now, toon later) | `module/rendering/style/` | plugin + settings |
| Screen effect over the frame | `module/rendering/postProcess/` | plugin + settings |
| Theme preset (dark, light...) | `module/theme/preset/` | plugin + settings (tokens are the settings) |
| Menu screen | `module/menu/screen/` | plugin + settings |
| Content source | `module/content/source/` | plugin + settings |
| Interaction action (info, toggle, teleport, sound) | `module/interaction/action/` | plugin + settings |
| HUD element (crosshair, prompt) | `module/hud/element/` | plugin + settings |
| Popup item (confirm, notice, pie menu) | `module/popup/item/` | plugin + settings |
| Editor tool / panel / inspector section / command | `module/editor/{tool,panel,inspectorSection,command}/` | plugin + settings |
| New field type for settings screen | `ui-kit/widget/<type>Create.js` | one widget file |
| New asset file type | `.gitattributes` + `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`) | one line each |
| Scene, model, texture, sound | `content/<source>/<pack>/<folder>/` | the file (+ `pack.json` for a new pack) |
| Whole new feature | `module/<feature>/` | `module.json` + `module.js` (+ plugin folders) |

`rendering/pass` and `rendering/viewMode` are reserved: the host does not read them yet, so `npm run check` warns about files there.

#### Plugin Contract per Host

The host defines what a plugin receives (`api`, 2nd argument of `activate`) and returns. Plugin id = file name inside its kind.

| Host / kind | `api` received | Plugin returns / must do | Notes |
| :--- | :--- | :--- | :--- |
| `camera/mode` | `{ pose }` (host's object, change in place) | Nothing. Never touch the camera object. Optional `serializeState`/`restoreState` for own data (crouch, orbit target). | Mode per app mode: setting `modeFor = { <app mode>: <file> }`. Per-mode settings read by the host: `start`, `onSwitchFrom` (`inherit` / `restore-own`), `useSpawn`, `action`, `keys` |
| `input/device` | `{ press(code), release(code), look(dx, dy), clear() }` | Optional `{ lock: { request, release, active } }` | Other modules add keys with `input.bind(action, codes)` |
| `world/entity` | `{ scene, store }` | `{ build(entity) -> Object3D }` | File name = asset `type` |
| `world/collider` | `{ scene, store }` | `{ shapes(object) -> BufferGeometry[] }` in WORLD space | Static. Solid set builds BVH and disposes geometries |
| `world/system` | `{ scene, store }` | Work done in `activate`/`update`, cleanup by `ctx.scope` | Order by `index` (`sceneLoad` before `spatial`, which has `index = 10`) |
| `world/environment` | `{ scene, store }` | Same as system. Optional drop-in. | e.g. `sky` sets `scene.background`, restores in `ctx.scope.add` |
| `rendering/style` | `{ renderer, scene, camera }` | `{ render(frame) }` | One runs: setting `style` |
| `rendering/postProcess` | `{ renderer, scene, camera }` | `{ render(frame) }` | Runs after style, every frame, in `index` then id order. Must not clear the frame (set `renderer.autoClear = false` around own render, restore it) |
| `theme/preset` | `{}` | `{ id, name, tokens }` | One applies: setting `preset`. Host writes each token as CSS variable (names: `ui-kit/style/tokenContract.js`, `colorBackground` → `--lp-color-background`) |
| `menu/screen` | `{ show(id), home(), refresh() }` | `{ build(options) -> element }` | `options.refresh` true = rebuilt, false = just opened. First screen per mode: setting `entry` |
| `content/source` | `{}` | `{ root, writable }` | `root` = folder under `content/`. Unusable result = warned and left out |
| `interaction/action` | `{}` | `{ run(target, params) }` | Run via `interaction.run(id, target, params)` → `{ ok, result }` or `{ ok:false, reason }`, never throws |
| `hud/element` | `{}` | `{ build() -> element }` | Optional `update(ctx, frame)` each frame while shown. Mounted in setting `mount`. Not clickable |
| `popup/item` | `{}` | `{ build(params, { close(value) }) -> element }` | Open via `popup.open(id, params)`. Same id again closes the first. Settings: `mount`, `closeOnModeChange` |
| `editor/tool` | `{ selection }` | Work in `activate`/`update`/`ctx.on` | Only the chosen tool runs: setting `tool` |
| `editor/panel` | `{ selection }` | `{ title, build() }` | Host docks it in a ui-kit panel inside setting `mount` |
| `editor/inspectorSection` | `{ selection }` | `{ title, supports(selection), build(selection) }` | Asked by `editor.sections()` |
| `editor/command` | `{ selection }` | `{ run(params) }` | Run via `editor.run(id, params)` |

World host `store`: `info {id, name}`, `entities Map id -> {data, object}`, `builder(type)`, `collider(name)`, `solids.add(object, colliderName, owner) -> remove()`, `schemaVersion`, `spawnCategory`.

Collider choice per entity, in order: `asset.collision` → setting `colliderByType[asset.type]` → setting `colliderDefault`. No geometry = no solid.

#### Plugin File Format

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

#### Settings File Format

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

#### ctx API

`ctx` is frozen, one per module/plugin.

| Member | Use |
| :--- | :--- |
| `ctx.id`, `ctx.log` (`debug/info/warn/error`), `ctx.clock` | Identity, logger, clock |
| `ctx.settings.get(name)` / `all()` / `set` / `reset` | Read settings. Unknown name throws. |
| `ctx.settings.onChange(fn)` | React to setting changes. Cleaned at deactivate. |
| `ctx.service.provide(name, api)` | Offer a service (host `init`). Ends with the module. |
| `ctx.service.get(name)` / `require(name)` | Use another feature's service. `get` → null if missing. `require` → throws. |
| `ctx.on(type, fn)` / `ctx.emit(type, payload)` | Bus. `on` cleaned at deactivate. |
| `ctx.scope.add(disposer)` | Register cleanup. Runs at deactivate. |
| `ctx.scope.get(name)` / `open(name)` | Named scopes |
| `ctx.mode.current` / `params` / `request(next, params)` / `guard(fn)` | App mode info, mode change request, guard on mode change |
| `ctx.part(name)` | Items offered under a part name (see below) |
| `ctx.session` | Per-module saved memory (`saved/session/`) |
| `ctx.plugins(kind)` | **Hosts only.** Handles of plugins of a kind. |

#### Talking to Other Features

Never import another feature's file. Use one of:

| Way | Use for | Example |
| :--- | :--- | :--- |
| Service | Ask a feature something | `ctx.service.require('spatial').groundAt(...)` |
| Bus event | Tell everyone something happened | `ctx.on('input:click', ...)`, `ctx.emit(...)` |
| Part | Add items into another module's list | `module.json`: `parts` (declare a named list) / `contributes` (add to someone's list), read by `ctx.part(name)` |

Part rules: an item without its own `appModes` follows its module's `appModes`. Contributing to an undeclared part, or declaring one name twice, only warns.

Services: `settings`, `input`, `world`, `spatial`, `camera`, `rendering`, `theme`, `content`, `hud`, `popup`, `interaction`, `editor`. Provided by `app/main.js`: `content-manifest`, `content-watch`, `content-write`.

Bus events: `mode:changed`, `settings:changed`, `module:failed`, `module:progress`, `bus:error`, `app:flush`, `input:click`, `input:lockChanged`, `input:action`, `rendering:resized`, `interaction:ran`, `editor:selectionChanged`, `editor:toolChanged`.

`module.json` keys: `appModes` (default every mode), `phase` (`input` | `simulate` | `render` | `ui`, default `simulate`), `index` (default 0), `requires` (module ids that must be active in the mode, else the module is skipped with a message), `parts`, `contributes`, `name`.

#### Import Rules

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

#### Adapt to the Engine Rules

1. **Settings, not literals.** Every number, name, color, key, selector goes in the settings file, read with `ctx.settings.get(name)`.
2. **No manual cleanup.** Register in `activate` with `ctx.on`, `ctx.scope.add`, `ctx.settings.onChange`. The kernel cleans at `deactivate`.
3. **Literal metadata.** `appModes` and `index`: literal, own line, `export const`.
4. **Own imports only.** Own feature `lib/`, `source/shared/`, `source/ui-kit/`, packages (`three`). Never another feature, never `core`.
5. **Other features via** `ctx.service.get/require`, bus, parts.
6. **UI from ui-kit only.** Build with `panelCreate`, `sectionCreate`, `buttonCreate`, `sliderCreate`, ... Color only by `var(--token)`. No own markup styles or colors. Missing widget → add `ui-kit/widget/<type>Create.js` exporting `fieldType` and `<type>Create(options)` (optional `fieldNeeds`).
7. **Private helpers** go in the same feature's `lib/` (one purpose per file).
8. **Disable** a plugin or module by prefixing its file/folder name with `.`.

#### Add a Plugin Step by Step

1. **Classify.** Pick feature + kind from [What Can Be Added](#what-can-be-added) (free camera = `camera/mode`). Create a new feature only when none fits.
2. **Plugin file:** `source/module/<feature>/<kind>/<file>.js`. Letters-only name = id. Follow the [contract](#plugin-contract-per-host). `appModes` + `index` literals.
3. **Settings file:** `source/config/module/<feature>/<kind>/<file>Settings.js`. All defaults + `ui` for user-changeable ones.
4. **UI** only from ui-kit. **Helpers** in `<feature>/lib/`.
5. **`npm run check`** → must print `0 errors, 0 warnings`. Catches: wrong import, misspelled kind folder (`kind-unread`), `appModes` the host never runs in (`plugin-never-runs`, `plugin-mode-unused`), unknown mode name (`unknown-mode`), settings without owner (`settings-no-module`).
6. **`npm run dev`.** New file reloads the page, the startup table lists the plugin. Console `lingpus.plugins.status()` must show `active`. `failed` = console already printed why.
7. **Commit** plugin + settings together. No host, list or manifest edited.

Example (hypothetical `hud/element/crosshair`):

```js
// source/module/hud/element/crosshair.js
export const appModes = ['playing'];   // literal, own line
export const activate = (ctx) => ({ build: () => { /* element from ui-kit, size = ctx.settings.get('size') */ } });
```

```js
// source/config/module/hud/element/crosshairSettings.js
export default { size: 16 };
export const ui = { size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 } };
```

#### Add a Whole New Feature

1. Create `source/module/<feature>/module.json` (keys above), `module.js` (host), `lib/`.
2. Create `source/config/module/<feature>/<feature>Settings.js` (+ `ui`). Put any layer selector in a setting `mount`; the element must exist in `source/app/index.html`.
3. Host `module.js` default export: `init(ctx)` provides services (`ctx.service.provide`), `activate(ctx)` starts plugins with `pluginTrack(ctx, '<kind>', { api, pick })` from `source/shared/plugin/pluginTrack.js`, `update(frame)`, `deactivate`, `dispose`.
4. State the contract (what plugin receives and returns) in the header comment of `module.js`, like every existing host.
5. Declare kinds the host reads as literals (`pluginTrack(ctx, 'kind')` or `ctx.plugins('kind')`) or in a setting `kinds`: the checker reads them to find unread folders.
6. Add `<kind>/` folders with `.gitkeep` until they hold a plugin.
7. Add to this README: the [What Can Be Added](#what-can-be-added) row and the [Plugin Contract](#plugin-contract-per-host) row.

#### Add Content

- Drop the file into the right folder of a pack: `content/<source>/<pack>/<folder>/`.
- New pack: create the folder + `pack.json` (`id`, `name`, `version`, `defaultScene`, `thumbnail`). `defaultScene` and `thumbnail` are paths inside the pack.
- Scene file `*.scene.json`: `{ version, name, entities: [{ id, name, category, asset?: { type, size?, color?, collision? }, transform: { position, rotation? }, metadata }] }`.
  - `version` must equal `schemaVersion` (world setting).
  - Entity with `category` = `playerStart` (setting `spawnCategory`) marks the spawn point.
  - `asset.type` = name of an `world/entity` plugin.
- Scene needs a new asset type → add the `world/entity` plugin first (and a `collider` if the default is not right).
- Scene id = `<pack id>:<scene name>`. Neither may contain `:`.

---

### Development Progress

- **done** = written and working in its current scope.
- **wip** = stub or placeholder still to replace.
- Only existing files are counted. Folders holding only `.gitkeep` (plugin folders of `interaction`, `hud`, `popup`, `editor`, empty content folders) count 0.
- `nrp assign` = `-` until a file is assigned to a member.
- Overview rows are top-level folders; each row includes everything inside its subfolders.

#### Engine

207/209 completed (99.04%)

##### Overview

| source folder | wip | done | total |
| :--- | ---: | ---: | ---: |
| app | 0 | 3 | 3 |
| config | 1 | 36 | 37 |
| core | 0 | 41 | 41 |
| module | 1 | 60 | 61 |
| shared | 0 | 7 | 7 |
| tool | 0 | 43 | 43 |
| ui-kit | 0 | 17 | 17 |
| **total** | **2** | **207** | **209** |

##### Detail

| source full | nrp assign | status |
| :--- | :--- | :--- |
| source/app/index.html | - | wip |
| source/app/main.js | - | wip |
| source/app/style.css | - | wip |
| source/config/checkSettings.js | - | wip |
| source/config/coreSettings.js | - | wip |
| source/config/module/camera/cameraSettings.js | - | wip |
| source/config/module/camera/mode/surveyorSettings.js | - | wip |
| source/config/module/camera/mode/walkSettings.js | - | wip |
| source/config/module/content/contentSettings.js | - | wip |
| source/config/module/content/source/engineSettings.js | - | wip |
| source/config/module/content/source/userSettings.js | - | wip |
| source/config/module/editor/editorSettings.js | - | wip |
| source/config/module/hud/hudSettings.js | - | wip |
| source/config/module/input/device/keyboardMouseSettings.js | - | wip |
| source/config/module/input/inputSettings.js | - | wip |
| source/config/module/menu/menuSettings.js | - | wip |
| source/config/module/menu/screen/closedSettings.js | - | wip |
| source/config/module/menu/screen/mainSettings.js | - | wip |
| source/config/module/menu/screen/pauseSettings.js | - | wip |
| source/config/module/menu/screen/scenesSettings.js | - | wip |
| source/config/module/menu/screen/settingsSettings.js | - | wip |
| source/config/module/popup/popupSettings.js | - | wip |
| source/config/module/rendering/renderingSettings.js | - | wip |
| source/config/module/rendering/style/prSettings.js | - | wip |
| source/config/module/theme/preset/darkSettings.js | - | wip |
| source/config/module/theme/preset/lightSettings.js | - | wip |
| source/config/module/theme/themeSettings.js | - | wip |
| source/config/module/world/collider/boundsSettings.js | - | wip |
| source/config/module/world/collider/meshSettings.js | - | wip |
| source/config/module/world/entity/boxSettings.js | - | wip |
| source/config/module/world/environment/groundSettings.js | - | wip |
| source/config/module/world/environment/landmarksSettings.js | - | wip |
| source/config/module/world/environment/lightingSettings.js | - | wip |
| source/config/module/world/environment/skySettings.js | - | wip |
| source/config/module/world/system/sceneLoadSettings.js | - | wip |
| source/config/module/world/system/sceneSerializeSettings.js | - | wip |
| source/config/module/world/system/spatialSettings.js | - | wip |
| source/config/module/world/worldSettings.js | - | wip |
| source/config/projectSettings.js | - | wip |
| source/config/viteSettings.js | - | wip |
| source/core/bootStart.js | - | wip |
| source/core/busCreate.js | - | wip |
| source/core/lib/callDebounce.js | - | wip |
| source/core/lib/callThrottle.js | - | wip |
| source/core/lib/clockAdvance.js | - | wip |
| source/core/lib/contextCreate.js | - | wip |
| source/core/lib/frameBuild.js | - | wip |
| source/core/lib/guardAsk.js | - | wip |
| source/core/lib/guardUnload.js | - | wip |
| source/core/lib/launchKeep.js | - | wip |
| source/core/lib/manifestRead.js | - | wip |
| source/core/lib/modeCollect.js | - | wip |
| source/core/lib/modeMatch.js | - | wip |
| source/core/lib/moduleCheck.js | - | wip |
| source/core/lib/moduleImport.js | - | wip |
| source/core/lib/moduleSort.js | - | wip |
| source/core/lib/pageHook.js | - | wip |
| source/core/lib/pageReload.js | - | wip |
| source/core/lib/partCollect.js | - | wip |
| source/core/lib/phaseRun.js | - | wip |
| source/core/lib/pluginCheck.js | - | wip |
| source/core/lib/rafDrive.js | - | wip |
| source/core/lib/savedFetch.js | - | wip |
| source/core/lib/sessionSlug.js | - | wip |
| source/core/lib/settingsDiff.js | - | wip |
| source/core/lib/settingsMerge.js | - | wip |
| source/core/lib/stepSplit.js | - | wip |
| source/core/lib/storageWrap.js | - | wip |
| source/core/lib/transitionCheck.js | - | wip |
| source/core/lib/uiCheck.js | - | wip |
| source/core/logWrite.js | - | wip |
| source/core/loopRun.js | - | wip |
| source/core/modeSwitch.js | - | wip |
| source/core/moduleRun.js | - | wip |
| source/core/pluginRun.js | - | wip |
| source/core/scopeOpen.js | - | wip |
| source/core/serviceRegister.js | - | wip |
| source/core/sessionKeep.js | - | wip |
| source/core/settingsBind.js | - | wip |
| source/core/settingsResolve.js | - | wip |
| source/core/settingsSave.js | - | wip |
| source/module/camera/lib/bodyMove.js | - | wip |
| source/module/camera/lib/bodyShape.js | - | wip |
| source/module/camera/lib/bodyStand.js | - | wip |
| source/module/camera/lib/poseKeep.js | - | wip |
| source/module/camera/mode/surveyor.js | - | wip |
| source/module/camera/mode/walk.js | - | wip |
| source/module/camera/module.js | - | wip |
| source/module/camera/module.json | - | wip |
| source/module/content/lib/sceneIndex.js | - | wip |
| source/module/content/lib/sourceCheck.js | - | wip |
| source/module/content/module.js | - | wip |
| source/module/content/module.json | - | wip |
| source/module/content/source/engine.js | - | wip |
| source/module/content/source/user.js | - | wip |
| source/module/editor/lib/panelDock.js | - | wip |
| source/module/editor/lib/sectionList.js | - | wip |
| source/module/editor/module.js | - | wip |
| source/module/editor/module.json | - | wip |
| source/module/hud/module.js | - | wip |
| source/module/hud/module.json | - | wip |
| source/module/input/device/keyboardMouse.js | - | wip |
| source/module/input/lib/shortcutBlock.js | - | wip |
| source/module/input/module.js | - | wip |
| source/module/input/module.json | - | wip |
| source/module/interaction/module.js | - | wip |
| source/module/interaction/module.json | - | wip |
| source/module/menu/lib/screenBuild.js | - | wip |
| source/module/menu/lib/settingsBuild.js | - | wip |
| source/module/menu/module.js | - | wip |
| source/module/menu/module.json | - | wip |
| source/module/menu/screen/closed.js | - | wip |
| source/module/menu/screen/main.js | - | wip |
| source/module/menu/screen/pause.js | - | wip |
| source/module/menu/screen/scenes.js | - | wip |
| source/module/menu/screen/settings.js | - | wip |
| source/module/popup/module.js | - | wip |
| source/module/popup/module.json | - | wip |
| source/module/rendering/module.js | - | wip |
| source/module/rendering/module.json | - | wip |
| source/module/rendering/style/pr.js | - | wip |
| source/module/theme/module.js | - | wip |
| source/module/theme/module.json | - | wip |
| source/module/theme/preset/dark.js | - | wip |
| source/module/theme/preset/light.js | - | wip |
| source/module/world/collider/bounds.js | - | wip |
| source/module/world/collider/mesh.js | - | wip |
| source/module/world/collider/none.js | - | wip |
| source/module/world/entity/box.js | - | wip |
| source/module/world/environment/ground.js | - | wip |
| source/module/world/environment/landmarks.js | - | wip |
| source/module/world/environment/lighting.js | - | wip |
| source/module/world/environment/sky.js | - | wip |
| source/module/world/lib/geometryBake.js | - | wip |
| source/module/world/lib/sceneParse.js | - | wip |
| source/module/world/lib/solidSet.js | - | wip |
| source/module/world/lib/transformKeep.js | - | wip |
| source/module/world/module.js | - | wip |
| source/module/world/module.json | - | wip |
| source/module/world/system/sceneLoad.js | - | wip |
| source/module/world/system/sceneSerialize.js | - | wip |
| source/module/world/system/spatial.js | - | wip |
| source/shared/disposal/objectDispose.js | - | wip |
| source/shared/math/angleWrap.js | - | wip |
| source/shared/math/numberClamp.js | - | wip |
| source/shared/naming/nameHumanize.js | - | wip |
| source/shared/naming/nameUnique.js | - | wip |
| source/shared/plugin/callSafe.js | - | wip |
| source/shared/plugin/pluginTrack.js | - | wip |
| source/tool/check/check.js | - | wip |
| source/tool/check/lib/codeStrip.js | - | wip |
| source/tool/check/lib/globalCheck.js | - | wip |
| source/tool/check/lib/importCheck.js | - | wip |
| source/tool/check/lib/importRead.js | - | wip |
| source/tool/check/lib/kindRead.js | - | wip |
| source/tool/check/lib/layerFind.js | - | wip |
| source/tool/check/lib/reportPrint.js | - | wip |
| source/tool/check/lib/structureCheck.js | - | wip |
| source/tool/check/lib/treeRead.js | - | wip |
| source/tool/vite/contentScan.js | - | wip |
| source/tool/vite/contentWrite.js | - | wip |
| source/tool/vite/lib/directoryScan.js | - | wip |
| source/tool/vite/lib/directoryWalk.js | - | wip |
| source/tool/vite/lib/exportRead.js | - | wip |
| source/tool/vite/lib/fileEmit.js | - | wip |
| source/tool/vite/lib/fileMatch.js | - | wip |
| source/tool/vite/lib/fileServe.js | - | wip |
| source/tool/vite/lib/fileWatch.js | - | wip |
| source/tool/vite/lib/fileWrite.js | - | wip |
| source/tool/vite/lib/gitAttributesRead.js | - | wip |
| source/tool/vite/lib/hiddenCheck.js | - | wip |
| source/tool/vite/lib/jsonSend.js | - | wip |
| source/tool/vite/lib/packFind.js | - | wip |
| source/tool/vite/lib/pathContain.js | - | wip |
| source/tool/vite/lib/pathNormalize.js | - | wip |
| source/tool/vite/lib/pathRealContain.js | - | wip |
| source/tool/vite/lib/projectRootFind.js | - | wip |
| source/tool/vite/lib/requestBodyRead.js | - | wip |
| source/tool/vite/lib/sameOrigin.js | - | wip |
| source/tool/vite/lib/savedServe.js | - | wip |
| source/tool/vite/lib/settingsMerge.js | - | wip |
| source/tool/vite/lib/sourceRead.js | - | wip |
| source/tool/vite/lib/tableFormat.js | - | wip |
| source/tool/vite/lib/virtualModuleCreate.js | - | wip |
| source/tool/vite/lib/writeResolve.js | - | wip |
| source/tool/vite/lib/writeServe.js | - | wip |
| source/tool/vite/savedSync.js | - | wip |
| source/tool/vite/serverHttps.js | - | wip |
| source/tool/vite/settingsResolve.js | - | wip |
| source/tool/vite/sourceAppRoot.js | - | wip |
| source/tool/vite/sourceConfigScan.js | - | wip |
| source/tool/vite/sourceModuleScan.js | - | wip |
| source/ui-kit/lib/fieldBuild.js | - | wip |
| source/ui-kit/style/token.css | - | wip |
| source/ui-kit/style/tokenContract.js | - | wip |
| source/ui-kit/style/widget.css | - | wip |
| source/ui-kit/widget/buttonCreate.js | - | wip |
| source/ui-kit/widget/checkboxCreate.js | - | wip |
| source/ui-kit/widget/colorCreate.js | - | wip |
| source/ui-kit/widget/dropdownCreate.js | - | wip |
| source/ui-kit/widget/itemCreate.js | - | wip |
| source/ui-kit/widget/keymapCreate.js | - | wip |
| source/ui-kit/widget/numberCreate.js | - | wip |
| source/ui-kit/widget/panelCreate.js | - | wip |
| source/ui-kit/widget/readonlyCreate.js | - | wip |
| source/ui-kit/widget/sectionCreate.js | - | wip |
| source/ui-kit/widget/shelfCreate.js | - | wip |
| source/ui-kit/widget/sliderCreate.js | - | wip |
| source/ui-kit/widgetRender.js | - | wip |

#### Content

1/3 completed (33.33%)

##### Overview

| engineContent folder | wip | done | total |
| :--- | ---: | ---: | ---: |
| lingPusITS | 2 | 1 | 3 |
| **total** | **2** | **1** | **3** |

##### Detail

| engineContent full | nrp assign | status |
| :--- | :--- | :--- |
| content/engineContent/lingPusITS/pack.json | - | wip |
| content/engineContent/lingPusITS/scenes/lingpus-2026.scene.json | - | wip |
| content/engineContent/lingPusITS/thumbnails/lingpus-2026.webp | - | wip |

---

## License

MIT. See [LICENSE](LICENSE).
