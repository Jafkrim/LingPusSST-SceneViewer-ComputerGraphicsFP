# Engine Runtime

[← Back to README](../README.md)

## Boot flow

### 1. `npm run dev`

Starts Vite with `vite.config.js`.

- Registers 7 plugins from `source/tool/vite/` (see [Vite Plugins](vitePlugins.md)).
- Scans `content/`, `source/config/module/` and `source/module/` at start.
- The console prints a table of every module and plugin with the app modes it runs in.
- Results reach the browser as virtual modules.

### 2. Page loads

`source/app/index.html` provides 5 empty layers, bottom to top:

| Layer | Holds |
| :--- | :--- |
| `#viewport` | 3D canvas |
| `#hud` | Always-on-screen info |
| `#editor` | Editor panels |
| `#screen` | Menu screens |
| `#popup` | On-demand popups |

`source/app/main.js` imports the virtual modules and calls `bootStart`.

### 3. `bootStart`

Lives in `source/core/` and is the only kernel entry.

1. Read `saved/config/core.json`.
2. Resolve settings of every kernel system.
3. Check the module manifest.
4. Order modules: phase, then `index`, then id.
5. Work out app modes.
6. Enter start mode `menu`.
7. Start the frame loop.

### 4. Frame loop

Four phases run in order every frame:

`input` → `simulate` → `render` → `ui`

### 5. Menu mode

Only modules that run in `menu` are active: `input`, `content`, `theme`, `popup`, `menu`.

- `main` screen: Open, Settings, Exit.
- Open → `scenes` screen: one card per scene from `contentScan`, grouped as Engine Content (read-only) and User Content (writable).
- Settings → generated from the `ui` of all settings files. A new setting appears with no screen edit.

### 6. Choose a scene

Requests mode `playing` with scene id `<pack id>:<scene name>` (example `lingPusITS:lingpus-2026`).

- v1 does this by a page reload carrying a launch request, so 3D modules start clean.

### 7. Playing

- `world` loads the scene:
  1. `sceneLoad` reads the file.
  2. One `entity` plugin per asset type builds objects.
  3. `spatial` makes a solid set (BVH), one `collider` plugin per object.
  4. `environment` plugins (sky, lighting, ground, landmarks) are added.
- `camera` runs `walk` mode (capsule, gravity, jump, step-up, slopes) from the `playerStart` entity.
- `rendering` draws with the `pr` style.
- `input` holds the pointer lock.
- "Loading" means the module chunks of the mode are fetched on demand.

### 8. Pause and back

- Losing pointer lock (Esc) requests `paused`. The `pause` screen offers: Resume, Open editor, Settings, Main menu.
- Resume → `playing`.
- Open editor → `editing` (`surveyor` camera, a stub with a fixed pose). The key bound to `app.play` (default `P`) → `playing`.

## Related

- [App Modes](appModes.md)
- [Modules](modules.md)
- [Saved Data](savedData.md)
