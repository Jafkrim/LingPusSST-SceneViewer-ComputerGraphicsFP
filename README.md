# LingPusSST Scene Viewer

A Three.js scene player and editor built on a modular, plugin-style engine. It is the final project of the Computer Graphics course (Class C), Informatics Engineering, 2026. The first content pack is Lingkar Perpustakaan ITS Surabaya.

## Features

- Loads scene files (`*.scene.json`) from content packs: read-only `engineContent` and writable `userContent`.
- First-person player with capsule collision, gravity, jumping, step-up and slope handling, and a camera with head bob and landing response.
- Scene editor with a docked workspace: hierarchy, inspector, render settings, content browser with asset previews, and live statistics.
- Transform tools (select, translate, rotate, scale) and three camera modes (walk, surveyor orbit, free-fly drone) with a perspective/orthographic toggle.
- Six viewport view modes: lit, unlit, wireframe, lighting, reflection and collision.
- Procedural sky with an astronomical day cycle, fog, surface-cache global illumination, HDRI environments and screen-space reflections.
- Scenes can be saved to `content/userContent/` or downloaded as `.scene.json`.
- Every feature is a module or plugin found by folder scanning, and every default value lives in a settings file.

Technology: Three.js, `three-mesh-bvh` for collision queries, and Vite for the dev server and build-time scanning. The code is plain JavaScript modules with no framework.

## Requirements

- Node.js 22.12.0 or newer
- npm
- A browser with WebGL 2 support

## Getting Started

Clone the repository and install dependencies:

```bash
git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
cd LingPusSST-SceneViewer-ComputerGraphicsFP
npm install
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:12169`.

- The dev server is the only supported way to run the project. Saving settings and scenes goes through dev-server endpoints.
- The port is fixed. If it is busy, Vite stops instead of choosing another port.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server on port 12169. |
| `npm run check` | Validates import rules and plugin wiring. It must report `0 errors, 0 warnings`. |

## Controls

| Key | Action |
| :--- | :--- |
| `W` `A` `S` `D` | Move |
| `Shift` | Sprint |
| `Space` | Jump |
| `E` | Interact |
| `Esc` | Pause |

Editor shortcuts, camera switching and view modes are listed in [Engine Runtime](docs/engineRuntime.md#boot-flow).

## Project Layout

```text
.
├── content/    Scenes and assets, organised in content packs
├── docs/       Detailed documentation
├── saved/      Per-user settings and session data (git-ignored)
└── source/     All application code
```

The full folder reference is in [Project Structure](docs/projectStructure.md).

## Documentation

The documentation is a chain of pages. Each page links to the previous and next page and back to this index.

In-Site documentation:<br>
https://drive.google.com/drive/folders/1aqkRwnY5tV1hE_C9kcAyfSmDAKa4xt0I?usp=drive_link<br>
https://drive.google.com/drive/folders/1hhIlq8XrHQtNXeVLXXf_It6uczdgyB0R?usp=sharing

| Page | Contents |
| :--- | :--- |
| [Project Overview](docs/projectOverview.md) | What the project is and the design rules its code follows. |
| [Engine Runtime](docs/engineRuntime.md) | Boot flow, app modes, module wiring, saved data and console tools. |
| [Vite Tooling](docs/viteTooling.md) | Build-time plugins and their limits. |
| [Project Structure](docs/projectStructure.md) | Folder layout of the repository and naming rules. |
| [Extending the Engine](docs/extendingEngine.md) | What can be added, engine rules, and how to add a plugin or a feature. |
| [Plugin Reference](docs/pluginReference.md) | Plugin contracts, file formats, `ctx` API, communication and import rules. |
| [Content Guide](docs/contentGuide.md) | Adding scenes, models and other assets to a content pack. |

## Team 8 - LingPusSST

| NRP | Member Name |
| :--- | :--- |
| 5025241040 | Ja'far Balyan Al Karim |
| 5025241107 | Muhammad Zahran Rizki Primanda |
| 5025241111 | Hanif Aqil Janardana |
| 5025241223 | Muhammad Akhdan Alwaafy |

## License

Released under the MIT License. See [LICENSE](LICENSE).
