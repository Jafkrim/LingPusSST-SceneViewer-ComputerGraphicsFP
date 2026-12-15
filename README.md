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

## License

MIT. See [LICENSE](LICENSE).
