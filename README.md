<div align="center">

# LingPusSST Scene Viewer

**A Three.js scene player and editor built on a modular, plugin-style engine.**

Computer Graphics (Class C) final project · Informatics Engineering 2026
First content pack: *Lingkar Perpustakaan ITS Surabaya*

[Quick Start](#quick-start) · [Documentation](#documentation) · [Project Structure](#project-structure) · [Team](#team)

</div>

---

## Overview

LingPusSST Scene Viewer loads a scene file (`*.scene.json`) from a content pack and lets the player walk through it in first person with collision. An editor mode exists and is under construction.

The engine has no hardcoded content. Every visible or tunable feature is a **module** or **plugin** discovered by folder scanning, and every default value lives in a **settings file**.

### Features

| | |
| :--- | :--- |
| **First-person walk** | Capsule body with gravity, jump, step-up and slope handling, collision through `three-mesh-bvh`. |
| **Content packs** | Scenes, models, textures and audio are dropped into `content/<source>/<pack>/`. No code change needed. |
| **Plugin architecture** | A feature is a folder, a plugin is a file. No host, list or manifest is edited when adding one. |
| **Generated settings screen** | Built from `ui` descriptions in settings files. A new setting appears without a screen edit. |
| **Error isolation** | A failed plugin never stops the app. The console reports why. |
| **Enforced layering** | `npm run check` verifies import rules and plugin wiring. |

### Stack

Three.js · `three-mesh-bvh` · Vite (dev server and build-time scanning) · plain JavaScript modules, no framework.

---

## Quick Start

**Requirements:** [Node.js](https://nodejs.org/) `>=22.12.0` and npm.

```bash
git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
cd LingPusSST-SceneViewer-ComputerGraphicsFP
npm install
npm run dev
```

Open `http://localhost:12169`.

| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server (the only supported way to run). |
| `npm run check` | Check import rules and plugin wiring. Must print `0 errors, 0 warnings`. |

More detail: [Getting Started](docs/gettingStarted.md).

---

## Architecture at a Glance

```mermaid
flowchart LR
    A[app<br/>index.html, main.js] --> B[core<br/>kernel lifecycles]
    A --> C[module<br/>features and plugins]
    C --> D[ui-kit<br/>widgets and tokens]
    C --> E[shared<br/>stateless helpers]
    B --> F[config<br/>default settings]
    C -. services, bus, parts .-> C
    G[tool<br/>Vite plugins and checker] -. scans .-> C
    G -. scans .-> F
```

The app moves between four modes. Only modules that declare a mode run in it.

```mermaid
stateDiagram-v2
    [*] --> menu
    menu --> playing
    menu --> editing
    playing --> paused
    playing --> editing
    paused --> playing
    paused --> editing
    paused --> menu
    editing --> playing
    editing --> menu
```

### Design Rules

| Rule | In practice |
| :--- | :--- |
| Manageable | One purpose per file, named for what/where and what it does. |
| Modular | Feature = folder. Plugin = file. Scanners find them, nothing is registered by hand. |
| Scalable | Add a file, not an edit. |
| Configurable | Every number, name, color, key and selector is in a `*Settings.js`. User changes are saved as a diff. |
| No hardcode | `ctx.settings.get(name)` only. Reading an unknown name throws. |
| Separation of concern | Layered imports enforced by `npm run check`. Features talk only through services, bus and parts. |

See [Design Rules](docs/designRules.md) for the full explanation.

---

## Project Structure

```text
.
├── source/      # All project code
│   ├── app/         # Browser entry: index.html, main.js, style.css
│   ├── config/      # Default settings, plain data
│   ├── core/        # Kernel: lifecycles only
│   ├── module/      # Features: <feature>/<plugin kind>/<file>.js
│   ├── ui-kit/      # Shared UI widgets and style tokens
│   ├── shared/      # Stateless browser helpers
│   └── tool/        # Node code: Vite plugins and the checker
├── content/     # Scenes and assets, scanned at start
├── saved/       # Per-user data, git-ignored
└── vite.config.js
```

Full annotated trees and naming rules: [Project Structure](docs/projectStructure.md).

---

## Documentation

### Using the engine

| Page | What it covers |
| :--- | :--- |
| [Getting Started](docs/gettingStarted.md) | Install, run, scripts, dev server notes |
| [Design Rules](docs/designRules.md) | What the engine is and the rules behind the code |
| [Engine Runtime](docs/engineRuntime.md) | Boot flow, frame loop, menu, playing, pause |
| [App Modes](docs/appModes.md) | Modes and allowed transitions |
| [Modules](docs/modules.md) | Module wiring table |
| [Vite Plugins](docs/vitePlugins.md) | Scanners, virtual modules, write guards |
| [Saved Data](docs/savedData.md) | What is saved and where |
| [Console Tools](docs/consoleTools.md) | Browser console helpers |
| [Project Structure](docs/projectStructure.md) | Folder trees and naming rules |

### Extending the engine

| Page | What it covers |
| :--- | :--- |
| [Extending the Engine](docs/extendingEngine.md) | Fixed vs programmable, what can be added, rules to follow |
| [Adding Features](docs/addingFeatures.md) | Add a plugin or a whole feature, step by step |
| [Plugin Contracts](docs/pluginContracts.md) | What each host passes to and expects from its plugins |
| [Plugin File Format](docs/pluginFileFormat.md) | Exports, metadata rules, error isolation, `frame` object |
| [Settings File Format](docs/settingsFileFormat.md) | Defaults, `ui` descriptions, saved overrides |
| [ctx API](docs/ctxApi.md) | Everything a module or plugin can call |
| [Feature Communication](docs/featureCommunication.md) | Services, bus events, parts, `module.json` keys |
| [Import Rules](docs/importRules.md) | Layer import matrix enforced by the checker |
| [Adding Content](docs/addingContent.md) | Packs, scenes and the scene file format |

---

## Team

**Team 8 · LingPusSST**

| NRP | Member |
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

- Loads a scene file (`*.scene.json`) from a content pack (`engineContent` or writable `userContent`).
- Player walks the scene in first person with hybrid capsule collision + gait/inertia/landing camera feel.
- Full Editor mode: docked workspace (`toolbar`, `sidebar` with Hierarchy/Inspector/Render/Scene tabs, `contentBrowser` with live asset previews & click/drag placement, `stats` FPS/CPU/GPU/draw telemetry, `viewportGizmo` axis cube), transform gizmos (`select`, `translate`, `rotate`, `scale`), multi-camera editing (`surveyor` orbit/pan/zoom, `drone` free-fly, hybrid `walk`) with Perspective/Orthographic toggle (`Y`), 6 viewport view modes (`lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`) + live Reversed-Z toggle, and scene saving directly to `content/userContent/` packs (`content-write`) or local `.scene.json` download.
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
     2. `entity` plugins (`box`, `shape`, `light`, `model` with Draco/Meshopt/`BatchedMesh`, `prefab`) build objects into `WorldEntities` / `LightingRig` containers.
     3. `spatial` makes a solid set (BVH), one `collider` plugin (`mesh`, `bounds`, `none`) per object (kept in sync incrementally).
     4. `environment` plugins (`sky`, `lighting`, `ground`, `landmarks`, `hdri`) are added.
   - `camera` runs hybrid `walk` mode (capsule, gravity, jump, step-up, slopes + inertial accel/decel, `turnAroundBoost`, toggled `crouch`, gait head bob, and landing spring) from the `playerStart` entity.
   - `rendering` draws with the `pr` style and active `viewMode` (`lit` by default, with live Reversed-Z enabled when supported).
   - `input` holds the pointer lock.
   - "Loading" = module chunks of the mode fetched on demand.
8. **Pause and back.**
   - Losing pointer lock (Esc) → request `paused`. `pause` screen: Resume, Open editor, Settings, Main menu.
   - Resume → `playing`.
   - Open editor → `editing`. Activates the docked editor workspace (`toolbar`, `sidebar`, `contentBrowser`, `stats`, `viewportGizmo`), transform tools (`select`, `translate`, `rotate`, `scale`), `viewportGuides` (infinite ground grid, ortho planes, XYZ axes alongside scene environment with per-layer visibility toggles), `selectionOutline` & `transformGizmo` overlays, multi-camera switching (`walk` `1`, `surveyor` `2`, `drone` `3`, projection toggle `Y`, camera preset pie menu `` ` ``, panel/settings pie menu `Tab`), viewport view modes (`4`–`9`), and `Alt+S` / `Alt+O` / `Alt+N` save/load/new scene commands. Key bound to `app.play` (default `P`) → `playing`.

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
│   ├── input/                  # Keyboard, mouse, chords, wheel/pinch, pointer lock # kind: device/
│   ├── camera/                 # Camera ownership, persp/ortho, hybrid walk, surveyor, drone # kind: mode/
│   ├── world/                  # Loaded scene, entities, batching, collision, environment # kinds: entity/ collider/ system/ environment/
│   ├── rendering/              # Renderer, Reversed-Z, GPU telemetry, frame look # kinds: style/ viewMode/ postProcess/ (pass/ reserved)
│   ├── content/                # Asset index, sources (engine, user), workspace scene save # kind: source/
│   ├── theme/                  # Colors and UI scale as CSS variables             # kind: preset/
│   ├── menu/                   # Full-screen menu screens                         # kind: screen/
│   ├── interaction/            # Look at object, press key, something happens     # kind: action/
│   ├── hud/                    # Always-on-screen info, not clickable             # kind: element/
│   ├── popup/                  # Appears on demand (confirm, pieMenu, settingsModal) # kind: item/
│   └── editor/                 # Everything for editing a scene                   # kinds: tool/ panel/ inspectorSection/ command/
│       # every feature = module.json (wiring) + module.js (host code) + lib/ (private helpers)
│
├── ui-kit/                     # Shared UI building blocks
│   ├── style/                  # token.css (default values), tokenContract.js, tokenRead.js, widget.css
│   ├── widget/                 # Layout/editor: dockLayout, panel, section, item, shelf, toolbar, tabs, tree, assetGrid, pieMenu, statList, axisGizmo, settingsTree. Fields: button, slider, number, scrubNumber, vectorRow, checkbox, dropdown, readonly, color, keymap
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
| Asset type builder (`box`, `shape`, `light`, `model`, `prefab`) | `module/world/entity/` | plugin + settings |
| Collider kind (`mesh`, `bounds`, `none`) | `module/world/collider/` | plugin + settings |
| World system (`sceneLoad`, `sceneSerialize`, `spatial`) | `module/world/system/` | plugin + settings |
| Environment feature (`sky`, `lighting`, `ground`, `landmarks`, `hdri`, `viewportGuides`...) | `module/world/environment/` | plugin + settings |
| Rendering style (`pr` now, toon later) | `module/rendering/style/` | plugin + settings |
| Viewport view mode (`lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`) | `module/rendering/viewMode/` | plugin + settings |
| Screen effect over the frame (`bloomGrade`, `selectionOutline`, `transformGizmo`...) | `module/rendering/postProcess/` | plugin + settings |
| Theme preset (dark, light...) | `module/theme/preset/` | plugin + settings (tokens are the settings) |
| Menu screen | `module/menu/screen/` | plugin + settings |
| Content source | `module/content/source/` | plugin + settings |
| Interaction action (`info`, `teleport`, `toggleLight`, `toggleVisibility`...) | `module/interaction/action/` | plugin + settings |
| HUD element (`crosshair`, `interactPrompt`, `compass`, `controlsHint`...) | `module/hud/element/` | plugin + settings |
| Popup item (`confirm`, `infoCard`, `pieMenu`, `settingsModal`) | `module/popup/item/` | plugin + settings |
| Editor tool / panel / inspector section / command | `module/editor/{tool,panel,inspectorSection,command}/` | plugin + settings |
| New field type for settings screen | `ui-kit/widget/<type>Create.js` | one widget file |
| New asset file type | `.gitattributes` + `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`) | one line each |
| Scene, model, texture, sound | `content/<source>/<pack>/<folder>/` | the file (+ `pack.json` for a new pack) |
| Whole new feature | `module/<feature>/` | `module.json` + `module.js` (+ plugin folders) |

`rendering/pass` is reserved: the host does not read it yet, so `npm run check` warns about files there.

#### Plugin Contract per Host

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
| `interaction/action` | `{}` | `{ run(target, params) }` | Run via `interaction.run(id, target, params)` → `{ ok, result }` or `{ ok:false, reason }`, never throws |
| `hud/element` | `{}` | `{ build() -> element }` | Optional `update(ctx, frame)` each frame while shown. Mounted in setting `mount`. Not clickable |
| `popup/item` | `{}` | `{ build(params, { close(value) }) -> element }` | Open via `popup.open(id, params)`. Same id again closes the first. Settings: `mount`, `closeOnModeChange` |
| `editor/tool` | `{ selection }` | Work in `activate`/`update`/`ctx.on` | Only the chosen tool runs: setting `tool` |
| `editor/panel` | `{ selection }` | `{ title, slot, build(), dockMeta? }` (`slot`: `'top' \| 'right' \| 'bottom' \| 'overlay'`) | Host docks it via `panelDock` in a ui-kit layout inside setting `mount` |
| `editor/inspectorSection` | `{ selection }` | `{ title, supports(selection), build(selection) }` | Asked by `editor.sections(selection)` |
| `editor/command` | `{ selection }` | `{ run(params) }` | Run via `editor.run(id, params)` |

World host `store`: `info { id, name, hdri }`, `roots { entities, lighting }`, `entities Map id -> { data, object }`, `environments Map`, `guides`, `hdri`, `batchPool`, `shadowFit`, `builder(type)`, `collider(name)`, `solids.add(object, colliderName, owner) -> remove()`, `spawnEntity`, `removeEntity`, `schemaVersion`, `spawnCategory`, `defaultSceneName`.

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

Bus events: `mode:changed`, `settings:changed`, `module:failed`, `module:progress`, `bus:error`, `app:flush`, `theme:applied`, `input:click`, `input:lockChanged`, `input:action`, `input:actionUp`, `input:wheel`, `input:pinch`, `input:pointerDown`, `input:pointerMove`, `input:pointerUp`, `world:sceneLoaded`, `world:entityAdded`, `world:entityRemoved`, `world:transformUpdated`, `world:entityTransformed`, `world:environmentChanged`, `world:hdriChanged`, `world:timeOfDayChanged`, `world:setTimeOfDay`, `world:changed`, `camera:modeChanged`, `camera:activeCameraChanged`, `camera:lensChanged`, `rendering:resized`, `rendering:viewModeChanged`, `rendering:reversedZChanged`, `interaction:focusChanged`, `interaction:ran`, `editor:selectionChanged`, `editor:toolChanged`, `editor:spaceChanged`, `editor:panelVisibilityChanged`, `editor:hudChanged`, `editor:sceneSaved`, `editor:historyChanged`.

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
- Scene file `*.scene.json`: `{ version, name, environment?, entities: [{ id, name, category, asset?: { type, ... }, transform: { position, rotation?, scale? }, metadata }] }`.
  - `version` must equal `schemaVersion` (world setting).
  - Entity with `category` = `playerStart` (setting `spawnCategory`) marks the spawn point.
  - `asset.type` = name of an `world/entity` plugin (`box`, `shape`, `light`, `model`, `prefab`).
- Scene needs a new asset type → add the `world/entity` plugin first (and a `collider` if the default is not right).
- Scene id = `<pack id>:<scene name>`. Neither may contain `:`.

---

### Development Progress

- **done** = written and working in its current scope.
- **wip** = stub or placeholder still to replace.
- Only existing files are counted. Folders holding only `.gitkeep` (plugin folders of `interaction`, `hud`, `rendering/pass`, empty content folders) count 0.
- `nrp assign` = `-` until a file is assigned to a member.
- Overview rows are top-level folders; each row includes everything inside its subfolders.

#### Engine

362/362 completed (100.00%)

##### Overview

| source folder | wip | done | total |
| :--- | ---: | ---: | ---: |
| app | 0 | 3 | 3 |
| config | 0 | 96 | 96 |
| core | 0 | 41 | 41 |
| module | 0 | 140 | 140 |
| shared | 0 | 10 | 10 |
| tool | 0 | 43 | 43 |
| ui-kit | 0 | 29 | 29 |
| **total** | **0** | **362** | **362** |

##### Detail

| source full | nrp assign | status |
| :--- | :--- | :--- |
| source/app/index.html | - | done |
| source/app/main.js | - | done |
| source/app/style.css | - | done |
| source/config/checkSettings.js | - | done |
| source/config/coreSettings.js | - | done |
| source/config/module/camera/cameraSettings.js | - | done |
| source/config/module/camera/mode/droneSettings.js | - | done |
| source/config/module/camera/mode/surveyorSettings.js | - | done |
| source/config/module/camera/mode/walkSettings.js | - | done |
| source/config/module/content/contentSettings.js | - | done |
| source/config/module/content/source/engineSettings.js | - | done |
| source/config/module/content/source/userSettings.js | - | done |
| source/config/module/editor/command/captureScreenshotSettings.js | - | done |
| source/config/module/editor/command/deleteSelectionSettings.js | - | done |
| source/config/module/editor/command/dropToGroundSettings.js | - | done |
| source/config/module/editor/command/duplicateSelectionSettings.js | - | done |
| source/config/module/editor/command/loadSceneSettings.js | - | done |
| source/config/module/editor/command/newSceneSettings.js | - | done |
| source/config/module/editor/command/openSettingsSettings.js | - | done |
| source/config/module/editor/command/redoSettings.js | - | done |
| source/config/module/editor/command/saveSceneSettings.js | - | done |
| source/config/module/editor/command/spawnPresetSettings.js | - | done |
| source/config/module/editor/command/toggleHudSettings.js | - | done |
| source/config/module/editor/command/toggleSpaceSettings.js | - | done |
| source/config/module/editor/command/undoSettings.js | - | done |
| source/config/module/editor/editorSettings.js | - | done |
| source/config/module/editor/inspectorSection/entitySectionSettings.js | - | done |
| source/config/module/editor/inspectorSection/interactionSectionSettings.js | - | done |
| source/config/module/editor/inspectorSection/lightSectionSettings.js | - | done |
| source/config/module/editor/inspectorSection/materialSectionSettings.js | - | done |
| source/config/module/editor/inspectorSection/transformSectionSettings.js | - | done |
| source/config/module/editor/panel/contentBrowserSettings.js | - | done |
| source/config/module/editor/panel/sidebarSettings.js | - | done |
| source/config/module/editor/panel/statsSettings.js | - | done |
| source/config/module/editor/panel/toolbarSettings.js | - | done |
| source/config/module/editor/panel/viewportGizmoSettings.js | - | done |
| source/config/module/editor/tool/rotateSettings.js | - | done |
| source/config/module/editor/tool/scaleSettings.js | - | done |
| source/config/module/editor/tool/selectSettings.js | - | done |
| source/config/module/editor/tool/translateSettings.js | - | done |
| source/config/module/hud/element/compassSettings.js | - | done |
| source/config/module/hud/element/controlsHintSettings.js | - | done |
| source/config/module/hud/element/crosshairSettings.js | - | done |
| source/config/module/hud/element/interactPromptSettings.js | - | done |
| source/config/module/hud/hudSettings.js | - | done |
| source/config/module/input/device/keyboardMouseSettings.js | - | done |
| source/config/module/input/inputSettings.js | - | done |
| source/config/module/interaction/action/infoSettings.js | - | done |
| source/config/module/interaction/action/teleportSettings.js | - | done |
| source/config/module/interaction/action/toggleLightSettings.js | - | done |
| source/config/module/interaction/action/toggleVisibilitySettings.js | - | done |
| source/config/module/interaction/interactionSettings.js | - | done |
| source/config/module/menu/menuSettings.js | - | done |
| source/config/module/menu/screen/closedSettings.js | - | done |
| source/config/module/menu/screen/mainSettings.js | - | done |
| source/config/module/menu/screen/pauseSettings.js | - | done |
| source/config/module/menu/screen/scenesSettings.js | - | done |
| source/config/module/menu/screen/settingsSettings.js | - | done |
| source/config/module/popup/item/confirmSettings.js | - | done |
| source/config/module/popup/item/infoCardSettings.js | - | done |
| source/config/module/popup/item/pieMenuSettings.js | - | done |
| source/config/module/popup/item/settingsModalSettings.js | - | done |
| source/config/module/popup/popupSettings.js | - | done |
| source/config/module/rendering/postProcess/bloomGradeSettings.js | - | done |
| source/config/module/rendering/postProcess/selectionOutlineSettings.js | - | done |
| source/config/module/rendering/postProcess/transformGizmoSettings.js | - | done |
| source/config/module/rendering/renderingSettings.js | - | done |
| source/config/module/rendering/style/claySettings.js | - | done |
| source/config/module/rendering/style/prSettings.js | - | done |
| source/config/module/rendering/style/toonSettings.js | - | done |
| source/config/module/rendering/viewMode/collisionSettings.js | - | done |
| source/config/module/rendering/viewMode/lightingSettings.js | - | done |
| source/config/module/rendering/viewMode/litSettings.js | - | done |
| source/config/module/rendering/viewMode/reflectionSettings.js | - | done |
| source/config/module/rendering/viewMode/unlitSettings.js | - | done |
| source/config/module/rendering/viewMode/wireframeSettings.js | - | done |
| source/config/module/theme/preset/darkSettings.js | - | done |
| source/config/module/theme/preset/lightSettings.js | - | done |
| source/config/module/theme/themeSettings.js | - | done |
| source/config/module/world/collider/boundsSettings.js | - | done |
| source/config/module/world/collider/meshSettings.js | - | done |
| source/config/module/world/entity/boxSettings.js | - | done |
| source/config/module/world/entity/lightSettings.js | - | done |
| source/config/module/world/entity/modelSettings.js | - | done |
| source/config/module/world/entity/prefabSettings.js | - | done |
| source/config/module/world/entity/shapeSettings.js | - | done |
| source/config/module/world/environment/fogSettings.js | - | done |
| source/config/module/world/environment/groundSettings.js | - | done |
| source/config/module/world/environment/hdriSettings.js | - | done |
| source/config/module/world/environment/landmarksSettings.js | - | done |
| source/config/module/world/environment/lightingSettings.js | - | done |
| source/config/module/world/environment/skySettings.js | - | done |
| source/config/module/world/environment/viewportGuidesSettings.js | - | done |
| source/config/module/world/system/sceneLoadSettings.js | - | done |
| source/config/module/world/system/sceneSerializeSettings.js | - | done |
| source/config/module/world/system/spatialSettings.js | - | done |
| source/config/module/world/worldSettings.js | - | done |
| source/config/projectSettings.js | - | done |
| source/config/viteSettings.js | - | done |
| source/core/bootStart.js | - | done |
| source/core/busCreate.js | - | done |
| source/core/lib/callDebounce.js | - | done |
| source/core/lib/callThrottle.js | - | done |
| source/core/lib/clockAdvance.js | - | done |
| source/core/lib/contextCreate.js | - | done |
| source/core/lib/frameBuild.js | - | done |
| source/core/lib/guardAsk.js | - | done |
| source/core/lib/guardUnload.js | - | done |
| source/core/lib/launchKeep.js | - | done |
| source/core/lib/manifestRead.js | - | done |
| source/core/lib/modeCollect.js | - | done |
| source/core/lib/modeMatch.js | - | done |
| source/core/lib/moduleCheck.js | - | done |
| source/core/lib/moduleImport.js | - | done |
| source/core/lib/moduleSort.js | - | done |
| source/core/lib/pageHook.js | - | done |
| source/core/lib/pageReload.js | - | done |
| source/core/lib/partCollect.js | - | done |
| source/core/lib/phaseRun.js | - | done |
| source/core/lib/pluginCheck.js | - | done |
| source/core/lib/rafDrive.js | - | done |
| source/core/lib/savedFetch.js | - | done |
| source/core/lib/sessionSlug.js | - | done |
| source/core/lib/settingsDiff.js | - | done |
| source/core/lib/settingsMerge.js | - | done |
| source/core/lib/stepSplit.js | - | done |
| source/core/lib/storageWrap.js | - | done |
| source/core/lib/transitionCheck.js | - | done |
| source/core/lib/uiCheck.js | - | done |
| source/core/logWrite.js | - | done |
| source/core/loopRun.js | - | done |
| source/core/modeSwitch.js | - | done |
| source/core/moduleRun.js | - | done |
| source/core/pluginRun.js | - | done |
| source/core/scopeOpen.js | - | done |
| source/core/serviceRegister.js | - | done |
| source/core/sessionKeep.js | - | done |
| source/core/settingsBind.js | - | done |
| source/core/settingsResolve.js | - | done |
| source/core/settingsSave.js | - | done |
| source/module/camera/lib/bodyMove.js | - | done |
| source/module/camera/lib/bodyShape.js | - | done |
| source/module/camera/lib/bodyStand.js | - | done |
| source/module/camera/lib/poseKeep.js | - | done |
| source/module/camera/lib/walkFeel.js | - | done |
| source/module/camera/mode/drone.js | - | done |
| source/module/camera/mode/surveyor.js | - | done |
| source/module/camera/mode/walk.js | - | done |
| source/module/camera/module.js | - | done |
| source/module/camera/module.json | - | done |
| source/module/content/lib/assetIndex.js | - | done |
| source/module/content/lib/sceneIndex.js | - | done |
| source/module/content/lib/sourceCheck.js | - | done |
| source/module/content/module.js | - | done |
| source/module/content/module.json | - | done |
| source/module/content/source/engine.js | - | done |
| source/module/content/source/user.js | - | done |
| source/module/editor/command/captureScreenshot.js | - | done |
| source/module/editor/command/deleteSelection.js | - | done |
| source/module/editor/command/dropToGround.js | - | done |
| source/module/editor/command/duplicateSelection.js | - | done |
| source/module/editor/command/loadScene.js | - | done |
| source/module/editor/command/newScene.js | - | done |
| source/module/editor/command/openSettings.js | - | done |
| source/module/editor/command/redo.js | - | done |
| source/module/editor/command/saveScene.js | - | done |
| source/module/editor/command/spawnPreset.js | - | done |
| source/module/editor/command/toggleHud.js | - | done |
| source/module/editor/command/toggleSpace.js | - | done |
| source/module/editor/command/undo.js | - | done |
| source/module/editor/inspectorSection/entitySection.js | - | done |
| source/module/editor/inspectorSection/interactionSection.js | - | done |
| source/module/editor/inspectorSection/lightSection.js | - | done |
| source/module/editor/inspectorSection/materialSection.js | - | done |
| source/module/editor/inspectorSection/transformSection.js | - | done |
| source/module/editor/lib/assetPreview.js | - | done |
| source/module/editor/lib/gizmoDrag.js | - | done |
| source/module/editor/lib/historyStack.js | - | done |
| source/module/editor/lib/panelDock.js | - | done |
| source/module/editor/lib/pickEntity.js | - | done |
| source/module/editor/lib/placementSession.js | - | done |
| source/module/editor/lib/sectionList.js | - | done |
| source/module/editor/lib/toolBase.js | - | done |
| source/module/editor/module.js | - | done |
| source/module/editor/module.json | - | done |
| source/module/editor/panel/contentBrowser.js | - | done |
| source/module/editor/panel/sidebar.js | - | done |
| source/module/editor/panel/stats.js | - | done |
| source/module/editor/panel/toolbar.js | - | done |
| source/module/editor/panel/viewportGizmo.js | - | done |
| source/module/editor/tool/rotate.js | - | done |
| source/module/editor/tool/scale.js | - | done |
| source/module/editor/tool/select.js | - | done |
| source/module/editor/tool/translate.js | - | done |
| source/module/hud/element/compass.js | - | done |
| source/module/hud/element/controlsHint.js | - | done |
| source/module/hud/element/crosshair.js | - | done |
| source/module/hud/element/interactPrompt.js | - | done |
| source/module/hud/module.js | - | done |
| source/module/hud/module.json | - | done |
| source/module/input/device/keyboardMouse.js | - | done |
| source/module/input/lib/chordMatch.js | - | done |
| source/module/input/lib/shortcutBlock.js | - | done |
| source/module/input/module.js | - | done |
| source/module/input/module.json | - | done |
| source/module/interaction/action/info.js | - | done |
| source/module/interaction/action/teleport.js | - | done |
| source/module/interaction/action/toggleLight.js | - | done |
| source/module/interaction/action/toggleVisibility.js | - | done |
| source/module/interaction/lib/raycastTarget.js | - | done |
| source/module/interaction/module.js | - | done |
| source/module/interaction/module.json | - | done |
| source/module/menu/lib/screenBuild.js | - | done |
| source/module/menu/lib/settingsBuild.js | - | done |
| source/module/menu/module.js | - | done |
| source/module/menu/module.json | - | done |
| source/module/menu/screen/closed.js | - | done |
| source/module/menu/screen/main.js | - | done |
| source/module/menu/screen/pause.js | - | done |
| source/module/menu/screen/scenes.js | - | done |
| source/module/menu/screen/settings.js | - | done |
| source/module/popup/item/confirm.js | - | done |
| source/module/popup/item/infoCard.js | - | done |
| source/module/popup/item/pieMenu.js | - | done |
| source/module/popup/item/settingsModal.js | - | done |
| source/module/popup/module.js | - | done |
| source/module/popup/module.json | - | done |
| source/module/rendering/lib/depthMode.js | - | done |
| source/module/rendering/lib/gizmoMesh.js | - | done |
| source/module/rendering/lib/gpuTimer.js | - | done |
| source/module/rendering/lib/sceneOverride.js | - | done |
| source/module/rendering/module.js | - | done |
| source/module/rendering/module.json | - | done |
| source/module/rendering/postProcess/bloomGrade.js | - | done |
| source/module/rendering/postProcess/selectionOutline.js | - | done |
| source/module/rendering/postProcess/transformGizmo.js | - | done |
| source/module/rendering/style/clay.js | - | done |
| source/module/rendering/style/pr.js | - | done |
| source/module/rendering/style/toon.js | - | done |
| source/module/rendering/viewMode/collision.js | - | done |
| source/module/rendering/viewMode/lighting.js | - | done |
| source/module/rendering/viewMode/lit.js | - | done |
| source/module/rendering/viewMode/reflection.js | - | done |
| source/module/rendering/viewMode/unlit.js | - | done |
| source/module/rendering/viewMode/wireframe.js | - | done |
| source/module/theme/module.js | - | done |
| source/module/theme/module.json | - | done |
| source/module/theme/preset/dark.js | - | done |
| source/module/theme/preset/light.js | - | done |
| source/module/world/collider/bounds.js | - | done |
| source/module/world/collider/mesh.js | - | done |
| source/module/world/collider/none.js | - | done |
| source/module/world/entity/box.js | - | done |
| source/module/world/entity/light.js | - | done |
| source/module/world/entity/model.js | - | done |
| source/module/world/entity/prefab.js | - | done |
| source/module/world/entity/shape.js | - | done |
| source/module/world/environment/fog.js | - | done |
| source/module/world/environment/ground.js | - | done |
| source/module/world/environment/hdri.js | - | done |
| source/module/world/environment/landmarks.js | - | done |
| source/module/world/environment/lighting.js | - | done |
| source/module/world/environment/sky.js | - | done |
| source/module/world/environment/viewportGuides.js | - | done |
| source/module/world/lib/batchGeometry.js | - | done |
| source/module/world/lib/batchPool.js | - | done |
| source/module/world/lib/directionalShadowFit.js | - | done |
| source/module/world/lib/geometryBake.js | - | done |
| source/module/world/lib/lightSync.js | - | done |
| source/module/world/lib/materialOverride.js | - | done |
| source/module/world/lib/sceneParse.js | - | done |
| source/module/world/lib/solidSet.js | - | done |
| source/module/world/lib/sunCycle.js | - | done |
| source/module/world/lib/surfaceSnap.js | - | done |
| source/module/world/lib/transformKeep.js | - | done |
| source/module/world/module.js | - | done |
| source/module/world/module.json | - | done |
| source/module/world/system/sceneLoad.js | - | done |
| source/module/world/system/sceneSerialize.js | - | done |
| source/module/world/system/spatial.js | - | done |
| source/shared/disposal/objectDispose.js | - | done |
| source/shared/math/angleDistance.js | - | done |
| source/shared/math/angleWrap.js | - | done |
| source/shared/math/numberClamp.js | - | done |
| source/shared/math/numberLerp.js | - | done |
| source/shared/naming/keyLabelFormat.js | - | done |
| source/shared/naming/nameHumanize.js | - | done |
| source/shared/naming/nameUnique.js | - | done |
| source/shared/plugin/callSafe.js | - | done |
| source/shared/plugin/pluginTrack.js | - | done |
| source/tool/check/check.js | - | done |
| source/tool/check/lib/codeStrip.js | - | done |
| source/tool/check/lib/globalCheck.js | - | done |
| source/tool/check/lib/importCheck.js | - | done |
| source/tool/check/lib/importRead.js | - | done |
| source/tool/check/lib/kindRead.js | - | done |
| source/tool/check/lib/layerFind.js | - | done |
| source/tool/check/lib/reportPrint.js | - | done |
| source/tool/check/lib/structureCheck.js | - | done |
| source/tool/check/lib/treeRead.js | - | done |
| source/tool/vite/contentScan.js | - | done |
| source/tool/vite/contentWrite.js | - | done |
| source/tool/vite/lib/directoryScan.js | - | done |
| source/tool/vite/lib/directoryWalk.js | - | done |
| source/tool/vite/lib/exportRead.js | - | done |
| source/tool/vite/lib/fileEmit.js | - | done |
| source/tool/vite/lib/fileMatch.js | - | done |
| source/tool/vite/lib/fileServe.js | - | done |
| source/tool/vite/lib/fileWatch.js | - | done |
| source/tool/vite/lib/fileWrite.js | - | done |
| source/tool/vite/lib/gitAttributesRead.js | - | done |
| source/tool/vite/lib/hiddenCheck.js | - | done |
| source/tool/vite/lib/jsonSend.js | - | done |
| source/tool/vite/lib/packFind.js | - | done |
| source/tool/vite/lib/pathContain.js | - | done |
| source/tool/vite/lib/pathNormalize.js | - | done |
| source/tool/vite/lib/pathRealContain.js | - | done |
| source/tool/vite/lib/projectRootFind.js | - | done |
| source/tool/vite/lib/requestBodyRead.js | - | done |
| source/tool/vite/lib/sameOrigin.js | - | done |
| source/tool/vite/lib/savedServe.js | - | done |
| source/tool/vite/lib/settingsMerge.js | - | done |
| source/tool/vite/lib/sourceRead.js | - | done |
| source/tool/vite/lib/tableFormat.js | - | done |
| source/tool/vite/lib/virtualModuleCreate.js | - | done |
| source/tool/vite/lib/writeResolve.js | - | done |
| source/tool/vite/lib/writeServe.js | - | done |
| source/tool/vite/savedSync.js | - | done |
| source/tool/vite/serverHttps.js | - | done |
| source/tool/vite/settingsResolve.js | - | done |
| source/tool/vite/sourceAppRoot.js | - | done |
| source/tool/vite/sourceConfigScan.js | - | done |
| source/tool/vite/sourceModuleScan.js | - | done |
| source/ui-kit/lib/fieldBuild.js | - | done |
| source/ui-kit/style/token.css | - | done |
| source/ui-kit/style/tokenContract.js | - | done |
| source/ui-kit/style/tokenRead.js | - | done |
| source/ui-kit/style/widget.css | - | done |
| source/ui-kit/widget/assetGridCreate.js | - | done |
| source/ui-kit/widget/axisGizmoCreate.js | - | done |
| source/ui-kit/widget/buttonCreate.js | - | done |
| source/ui-kit/widget/checkboxCreate.js | - | done |
| source/ui-kit/widget/colorCreate.js | - | done |
| source/ui-kit/widget/dockLayoutCreate.js | - | done |
| source/ui-kit/widget/dropdownCreate.js | - | done |
| source/ui-kit/widget/itemCreate.js | - | done |
| source/ui-kit/widget/keymapCreate.js | - | done |
| source/ui-kit/widget/numberCreate.js | - | done |
| source/ui-kit/widget/panelCreate.js | - | done |
| source/ui-kit/widget/pieMenuCreate.js | - | done |
| source/ui-kit/widget/readonlyCreate.js | - | done |
| source/ui-kit/widget/scrubNumberCreate.js | - | done |
| source/ui-kit/widget/sectionCreate.js | - | done |
| source/ui-kit/widget/settingsTreeCreate.js | - | done |
| source/ui-kit/widget/shelfCreate.js | - | done |
| source/ui-kit/widget/sliderCreate.js | - | done |
| source/ui-kit/widget/statListCreate.js | - | done |
| source/ui-kit/widget/tabsCreate.js | - | done |
| source/ui-kit/widget/toolbarCreate.js | - | done |
| source/ui-kit/widget/treeCreate.js | - | done |
| source/ui-kit/widget/vectorRowCreate.js | - | done |
| source/ui-kit/widgetRender.js | - | done |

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
