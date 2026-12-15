# Overview

Scope, capabilities, technology stack, and design rules of LingPusSST Scene Viewer.

## What It Is

A Three.js scene player and editor built on a modular, plugin-style engine. The first content pack is Lingkar Perpustakaan ITS Surabaya.

- Loads a scene file (`*.scene.json`) from a content pack: `engineContent` (shared, tracked in git) or `userContent` (local, git-ignored). Both are writable from the editor in the dev server.
- Everything visible or tunable is a **module** or a **plugin**, found by folder scanning.
- Every default value lives in a settings file. The engine has no hardcoded content.

## Capabilities

### Player

- First-person walk through the scene.
- Hybrid capsule collision with gait, inertia, and landing camera feel.

### Editor

| Area | Capability |
| :--- | :--- |
| Workspace | Docked layout: `toolbar`, `sidebar` (Hierarchy, Inspector, Render, Scene tabs), `contentBrowser`, `stats`, `viewportGizmo` |
| Content browser | Live asset previews, click and drag placement |
| Telemetry | FPS, CPU, GPU, and draw statistics |
| Transform tools | `select`, `translate`, `rotate`, `scale` |
| Cameras | `surveyor` (orbit, pan, zoom), `drone` (free fly), hybrid `walk` |
| Projection | Perspective and orthographic toggle |
| View modes | `lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`, plus a live Reversed-Z toggle |
| Persistence | Save to a writable content pack (`content-write`) or download a local `.scene.json` |

Default key bindings are defined in the input and editor settings files. See [Configuration](configuration.md).

## Technology Stack

| Component | Role |
| :--- | :--- |
| Three.js (`three`) | Rendering |
| `three-mesh-bvh` | Collision queries |
| Vite | Dev server and build-time scanning |
| Plain JavaScript modules | Application code. No framework. |

## Design Rules

| Rule | How the code does it |
| :--- | :--- |
| Manageable | One purpose per file. The file name states what and where, and what it does. |
| Modular | A feature is a folder. A plugin is a file. Nothing is registered by hand: scanners find them. |
| Scalable | Add a file, not an edit. Adding a plugin changes no host, list, or manifest. |
| Configurable | Every number, name, color, key, and selector is in a `*Settings.js` file. User changes are saved as a diff in `saved/config/`. The settings screen is generated from `ui` descriptions. |
| No hardcode | Values are read with `ctx.settings.get(name)` only. Reading an unknown name throws. |
| Strict separation of concern | Layers with import rules, enforced by `npm run check`. Features communicate only through services, bus events, and parts. |

Related documents: [Architecture](architecture.md), [Import Rules](importRules.md), [Configuration](configuration.md).
