# Getting Started

[← Back to README](../README.md)

## Requirements

- [Node.js](https://nodejs.org/) `>=22.12.0` (`engines` in `package.json`)
- npm

## Install

```bash
git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
cd LingPusSST-SceneViewer-ComputerGraphicsFP
npm install
```

## Run

```bash
npm run dev
```

Open `http://localhost:12169`.

- The dev server is the only supported way to run. Saving settings and scenes goes through dev-server endpoints.
- The port is fixed (`strictPort`). If it is busy, Vite stops and does not pick another port.

## Scripts

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Start the dev server. Scans `content/`, `source/config/module/` and `source/module/` at start. |
| `npm run check` | `node source/tool/check/check.js` | Import-rule and plugin-wiring checker. No dependencies. |

## Dependencies

| Package | Role |
| :--- | :--- |
| `three` | 3D rendering |
| `three-mesh-bvh` | Collision queries |
| `vite` (dev) | Dev server and build-time scanning |

## Next steps

- Understand what happens at start: [Engine Runtime](engineRuntime.md)
- Browse the code layout: [Project Structure](projectStructure.md)
- Add something: [Extending the Engine](extendingEngine.md)
