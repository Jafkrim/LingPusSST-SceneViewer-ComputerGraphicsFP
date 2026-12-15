# LingPusSST Scene Viewer

A Three.js scene player and editor built on a modular, plugin-style engine. Computer Graphics (Class C) final project, Informatics Engineering 2026. The first content pack is Lingkar Perpustakaan ITS Surabaya.

## Team 8 - LingPusSST

| NRP | Member Name |
| :--- | :--- |
| 5025241040 | Ja'far Balyan Al Karim |
| 5025241107 | Muhammad Zahran Rizki Primanda |
| 5025241111 | Hanif Aqil Janardana |
| 5025241223 | Muhammad Akhdan Alwaafy |

## Features

- Scene player: first-person walk with hybrid capsule collision.
- Scene editor: docked workspace, transform tools, multiple cameras, and viewport view modes.
- Plugin-based engine: features are folders, plugins are files, and scanners find them.
- Configuration-driven: every default is a settings file, and the settings screen is generated from it.
- Enforced architecture: layer import rules are verified by `npm run check`.

See [Overview](docs/overview.md) for the full capability list and design rules.

## Quick Start

Requires Node.js `>=22.12.0`.

```bash
git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
cd LingPusSST-SceneViewer-ComputerGraphicsFP
npm install
npm run dev
```

Open `http://localhost:12169`. Details and verification steps are in [Getting Started](docs/gettingStarted.md).

## Documentation

| Document | Concern |
| :--- | :--- |
| [Getting Started](docs/gettingStarted.md) | Requirements, install, run, scripts, verification |
| [Overview](docs/overview.md) | Scope, capabilities, technology stack, design rules |
| [Architecture](docs/architecture.md) | Layers, boot flow, frame loop, app modes, module wiring |
| [Project Structure](docs/projectStructure.md) | Repository layout and naming rules |
| [Configuration](docs/configuration.md) | Settings files, `ui` field types, saved data |
| [Plugin Contract](docs/pluginContract.md) | Plugin file format and per-host contracts |
| [Runtime API](docs/runtimeApi.md) | `ctx` API, services, bus events, `module.json`, console tools |
| [Import Rules](docs/importRules.md) | Layer import matrix, engine rules, checker findings |
| [Extending the Engine](docs/extendingEngine.md) | What can be added, adding a plugin or a feature |
| [Content Packs](docs/contentPacks.md) | Pack layout, scene format, asset acceptance |
| [Vite Tooling](docs/viteTooling.md) | Vite plugins, virtual modules, write guards |

### Reading Paths

| Goal | Start with |
| :--- | :--- |
| Run the project | [Getting Started](docs/gettingStarted.md) |
| Understand how it works | [Architecture](docs/architecture.md) |
| Change a default value | [Configuration](docs/configuration.md) |
| Add a plugin or feature | [Extending the Engine](docs/extendingEngine.md), then [Plugin Contract](docs/pluginContract.md) |
| Add a scene or asset | [Content Packs](docs/contentPacks.md) |

## License

MIT. See [LICENSE](LICENSE).
