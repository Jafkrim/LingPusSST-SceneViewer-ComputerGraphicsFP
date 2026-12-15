# Getting Started

Install the project, start the dev server, and verify the setup.

## Requirements

| Requirement | Version | Source |
| :--- | :--- | :--- |
| Node.js | `>=22.12.0` | `engines` in `package.json` |
| npm | Bundled with Node.js | - |

## Install

1. Clone the repository:
   ```bash
   git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
   ```
2. Enter the project directory:
   ```bash
   cd LingPusSST-SceneViewer-ComputerGraphicsFP
   ```
3. Install dependencies:
   ```bash
   npm install
   ```

## Run

```bash
npm run dev
```

Open `http://localhost:12169`.

| Behavior | Detail |
| :--- | :--- |
| Supported run mode | Dev server only. Saving settings and scenes goes through dev-server endpoints. |
| Port | Fixed (`strictPort`). If the port is busy, Vite stops and does not pick another one. |
| Port and HTTPS defaults | Defined in `source/config/viteSettings.js`. See [Vite Tooling](viteTooling.md). |

## Scripts

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `dev` | `vite` | Start the dev server |
| `check` | `node source/tool/check/check.js` | Verify import rules and plugin wiring. Expected result: `0 errors, 0 warnings` |

## Verify

1. Run `npm run check`. It must report `0 errors, 0 warnings`.
2. Run `npm run dev`. The console prints a table of every module and plugin with the app modes it runs in.
3. Open the page, choose a scene from the menu, and confirm it loads.
4. Optionally inspect runtime state from the browser console. See [Runtime API](runtimeApi.md#browser-console-tools).

## Next Steps

| Goal | Document |
| :--- | :--- |
| Understand the design | [Overview](overview.md), [Architecture](architecture.md) |
| Find a file or folder | [Project Structure](projectStructure.md) |
| Change a default value | [Configuration](configuration.md) |
| Add a feature or plugin | [Extending the Engine](extendingEngine.md) |
| Add scenes or assets | [Content Packs](contentPacks.md) |
