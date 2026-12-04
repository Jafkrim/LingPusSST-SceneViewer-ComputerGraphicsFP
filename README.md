# LingPusSST Scene Viewer

A Three.js scene player and editor for the Informatics Engineering 2026 Computer Graphics C final project.

## Current state

This repository is the **project scaffold, build tooling, the application kernel (`source/core`), a host for every feature, and one vertical slice**: Main menu → Play → Walk → Pause → Resume → Main menu, built from the hosts `input`, `camera`, `world`, `rendering`, `theme` and `menu`. The other hosts (`content`, `interaction`, `hud`, `popup`, `editor`) are small and ready for plugins: the contract of each is written and tested headless, but only `content` has plugins so far (`engine`, `user`). Start with [How to add things](#how-to-add-things-copy-paste-guides) (a camera mode, an interaction action, an inspector section, a post-process effect: copy-paste files). Contracts: [The vertical slice](#the-vertical-slice), status per host: [Host status](#host-status).

| Area | State |
| --- | --- |
| `source/app/index.html` | Five layers, bottom to top: `#viewport` (canvas), `#hud`, `#editor`, `#screen` (menu screens), `#popup`, and `./main.js`. Which module mounts where is a setting. |
| `source/app/main.js` | Hands the virtual modules to `bootStart` (the content manifest as the service `content-manifest`) and keeps the result on `globalThis.lingpus` for console checks. |
| `source/app/style.css` | Imports the ui-kit token defaults and positions the five layers (`#hud` never takes the mouse; `#editor` and `#popup` only where an element is). |
| `source/core/` | The kernel: lifecycles only (modes, modules, plugins, loop, bus, services, scopes, settings, session). See [Core](#core-sourcecore). Runs in the browser; also run headless with a stub browser env and the real manifests. |
| `source/config/` | The default settings: `projectSettings.js`, `viteSettings.js`, `coreSettings.js`, and `module/<host>/...` with one settings file per host and per plugin (same folders as `source/module/`). Plain data, see [Settings and local overrides](#settings-and-local-overrides). |
| `source/module/` | Layout `<feature>/<plugin kind>/<file>.js`. All 11 features are **hosts** with a `module.json` and a `module.js` (six are the slice, five are small hosts with their contract in [Host contract](#the-vertical-slice)). `sourceModuleScan` detects hosts and plugins, see [Module folder layout](#module-folder-layout-feature--plugin-kind). |
| `source/ui-kit/` | Token contract, token defaults, layout widgets (button, panel, section, item card, shelf) and field widgets (slider, number, checkbox, dropdown, readonly, color, keymap) with `widgetRender.js`, which maps a ui type to its widget. See [Settings screen](#settings-screen). |
| `source/tool/check/` | `npm run check`: the guard rails (import rules between layers, plugin wiring). See [Guard rails](#guard-rails-npm-run-check). |
| `source/shared/` | `math/numberClamp`, `math/angleWrap`, `disposal/objectDispose`, `naming/nameHumanize`, `naming/nameUnique`, `plugin/pluginTrack`, `plugin/callSafe`. See [Shared](#shared-sourceshared). |
| `source/tool/vite/` | Six Vite plugins, a settings resolver and 25 helpers. Build-time only. |
| `content/engineContent/lingPusITS/` | One pack with `pack.json`, a sample scene `scenes/sandbox.scene.json` (a PlayerStart and three boxes) and empty asset folders. |

Because the pack's scene and thumbnail files do not exist yet, the dev server prints two warnings (see [Warnings](#warnings)).

---

## Table of contents

1. [Requirements and commands](#requirements-and-commands)
2. [Project layout](#project-layout)
3. [How the tooling fits together](#how-the-tooling-fits-together)
4. [`contentScan`: content packs](#contentscan-content-packs)
5. [`sourceModuleScan`: application modules](#sourcemodulescan-application-modules) (its folder layout, and `sourceConfigScan`, its default settings)
6. [`savedSync`: saved settings in dev](#savedsync-saved-settings-in-dev)
7. [`contentWrite`: scene writes in dev](#contentwrite-scene-writes-in-dev)
8. [`sourceAppRoot`: project layout for Vite](#sourceapproot-project-layout-for-vite)
9. [Core (`source/core`)](#core-sourcecore) (including [Plugin files](#plugin-files), the plugin contract and one example per kind, [Host status](#host-status) and the host contracts)
10. [How to add things](#how-to-add-things-copy-paste-guides): a camera mode, an interaction action, an inspector section, a post-process effect
11. [Shared](#shared-sourceshared) and [Settings and local overrides](#settings-and-local-overrides)
12. [Helper library `source/tool/vite/lib`](#helper-library-sourcetoolvitelib)
13. [Naming convention](#naming-convention)
14. [Code style used in this repo](#code-style-used-in-this-repo)
15. [Git rules](#git-rules)
16. [Guard rails: `npm run check`](#guard-rails-npm-run-check)
17. [Known limits](#known-limits)
18. [Planned plugins](#planned-plugins)

---

## Requirements and commands

- Node.js `>=22.12.0` (from `package.json` `engines`)
- npm

```bash
npm install
npm run dev        # Vite dev server on port 12169 (the only supported way to run the project)
npm run check      # guard rails: import rules and plugin wiring, see Guard rails (run it before every commit)
```

Dependencies: `three ^0.187.0`, `three-mesh-bvh ^0.10.0`. Dev dependency: `vite ^8.3.8`. The package is `"type": "module"`, `private`, MIT licensed.

`dev` runs on port **12169** with `strictPort: true`: if the port is busy, Vite stops instead of choosing another. Change it in [Settings and local overrides](#settings-and-local-overrides).

---

## Project layout

```text
.
├── vite.config.js              Registers the six plugins. No logic.
├── package.json
├── .editorconfig               UTF-8, LF, 2 spaces, final newline
├── .gitattributes              LF endings + the list of allowed asset extensions
├── .gitignore
├── LICENSE                     MIT, (c) 2026 LingPusSST
│
├── source/                     All project code
│   ├── app/                        index.html, main.js, style.css  (Vite root, browser)
│   ├── config/                     Default settings, plain data read by tool and core
│   │   ├── projectSettings.js          Values shared by all settings files (scope)
│   │   ├── viteSettings.js             Default settings of every Vite plugin
│   │   ├── coreSettings.js             Default settings of every core system
│   │   ├── checkSettings.js            Default settings of npm run check (layers and their import rules)
│   │   └── module/                     Mirrors source/module: <host>/<host>Settings.js, <host>/<kind>/<file>Settings.js (autodetected)
│   ├── core/                       The kernel (browser), see Core
│   ├── module/                     Features: <feature>/module.json + module.js (host) and <feature>/<plugin kind>/<file>.js (plugins), see Module folder layout
│   ├── tool/check/                 npm run check (Node, no dependencies): check.js + lib/
│   ├── tool/vite/                  Build-time code (Node). Never part of the browser app.
│   │   ├── settingsResolve.js          defaults + saved/config/vite.json + options
│   │   ├── sourceAppRoot.js            Plugin
│   │   ├── contentScan.js              Plugin
│   │   ├── contentWrite.js             Plugin
│   │   ├── sourceConfigScan.js         Plugin
│   │   ├── sourceModuleScan.js         Plugin
│   │   ├── savedSync.js                Plugin
│   │   └── lib/                        25 single-purpose helpers
│   └── ui-kit/                     Tokens, widgets (button, panel, section, item, shelf, fields), widgetRender
│
├── content/                    Scanned by contentScan
│   ├── engineContent/              tracked in git
│   │   └── lingPusITS/                 pack.json + audio, environments, models,
│   │                                   prefabs, scenes, thumbnails (all empty)
│   └── userContent/                ignored by git (only .gitkeep tracked)
│
└── saved/                      Per-user data, ignored by git (only .gitkeep tracked)
    ├── autosaves/
    ├── config/                     optional vite.json and core.json, plus <host>.json per host and <host>/<file>.json per plugin (world/ground.json, camera/walk.json), only for settings that differ from the defaults
    ├── logs/
    └── screenshots/
```

---

## How the tooling fits together

`vite.config.js` registers, in this order:

```js
plugins: [contentScan(), contentWrite(), sourceConfigScan(), sourceModuleScan(), savedSync(), sourceAppRoot()]
```

| Plugin | Job |
| --- | --- |
| `contentScan` | Scans `content/`, serves it in dev, copies it into the build, exposes `virtual:content-manifest`. |
| `contentWrite` | Dev only: the write guard of `content/`. `PUT` one `.scene.json` into a writable content source, refuse everything else. Exposes `virtual:content-write` with the endpoint. |
| `sourceConfigScan` | Scans `source/config/module/<host>/<host>Settings.js` (`<host>/<kind>/<file>Settings.js` for a plugin), exposes `virtual:config-manifest` with the default settings of each module. |
| `sourceModuleScan` | Scans `source/module/`, exposes `virtual:module-manifest` with the hosts (`modules`) and their plugin files (`plugins`), one lazy `load()` each. Prints an `id | host | appModes` table when the dev server starts. See [Module folder layout](#module-folder-layout-feature--plugin-kind). |
| `savedSync` | Dev only: lets the browser read and write `saved/config/*.json`, exposes `virtual:saved-sync` with the endpoint. |
| `sourceAppRoot` | Makes `source/app/` the Vite root and sets build output, env folder and dev server port. |

Every plugin calls `settingsResolve(name, options)` to get its settings, and every plugin is a thin wiring layer over helpers in `source/tool/vite/lib`.

`contentScan` follows this flow:

```text
files on disk ──► scan ──► virtual module (manifest) ──► app: import ... from 'virtual:content-manifest'
       ▲
       └── dev server watcher: file added/removed ──► invalidate cache ──► full reload
```

The scan cache is also reset at `buildStart`, so each build scans fresh.

---

## `contentScan`: content packs

### Folder structure

Content is organised as `content/<source>/<pack>/<folder>/...`. These three levels are fixed in `source/tool/vite/contentScan.js` (`source`, `pack`, `folder`).

```text
content/
└── engineContent/                 <source>
    └── lingPusITS/                <pack>
        ├── pack.json                  pack metadata
        ├── audio/                 <folder>   .m4a .mp3 .ogg .wav
        ├── environments/                     .exr .hdr .ktx2
        ├── models/                           any extension listed in .gitattributes
        ├── prefabs/                          *.prefab.json
        ├── scenes/                           *.scene.json
        └── thumbnails/                       .jpg .jpeg .ktx2 .png .webp .tga
```

- `<source>` and `<pack>` can be any folder name. `engineContent` and `userContent` are the two used today.
- `pack.json` must sit directly in the pack folder.
- Folders may contain subfolders (for example `models/props/chair.glb`). The asset path keeps the subfolder.
- The allowed folders and extensions come from `contentScan.folders` in `source/config/viteSettings.js`.

### Which files are accepted

A file in a known folder is accepted when either rule of that folder matches:

- **`suffix`**: the file name ends with one of the suffixes, case-insensitive (`scenes` → `.scene.json`, `prefabs` → `.prefab.json`).
- **`ext`**: the extension is in the folder's list **and** is listed in `.gitattributes`. `ext: '*'` (used by `models`) accepts any extension listed in `.gitattributes`.

An extension counts as "listed in `.gitattributes`" when a line has the form `*.<ext> <attribute>`. Today that is: `m4a mp3 ogg wav exr hdr jpg jpeg ktx2 png tga webp bin glb gltf`. So `models/` accepts `.glb`, `.gltf` and `.bin`, and also every other extension in that list, because `*` means "any listed".

If `.gitattributes` is missing, nothing listed under `ext` rules is accepted.

To support a new asset type:

1. Add a line such as `*.<ext> binary` to `.gitattributes`.
2. Add the extension to the right folder rule in `source/config/viteSettings.js`.
3. Add its MIME type to `mime` in `source/config/viteSettings.js`. Unknown extensions are served as `application/octet-stream`.

### What the plugin does

**Manifest.** Exposes `virtual:content-manifest`:

```js
import manifest from 'virtual:content-manifest';

const pack = manifest.packs.find((p) => p.id === 'lingPusITS');
const sceneUrl = pack.url + pack.meta.defaultScene;
```

Shape of each entry in `packs` (sorted by path):

```json
{
  "id": "lingPusITS",
  "source": "engineContent",
  "url": "/content/engineContent/lingPusITS/",
  "meta": { "id": "lingPusITS", "name": "Lingkar Perpustakaan ITS Surabaya", "...": "..." },
  "assets": {
    "audio": [],
    "environments": [],
    "models": [],
    "prefabs": [],
    "scenes": [],
    "thumbnails": []
  }
}
```

- `url` is `<vite base>` + `content/` + `<source>/<pack>/`.
- `assets` has one key per folder in `folders` (even when empty). Paths are relative to `url`.
- `meta` is the parsed `pack.json`, or `null` if it is missing or invalid.
- A pack folder is listed as soon as it contains any accepted file, even without `pack.json`.

**Dev server.** Serves scanned files under `/content/...`. Only files found by the scan can be requested (anything else falls through to Vite). Supports `GET` and `HEAD`, `Range` requests (`206`, and `416` for a bad range), `ETag` with `304`, and `Cache-Control: no-cache`.

**Build.** Copies every scanned file to `dist/content/<source>/<pack>/...`. This includes `userContent`.

**Reload.** In dev, a full page reload (after a 50 ms debounce) happens when:

- a file is added or removed anywhere under `content/`,
- `pack.json` changes,
- `.gitattributes` is added, removed or changed.

Editing any other content file does not reload.

### `pack.json`

```json
{
  "id": "lingPusITS",
  "name": "Lingkar Perpustakaan ITS Surabaya",
  "version": "0.1.0",
  "defaultScene": "scenes/lingpus-2026.scene.json",
  "thumbnail": "thumbnails/lingpus-2026.webp"
}
```

The plugin only checks `id` and the keys listed in `packRefs` (`defaultScene`, `thumbnail`). Other keys are passed through to `meta` untouched.

### Warnings

| Message | Cause |
| --- | --- |
| `ignored <path>: not an allowed file for "<folder>"` | A file in a **known** folder failed that folder's rule. Dotfiles such as `.gitkeep` are skipped without a warning. |
| `<source>/<pack> has no pack.json` | The pack folder has accepted files but no `pack.json`. |
| `<source>/<pack>/pack.json is not valid JSON: ...` | `pack.json` cannot be parsed. |
| `... pack.json: id "<x>" does not match folder name` | `meta.id` differs from the pack folder name. |
| `... pack.json: "<key>" points to missing file <path>` | A key in `packRefs` points to a file that is not in the scan. |
| error `pack id "<x>" exists in <source>/ and in <source>/` | Two packs in different sources have the same id. A scene id is `<pack id>:<scene name>`, so pack ids must be unique across sources. The scan stops with this error. |

The manifest is `{ packs, folders }`: `folders` is the setting of the same name, so the browser knows the file ending of a scene without repeating it.
Not warned (silently ignored): files in folders that are not in `folders`, and files placed directly in a pack folder other than `pack.json`.

The repository as it is now produces two warnings: `scenes/lingpus-2026.scene.json` and `thumbnails/lingpus-2026.webp` are referenced by `pack.json` but do not exist yet.

---

## `sourceModuleScan`: application modules

A **host** is a feature folder that holds a `module.json` (and optionally a `module.js`). A **plugin** is a file in one of its plugin folders. The scanner finds both; nothing is listed by hand.

```text
source/module/<feature>/
├── module.json              required for a host. Read before any code runs.
├── module.js                optional. default export = the host object (see Core). No file = data-only host.
├── lib/                     private helpers of the feature, never scanned
└── <kind>/<file>.js         one plugin per file; <kind> is any other folder (mode, action, pass, ...)
```

The plugin exposes `virtual:module-manifest`:

```js
import manifest from 'virtual:module-manifest';
// {
//   modules: [ { ...module.json, id: '<feature>', load: () => import('/abs/<feature>/module.js') | null }, ... ],
//   plugins: [ { id: 'camera.walk', host: 'camera', kind: 'mode', file: 'walk',
//                appModes: ['playing'], index: 0, load: () => import('/abs/camera/mode/walk.js') }, ... ],
// }
```

- The host id is the folder name, the plugin id is `<host>.<file>`. Both are unique across the tree. A folder or file name that contains `.` is refused (the dot separates host and file; it is `idSeparator`).
- `load` is `null` for a data-only host. Every `module.js` and every plugin file becomes its own chunk, loaded only when a mode needs it.
- A plugin has **no** `module.json`. The scanner reads its `appModes` and `index` from the file text, which is why they must be written as literals, see [Plugin files](#plugin-files). A plugin without `appModes` follows its host; the kernel resolves that.
- Contents of `module.json` pass through untouched; `source/core` validates them (see [module.json](#modulejson)).
- Folders and files starting with `.` are skipped, which is how a host or plugin is disabled. `lib/` (see `libFolders`) is never a plugin folder. Files in a host root other than `module.json` and `module.js` are ignored.
- On start the dev server prints a table, one row per host and plugin (hosts show `-` as host; `*` means every mode):

```text
id              | host   | appModes
----------------|--------|-----------------------
camera          | -      | playing,paused,editing
camera.walk     | camera | playing,editing
```

| Message | Cause |
| --- | --- |
| `<path>/module.json is at the wrong depth, ...` | A `module.json` that is not directly in a feature folder. |
| `module id "<id>" is in both <a> and <b>, ...` | Two folders hold a host with the same name (only possible with a custom `levels`). |
| `<feature> has module.js but no module.json, ignored` | A code file without its data file. |
| `<feature>/module.json is not valid JSON: ...` / `must be a JSON object, ignored` | Parse error, or the file holds an array or a value. The host and its plugins are left out. |
| `<feature>/module.json: id "<x>" does not match folder name, ...` | `id` differs from the folder name. |
| `<feature>: a host folder name cannot contain "."` | The host name would break `<host>.<file>`. |
| `<feature> has plugin files but no usable module.json, its plugins are ignored` | A plugin folder without a valid host. Warned once per feature. |
| `plugin id "<id>" is in both <a> and <b>, ...` | Two files give the same id, for example `camera/mode/walk.js` and `camera/state/walk.js`. The second is ignored. |
| `<path> is nested too deep, ...` | A file below `<feature>/<kind>/<file>`. Plugins are single files; put helpers in `lib/`. |
| `<path> is not a plugin file (.js), ignored` | A non-code file in a plugin folder. |
| `<path>: a plugin file name cannot contain "."` | For example `walk.test.js`. |
| `<path>: appModes is empty, the plugin never runs` | `export const appModes = [];` |
| `<path>: appModes cannot be read (...)` / `must be a list of mode names` | `appModes` is not a literal list of strings; the host's `appModes` are used. |
| `<path>: index cannot be read (...)` / `must be a number` | The same for `index`; `0` is used. |

Dev reload (full page, after a debounce): `module.json` added, removed or changed, and `module.js` or a plugin file added or removed. Editing the code of a plugin does not trigger a reload by this plugin (Vite reloads the page itself), but it does make the scan stale, so a changed `appModes` is picked up.

---

### Module folder layout (feature / plugin kind)

`source/module/` is organised by **feature**. There is no `player/` or `editor/` side: which app modes a module runs in is declared by `appModes`, not by its folder. This avoids duplicate folders such as `player/camera` and `editor/camera`.

Status: every feature below is a **host** with a `module.json` (its `appModes`, `phase`, `index`, `requires`) and a `module.js`. Plugin folders with files today: `input/device`, `camera/mode`, `world/entity, collider, system, environment`, `rendering/style`, `theme/preset`, `menu/screen`, `content/source`. The rest (`interaction/action`, `hud/element`, `popup/item`, `editor/*`, `rendering/postProcess`) are empty and ready: [How to add things](#how-to-add-things-copy-paste-guides). The scanner reads this layout.

```text
source/module/
├── input/                  Keyboard, mouse, gamepad, keybinds
│   ├── device/                 One file per input device
│   └── lib/                    Helpers used only inside this feature
│
├── camera/                 How the viewer moves and looks (registry, switching, save and restore of position)
│   ├── mode/                   One file per camera mode (walk, drone, surveyor, ...)
│   └── lib/                    Shared camera helpers (look rotation, smoothing)
│
├── world/                  The loaded scene and what can be asked of it
│   ├── entity/                 One builder per asset type (box now; glb, sphere, ... later)
│   ├── collider/               One file per way to turn an object into collision shapes (mesh, bounds, none)
│   ├── system/                 Required parts, started in order (sceneLoad, sceneSerialize, spatial)
│   ├── environment/            Optional drop-ins (lighting, timeOfDay, sky, fog)
│   └── lib/
│
├── content/                Where scenes and assets come from
│   └── source/                 One file per content source (engine = read-only, user = writable)
│
├── rendering/              How the scene is drawn
│   ├── style/                  One file per look (pr now, npr later)
│   ├── pass/                   Render passes (shadow, geometry, lighting). Not read by the host yet
│   ├── postProcess/            Screen effects drawn over the finished frame (tint, vignette)
│   ├── viewMode/               Debug views, independent of style (lit, unlit, wireframe, collision). Not read by the host yet
│   └── lib/
│
├── interaction/            Look at an object, press a key, something happens
│   └── action/                 One file per action (info, toggle, teleport, sound)
│
├── menu/                   Full-screen screens that replace the 3D view
│   └── screen/                 main, pause, settings
│
├── hud/                    Info always on screen while playing (not clickable)
│   └── element/                crosshair, interact prompt
│
├── popup/                  Things that appear on demand and go away
│   └── item/                   pie menu, confirm dialog, notice, "open scenes from main menu"
│
├── editor/                 Everything for editing a scene
│   ├── tool/                   What the mouse does (select, place, transform)
│   ├── panel/                  Dockable windows (hierarchy, content browser, inspector)
│   ├── inspectorSection/       Sections shown inside the inspector panel (transform, light, interaction)
│   ├── command/                Editor commands (save, saveAs)
│   └── lib/                    One registry helper per plugin folder, so module.js only wires them
│
└── theme/                  Colors, fonts, spacing
    └── preset/                 One file per theme (dark, light)
```

#### Rules

- A **feature folder** is a host. It holds `module.json` (read at boot: `appModes`, `phase`, `index`, `requires`, ...) and `module.js` (code, loaded lazily).
- A **plugin folder** is every subfolder of a host except `lib/` and folders starting with `.`. Its name is the plugin kind (`mode`, `action`, `pass`, ...).
- A **plugin** is one file in a plugin folder. Its id is `<host>.<file>` (for example `camera.walk`), so ids are unique by construction. It declares its own `appModes` (default: the host's). The file format is under [Plugin files](#plugin-files).
- Adding something to an existing host means adding one file in its plugin folder and one settings file `source/config/module/<host>/<kind>/<file>Settings.js`. The host is not edited.
- A host never lists its plugins.
- `lib/` is private to its feature. A module imports only its own `lib/`, `source/shared/` and `source/ui-kit/`, never another module's files. Modules talk to each other through services, the bus and `parts`.
- Any UI a module needs uses `source/ui-kit/` presets, not its own markup.
- Data-only items (a preset, a list entry) go in an existing module's `contributes`, not in a new folder.
- Disable a module or plugin by renaming it to start with `.`.
- Module and plugin ids must be unique across the whole tree, descriptive, and never `core` or `vite` (those names are taken by `saved/config/core.json` and `vite.json`).
- Folder names say what a teammate sees or adds. Quick test: always on screen is `hud`, appears and goes away is `popup`, takes the whole screen is `menu`.
- `source/config/module/` holds default values, in the same folders as `source/module/` (a plugin `camera/mode/walk.js` has its settings in `config/module/camera/mode/walkSettings.js`). The settings screen (`menu/screen/settings`) is where users change them.
- `appModes` decides when a module or plugin runs. The folder never does.

#### The hosts as created

| Host | `appModes` | `phase` | `index` | `requires` |
| --- | --- | --- | :-: | --- |
| `input` | every mode | `input` | 0 | |
| `content` | every mode | `simulate` | -100 | |
| `theme` | every mode | `ui` | -100 | |
| `world` | playing, paused, editing | `simulate` | 0 | content |
| `camera` | playing, paused, editing | `simulate` | 10 | input, world |
| `rendering` | playing, paused, editing | `render` | 0 | world, camera |
| `interaction` | playing | `simulate` | 20 | input, world, camera |
| `menu` | menu, paused | `ui` | 0 | theme |
| `hud` | playing | `ui` | 0 | theme |
| `popup` | every mode | `ui` | 100 | theme |
| `editor` | editing | `ui` | 0 | input, content, theme, world, camera, rendering |

These values are a first choice, kept as data in each `module.json`: change them there, nothing else reads them. `world` and `rendering` are not active in `menu` (the menu replaces the 3D view); `content` is, because the menu lists scenes. The kernel checks every `requires` against the mode, so a wrong value shows as a "requires ... not active in this mode" warning at boot.

#### Notes on specific features

- **`world/`**: `system/` holds what the world cannot work without (use `requires` and `index` for order); `environment/` holds things that can be added or removed freely. The scene serializer (scene to `.scene.json` and back) belongs in `world/system/`, because loading uses it too; `editor/command/save` only calls it.
- **`rendering/`**: a `style` is a look; the chosen style is a setting and one runs at a time. A `postProcess` effect is separate: every effect that runs in the current app mode is drawn over the finished frame, whichever style drew it, in `index` order (it draws over the frame; it does not read it back, see [How to add things](#how-to-add-things-copy-paste-guides)). `pass` and `viewMode` are reserved names the host does not read yet, because wireframe and collision work with any style.
- **`editor/`**: it has four plugin folders, so keep one registry per plugin folder in `editor/lib/` and let `module.js` only wire them. Split a plugin folder into its own host only when it needs its own settings, service or lifecycle.
- **`popup/` vs `hud/` vs `menu/`**: see the quick test above.
- **Not yet in the tree**: an `audio/` host (needed for `interaction/action/sound`, content packs already have an `audio/` folder).

---

### `sourceConfigScan`: default settings of a module

Module code lives in `source/module/`; its default settings live in `source/config/module/`, in the same folders as the code (plain data, `export default { size: 3, ... }`). A host has `<host>/<host>Settings.js` (`camera/cameraSettings.js`, id `camera`). A plugin has `<host>/<kind>/<file>Settings.js` (`camera/mode/walkSettings.js`, id `camera.walk`); its saved overrides go to `saved/config/camera/walk.json` (the host's own go to `saved/config/camera.json`). The plugin scans that folder and exposes `virtual:config-manifest`:

```js
import config from 'virtual:config-manifest';
// { settings: { camera: { fov: 60 }, bloom: { strength: 0.4 } }, ui: { camera: { fov: { type: 'slider', min: 30, max: 120 } } } }
```

- The file name is `<name><suffix>`; the suffix (`Settings.js`) is `sourceConfigScan.suffix`. The id comes from the folders: `<host>` for the host file, `<host><idSeparator><file>` for a plugin.
- Warned and ignored: a file directly in `config/module/`, a host file not named `<host>Settings.js`, a file nested deeper than `<host>/<kind>/`, a plugin file name that contains the separator, and a second file giving an id already taken. Files and folders starting with `.` are skipped.
- The keys of the object are the valid setting names of that module (`ctx.settings.get('x')` of an unknown name throws).
- A module or plugin without a settings file has no settings. A settings file without a module or plugin is warned about at boot.
- An optional `export const ui = { <setting>: { type, ... } }` in the same file says how the settings screen shows a setting (see [Settings screen](#settings-screen)). The scanner reads it from the text without running the file, so it must be a plain literal (strings, numbers, booleans, arrays, objects, no variables). The name `ui` is `sourceConfigScan.uiExport`. Not a literal or not an object: warned and ignored.
- Dev reload (full page): a settings file added or removed.

## `savedSync`: saved settings in dev

The browser cannot write files, so in `npm run dev` this plugin serves a small endpoint (`/saved-sync/<folder>/<segment>[/<segment>...].json`) over `saved/`:

- `GET`/`HEAD` read a file, `PUT` writes it (body must be JSON, `Content-Type: application/json`, written through a temp file).
- Only the folders in `folders` (`config`) are reachable. Every following segment must match `segmentPattern`, the last one must end with `extension`, there are at most `maxDepth` segments after the folder, and the path must stay inside `saved/`. Anything else is `404`. A valid file that was never written (for example `core.json` on a first run) answers `204 No Content`, not `404`, so the browser console stays clean; `savedFetch.read` treats `204` as "no file".
- A `PUT` of `{}` (a setting section reset to its defaults) deletes the file and any folder left empty (`emptyDelete`), so `saved/config/` only holds real overrides.
- Files in `protect` (`vite.json`, the file `settingsResolve` reads) are refused (`403`).
- Bodies over `maxBytes` are refused (`413`). A request whose `Origin` differs from `Host` is refused (`403`).
- `virtual:saved-sync` exports `{ endpoint }`. The endpoint is `null` in `build` and `preview`, so settings are then kept in memory only.

---

## `contentWrite`: scene writes in dev

The only way the browser writes into `content/`. Separate from `savedSync`, which reaches `saved/` and never `content/`. One request exists:

```text
PUT /content-write/<source>/<pack>/<scene name>[/<scene name>...].scene.json     Content-Type: application/json, body = the scene (a JSON object)
```

`<source>` is the id of a content source (the file name of `content/source/<id>.js`: `engine`, `user`), not a folder name. The scene id (`<pack>:<name>`) is not used here: the server never turns an id into a path, the caller sends source, pack and name.

**Who decides what is writable.** The server, from the default settings of the content sources (`source/config/module/content/source/<id>Settings.js`, `{ root, writable }`, the same files the `content/source` plugins read). It does **not** read `saved/config`: `savedSync` lets the page write there, so honouring it would let the page make `engine` writable. Two sources on one folder are both read-only. The files are read again on every request.

**The guard**, in the order it answers (each refusal is also printed as a warning in the dev server log):

| Status | When |
| --- | --- |
| `405` | not a `PUT` |
| `403` | the `Origin` differs from the `Host` |
| `404` | fewer than three parts, or an unknown source |
| `403` | the source is read-only (`engine`) |
| `400` | more than `maxDepth` scene name parts, no `.scene.json` ending, or a name that fails `segmentPattern`, is a Windows reserved name (`reserved`) or starts with the hidden prefix. No part can hold `/`, `\`, `..` or a drive |
| `409` | the pack id already exists in another source (compared without case): the content scan refuses a pack id two sources share, and the whole app would not start |
| `404` | the pack does not exist and `createPack` is `false` |
| `415` / `413` / `400` | the body is not JSON / is over `maxBytes` / is not a JSON object |
| `403` | a symbolic link inside the source leads outside it (checked on the real disk) |
| `412` | the scene exists and the request has `If-None-Match: *` (create only, for Save As without overwriting) |

Answers `201` (created) or `200` (overwritten) with `{ source, pack, name, created }`. A new pack gets a `pack.json` (`{ id, name, ...packMeta }`) first, then the scene. The body is checked to be a JSON object only: what a scene must contain is the world module's business (World host contract), not the server's. Files are written through a temp file.

`virtual:content-write` exports `{ endpoint }` (`null` in `build` and `preview`, where nothing can be written). The app layer hands it to the kernel as the service `content-write`; a Save command (editor) reads it from there.

---

## `sourceAppRoot`: project layout for Vite

Sets these Vite options in the `config()` hook:

| Setting | Default | Vite option |
| --- | --- | --- |
| `appDir` | `source/app` | `root` (where `index.html` lives) |
| `envDir` | `.` | `envDir` |
| `publicDir` | `false` | `publicDir` (disabled; content goes through `contentScan`) |
| `outDir` | `dist` | `build.outDir` |
| `emptyOutDir` | `true` | `build.emptyOutDir` |
| `port` | `12169` | `server.port` and `preview.port` |
| `strictPort` | `true` | `server.strictPort` and `preview.strictPort` |

It also sets `server.fs.allow` to the project root, so files outside `source/app` (for example `content`) can be served by the dev server. Paths are resolved against `root`, which is detected (see [Settings and local overrides](#settings-and-local-overrides)).

---

## Core (`source/core`)

The kernel only knows lifecycles. It has no THREE, canvas, scene, input, UI or calendar. It has the same shape as `source/tool/vite`: systems in the folder, single-purpose helpers in a flat `lib/`, all values in `source/config/coreSettings.js`.

```text
source/core/
├── settingsResolve.js   source/config/coreSettings.js < saved/config/core.json < options in code; unknown option throws
├── settingsBind.js      per-module settings: source/config/module/<host>[/<kind>/<file>]Settings.js < saved/config/<host>[/<file>].json < runtime
├── lib/savedFetch.js    client of the saved-sync endpoint; splits an id at userSettings.idSeparator (world.ground -> world/ground.json)
├── settingsSave.js      writes only the diff from the defaults to saved/config/, debounced; an empty diff removes the file
├── bootStart.js         the only entry: wires everything, reads a launch request, enters the first mode, starts the loop
├── moduleRun.js         lifecycle: load, init once, activate / deactivate per mode, update, dispose; isolates failures
├── pluginRun.js         plugins: loaded with their host, one ctx each, handles through ctx.plugins(kind), mode filter, isolated failures
├── modeSwitch.js        mode state machine: request(next, params, { reload }), guards, phases per mode, prefetch
├── loopRun.js           the frame ("game tick"): frame object, phases in order, fixed steps, error isolation
├── busCreate.js         events: on / once / off / emit, every handler isolated
├── serviceRegister.js   provide / get / require between modules
├── scopeOpen.js         named lifetimes with disposers (activation, scene, ...)
├── sessionKeep.js       crash-safe localStorage (throttled, flushed on page hide)
├── logWrite.js          tagged log levels
└── lib/                 26 helpers, see the file headers
```

### Boot

`source/app/main.js`:

```js
bootStart({ manifest, config, saved, provide: { 'content-manifest': content } });   // virtual:module-manifest, virtual:config-manifest, virtual:saved-sync; provide = services the app layer adds (the scanned content)
```

`bootStart` loads `saved/config/core.json`, resolves every system's settings, validates the manifest (`modules` and `plugins`), detects the modes (from transitions and every `appModes` of modules and plugins), enters the start mode (or the mode in a launch request left by a reload) and starts the loop. Without `requestAnimationFrame` (tests) it does not start the loop; call `app.loop.tick(dt)`. On `pagehide` / `visibilitychange` it emits `app:flush` (setting `bootStart.flushEvent`) and then writes the session and the settings, so a module can hand over what it holds first. Settings that have a `ui` description are opened at boot and offered through the `settings` service (see [Settings screen](#settings-screen)); `settingsBind` keeps one handle per id, so a module and the settings screen change the same values.

### module.json

Read from the `module.json` of a host. Keys are checked against `manifestRead` in `source/config/coreSettings.js`; unknown keys and bad values warn and fall back.

| Key | Default | Meaning |
| --- | --- | --- |
| `appModes` | every mode | Modes in which the module is active. |
| `phase` | `simulate` | `input`, `simulate`, `render` or `ui` (from `loopRun.phases`). |
| `index` | `0` | Order inside a phase. Order is phase, then index, then id. No dependency graph. |
| `requires` | `[]` | Ids of modules that must be active in the same mode, or this module is skipped for that mode (with a warning naming them). |
| `parts` | `{}` | `{ <partName>: [items] }`: items this module offers under a name it declares. |
| `contributes` | `{}` | `{ <partName>: [items] }`: items added under another module's part name. |

`module.json` holds wiring only. Default settings are in `source/config/module/` (see `sourceConfigScan`); a `settings` key in `module.json` is warned about as unknown.

An item may carry its own `appModes`; otherwise it follows its module. Items of failed modules are not returned.

### module.js

```js
export default {
  init(ctx)       {},   // once, before the first activation
  activate(ctx)   {},   // every time a mode that includes the module is entered
  update(frame)   {},   // every frame, in the module's phase (only modules that export it run)
  deactivate(ctx) {},   // when a mode without the module is entered
  dispose()       {},   // at shutdown
};
```

Hook names come from `moduleRun.hooks` in `source/config/coreSettings.js`; an unknown key on the object (a typo such as `acivate`) is warned about. `init` of all new modules runs before any `activate`, so services provided in `init` are available in every `activate`.

| `ctx` | What it gives |
| --- | --- |
| `id`, `log`, `clock` | module id, tagged logger, game clock (`timeScale`, `paused`, `elapsed`) |
| `settings` | `get / set / reset / all / onChange` over the module's own settings |
| `session` | `get / set / remove / clear` in the module's own crash-safe namespace |
| `service` | `provide(name, api)` (removed at dispose), `get(name)` (null if missing), `require(name)` (throws) |
| `on`, `emit` | the bus; `on` ends with the activation |
| `scope` | `open(name)`, `get(name)`, `add(disposer)`; ends with the activation (`open` replaces a scope of the same name) |
| `mode` | `current`, `params`, `request(next, params, { reload })`, `guard(fn)` |
| `part(name)` | the items for that part name that are active in the current mode |
| `plugins(kind)` | **hosts only.** The handles of this host's plugins of that kind in the current mode, see [Plugin files](#plugin-files) |

A failing `load`, `init`, `activate` or repeated `update` marks that module as failed, names it in the log and emits `module:failed`; everything else keeps running.

### Plugin files

A plugin is one file in a host's plugin folder (`source/module/<host>/<kind>/<file>.js`). It is plain named exports; there is no `module.json`, no default export and no class to extend. The kernel loads it together with its host, gives it its own `ctx`, and hands it to the host.

```js
// source/module/camera/mode/walk.js   ->   plugin id "camera.walk"
export const appModes = ['playing', 'editing'];   // optional, a literal. Default: the host's appModes.
export const index    = 0;                        // optional, a literal. Order among the plugins of one host.

export function activate(ctx, api)    {}          // the host calls it; what it returns is the host's business
export function update(ctx, frame)    {}          // the host calls it once per frame for the plugins it runs
export function deactivate(ctx)       {}
export function serializeState(ctx)   {}          // returns JSON-able data
export function restoreState(ctx, s)  {}
```

**Exact exports.** These seven and nothing else: `appModes`, `index`, `activate`, `update`, `deactivate`, `serializeState`, `restoreState` (names come from `pluginRun` in `source/config/coreSettings.js`). Every one is optional. Another export, including `default`, is warned about by name at boot, which catches typos. A hook that is not a function makes the plugin fail to load.

**`appModes` and `index` are literals**, each on its own line starting with `export const`: a list of strings and a number, not a variable or a call. The scanner reads them from the file text without running it (so the manifest knows them before any code loads). An empty list means the plugin never runs and is warned about. The kernel compares the loaded value with the manifest and warns on a difference.

**Who calls what.** The kernel owns loading, the `ctx`, the mode filter and error isolation. The host owns *when* a hook runs, because only the host knows which plugin is in use (for example only one camera mode is active at a time). A host reads its plugins with `ctx.plugins(kind)` and gets **handles**:

| Handle member | Meaning |
| --- | --- |
| `id`, `host`, `kind`, `file`, `index`, `appModes` | Identity, from the manifest. |
| `ctx` | The plugin's own context, see below. |
| `has(role)` | Whether the file exports that hook (`'update'`, `'serializeState'`, ...). |
| `active` | `true` between `activate()` and `deactivate()`. |
| `activate(...args)` | Opens the plugin's activation scope, then runs `activate(ctx, ...args)`. Returns what the hook returns (a promise if the hook is async). |
| `update(frame)` | Runs `update(ctx, frame)`. Ignored unless the plugin is active. |
| `deactivate()` | Runs `deactivate(ctx)`, then ends everything the plugin registered during its activation. |
| `serializeState()` / `restoreState(state)` | Run the hook with the `ctx`, return its result. Work whether or not the plugin is active. |

`ctx.plugins(kind)` returns only plugins that are loaded, not failed, and whose `appModes` include the **current** mode, ordered by `index` then id. `ctx.plugins()` without a kind returns every kind. A host that stays active across a mode change should read the list again on `mode:changed`.

**What the kernel does for you.**

- Loads the plugin chunks of a mode together with their host (one `module:progress` count), and again only once per page.
- Stops a plugin (runs `deactivate`, ends its scopes) when its host stops, and when a mode change leaves it outside its `appModes`. Plugins stop before their host.
- A hook that throws is logged with the plugin id. `activate` failing once, or `update` failing 3 times in a row (`pluginRun.maxErrors`), marks the plugin as failed: it leaves `ctx.plugins`, `module:failed` is emitted with `{ id, host, stage, message }`, and the host and every other plugin keep running. Errors in `deactivate`, `serializeState` and `restoreState` are logged only.
- Creates its settings from `config/module/<host>/<kind>/<file>Settings.js` and its saved overrides from `saved/config/<host>/<file>.json`.

**The plugin's `ctx`** is the same object a module gets, with these differences: `ctx.id` is `<host>.<file>`, `settings` and `session` are the plugin's own, and there is no `ctx.plugins` (a plugin has no plugins). `ctx.on`, `ctx.scope`, `ctx.settings.onChange` and `ctx.mode.guard` end at `deactivate`, so register them in `activate` and write no cleanup. `ctx.service.provide` lasts until the plugin is disposed at shutdown.

| `ctx` | What it gives a plugin |
| --- | --- |
| `id`, `log`, `clock` | `<host>.<file>`, a logger tagged with it, the game clock |
| `settings` | `get / set / reset / all / onChange` over `config/module/<host>/<kind>/<file>Settings.js`. Reading a name that is not in that file throws. |
| `session` | `get / set / remove / clear`, crash-safe, in the namespace `<host>.<file>` (this is where `serializeState` data can be kept) |
| `service` | `provide(name, api)`, `get(name)` (null if missing), `require(name)` (throws) |
| `on`, `emit` | the bus |
| `scope` | `open(name)`, `get(name)`, `add(disposer)` |
| `mode` | `current`, `params`, `request(next, params, options)`, `guard(fn)` |
| `part(name)` | items offered by modules, see [module.json](#modulejson) |

**Imports.** A plugin imports its own host's `lib/`, `source/shared/` and `source/ui-kit/`. It never imports another feature's files (use services, the bus and `parts`) and never imports its host's `module.js`.

#### One example per plugin kind

> What a host passes to `activate` and what it expects back is part of that host's contract: the table under [The vertical slice](#the-vertical-slice) ("Host contract") and the three lines per host below it. In the examples `api` stands for that argument. Settings values come from the plugin's settings file, which is why the examples have no numbers or names written into code.

**`input/device`**: `input/device/keyboardMouse.js`

```js
export const appModes = ['playing', 'editing'];
export function activate(ctx, api) {
  const onKey = (e) => ctx.emit('input:key', { code: e.code });
  api.target.addEventListener('keydown', onKey);
  ctx.scope.add(() => api.target.removeEventListener('keydown', onKey));   // runs at deactivate
}
```

**`camera/mode`**: `camera/mode/walk.js` (settings in `config/module/camera/mode/walkSettings.js`, for example `{ eyeHeight: 1.7 }`)

```js
export const appModes = ['playing'];
let state = { crouch: false };
export const activate       = (ctx, api) => ({ eyeHeight: ctx.settings.get('eyeHeight') });
export const update         = (ctx, frame) => { /* move the camera by frame.dt */ };
export const serializeState = () => ({ ...state });
export const restoreState   = (ctx, saved) => { state = { ...state, ...saved }; };
```

**`world/system`**: `world/system/scene.js` (a required part: `index` orders the systems)

```js
export const index = -10;
export function activate(ctx, api) {
  ctx.service.provide('scene', { current: () => api.scene });
}
```

**`world/environment`**: `world/environment/fog.js` (settings in `config/module/world/environment/fogSettings.js`)

```js
export const appModes = ['playing', 'editing'];
export function activate(ctx, api) { api.scene.fog = { density: ctx.settings.get('density') }; }
export function deactivate(ctx)    { /* the host clears what this plugin set */ }
```

**`content/source`**: `content/source/engine.js` (settings in `config/module/content/source/engineSettings.js`: `{ root: 'engineContent', writable: false }`)

```js
export function activate(ctx) {
  return { root: ctx.settings.get('root'), writable: ctx.settings.get('writable') };   // the id of the source is its file name
}
```

**`rendering/style`**: `rendering/style/pr.js`

```js
export const appModes = ['playing', 'editing'];
export const activate = (ctx, api) => ({ id: 'pr', render: (frame) => { /* draw with api.renderer */ } });
```

**`rendering/pass`**: `rendering/pass/shadow.js` (reserved: the rendering host does not read `pass` yet)

```js
export const index = 10;                          // passes run in index order
export const activate = (ctx, api) => ({ render: (frame) => { /* shadow map */ } });
```

**`rendering/postProcess`**: `rendering/postProcess/vignette.js` (settings in `config/module/rendering/postProcess/vignetteSettings.js`: `{ strength: 0.4 }`). A complete one is in [How to add things](#add-a-post-process-effect).

```js
export const appModes = ['playing', 'editing'];
export function activate(ctx, { renderer }) {
  let strength = ctx.settings.get('strength');
  ctx.settings.onChange(() => { strength = ctx.settings.get('strength'); });
  return { render: (frame) => { /* draw over the finished frame with renderer; do not clear it */ } };
}
```

**`rendering/viewMode`**: `rendering/viewMode/wireframe.js` (reserved: the rendering host does not read `viewMode` yet)

```js
export const appModes = ['editing'];
export const activate = (ctx, api) => ({ id: 'wireframe', apply: (scene) => { /* override materials */ } });
```

**`interaction/action`**: `interaction/action/toggle.js`

```js
export const appModes = ['playing'];
export const activate = (ctx) => ({ run: (target, params) => ctx.emit('interaction:toggled', { target, ...params }) });   // the id of the action is its file name
```

**`menu/screen`**: `menu/screen/main.js`

```js
export const appModes = ['menu'];
export function activate(ctx, api) {
  return { build: () => { /* built from ui-kit widgets, no raw markup */ } };
}
export function deactivate(ctx) { /* the host removes the screen */ }
```

**`hud/element`**: `hud/element/crosshair.js`

```js
export const appModes = ['playing'];
export const activate = (ctx) => ({ build: () => { /* an element made with ui-kit, sized by ctx.settings.get('size') */ } });
export function update(ctx, frame) { /* optional: runs every frame while the element is shown */ }
```

**`popup/item`**: `popup/item/confirm.js`

```js
export const activate = (ctx) => ({ build: (params, api) => { /* an element with params.text; its button calls api.close(true) */ } });
```

**`editor/tool`**: `editor/tool/select.js`

```js
export const appModes = ['editing'];
export function activate(ctx, api) {
  ctx.on('input:click', () => api.selection.set(['picked-id']));   // runs only while this tool is the chosen one; unsubscribed at deactivate
}
```

**`editor/panel`**: `editor/panel/hierarchy.js`

```js
export const appModes = ['editing'];
export const index = 10;                          // panel order in the dock
export const activate = (ctx, api) => ({ title: 'Hierarchy', build: () => { /* the content, made with ui-kit */ } });
```

**`editor/inspectorSection`**: `editor/inspectorSection/transform.js`

```js
export const appModes = ['editing'];
export const index = 0;                           // section order in the inspector
export const activate = (ctx, api) => ({ title: 'Transform', supports: (selection) => selection.length > 0, build: (selection) => { /* the content */ } });
```

**`editor/command`**: `editor/command/save.js`

```js
export const appModes = ['editing'];
export function activate(ctx, api) {
  return { run: (params) => ctx.service.require('scene').save(params) };   // a throw becomes { ok: false, reason } for the caller
}
```

**`theme/preset`**: `theme/preset/dark.js` (the tokens are the settings, in `config/module/theme/preset/darkSettings.js`, so a user can override one in `saved/config/theme/dark.json`)

```js
export const activate = (ctx) => ({ id: 'dark', name: 'Dark', tokens: ctx.settings.all() });
```

### The vertical slice

The slice proves the structure end to end. Flow: `menu` mode shows `menu/screen/main` → Play requests `playing` → `camera/mode/walk` runs over the `world` rendered by `rendering/style/pr` → losing the pointer lock (Esc) requests `paused` → `menu/screen/pause` → Resume requests `playing` again. From the pause screen, Open editor requests `editing`: `camera/mode/surveyor` (a stub with a fixed pose) runs there, and the key bound to `app.play` (default `P`) requests `playing` again. There is no screen in `editing` yet.

| Host | Plugin kinds with files | What the host does |
| --- | --- | --- |
| `input` | `device/keyboardMouse` | Holds the pressed keys, provides the `input` service, turns `modeActions` and `lockLoss` (settings) into mode requests. |
| `camera` | `mode/walk, surveyor` | Owns the one `PerspectiveCamera`, runs the plugin named by the setting `modeFor` for the current app mode (`{ playing: 'walk', editing: 'surveyor' }`; an app mode not listed runs none), owns the one neutral pose and saves it per scene and mode (see [Camera host contract](#camera-host-contract)). `surveyor` is a stub with no controls. |
| `world` | `entity/box`, `collider/mesh, bounds, none`, `system/sceneLoad, sceneSerialize, spatial`, `environment/sky, lighting, ground, landmarks` | Owns the `Scene` and the solid set. Activates every plugin of the kinds in the setting `kinds`. Provides `world` and `spatial`. |
| `rendering` | `style/pr` | Owns the renderer and canvas, runs the style named by the setting `style`, then every `postProcess` effect, emits `rendering:resized`. |
| `theme` | `preset/dark, light` | Writes the tokens of the preset named by the setting `preset` as CSS variables. |
| `menu` | `screen/main, scenes, pause, closed, settings` | Shows the screen named in `entry` for the current mode. `scenes` shows one card per scene of the content (`content.scenes()`) in groups by source, as the setting `shelves` says: Built-in (read-only sources) on top, Yours (writable sources) below, with the text "This is empty" in a group with no scene. The cards of a group wrap onto more lines when the width is short, so nothing scrolls sideways; the panel body scrolls (its bar is drawn only when needed). The empty box is the size of a card, its text centred. The panel is a fixed title, a scrolling body and a fixed footer (Back never scrolls); its width is the setting `panelSize` (a width token), not the content. The settings screen starts with every section closed each time it is opened. The `theme` host also writes the token `uiScale` (settings `fitScale`, `referenceWidth`, `referenceHeight`, `minScale`): the interface layers of `index.html` are laid out for the reference window size and scaled down to fit, so a zoomed page or a small window keeps the normal layout; panels are sized in percent of their layer, never in `vw`/`vh`. The `input` host stops page zoom and pinch (setting `blockZoom` of `keyboardMouse`) and the ui-kit panel is not selectable text. A chosen card opens the scene in play by a page reload with its scene id; the Play item of `main` shows it. `main`, `pause` and `closed` are built from their settings (`title`, `items`; an item is `{ label, mode }`, `{ label, screen }`, `{ label, home: true }` or `{ label, close: true, screen }`); `settings` is built from the ui descriptions of all settings files, as nested sections: the id parts make the path (`camera.walk` is Walk inside Camera, split at the setting `idSeparator`), so the list stays short. **Exit** (`close: true`) calls `window.close()` and then shows the `closed` screen: a browser only closes a tab that a script opened, so for a normal tab the screen tells the user to close it. |

**Host contract.** What each host passes to `activate(ctx, api)` and what it expects back:

| Host / kind | `api` | `activate` returns | Services and events |
| --- | --- | --- | --- |
| `input` / `device` | `{ press(code), release(code), look(dx, dy), clear() }` | optional `{ lock: { request, release, active } }` | provides `input`: `down(action)`, `axis(negative, positive)`, `look()`, `lock`. A device emits `input:click`, `input:lockChanged { locked }`. |
| `camera` / `mode` | `{ pose }` | nothing | provides `camera`: `object`, `mode` (the camera mode chosen for the current app mode, or `null`), `pose.get()` / `pose.set(partial)`, `setMode(file)` (false when that mode does not run in the current app mode). Listens to `rendering:resized` and `input:action`. See [Camera host contract](#camera-host-contract). |
| `world` / `entity` | `{ scene, store }` | `{ build(entity) }`, returns an `Object3D` (or a promise of one). The asset type it builds is its file name (`box.js` builds `asset.type: "box"`) | |
| `world` / `collider` | `{ scene, store }` | `{ shapes(object) }`, returns `BufferGeometry[]` in **world space** that stand for the object when something bumps into it. The id of a collider is its file name | |
| `world` / `system`, `environment` | `{ scene, store }` | nothing (clean up with `ctx.scope.add`). `system/sceneSerialize` returns `{ serialize() }` | provides `world`: `scene`, `sceneId()`, `sceneName()`, `entities()`, `entity(id)`, `spawn()`, `serialize()`, and `spatial`: `raycast`, `groundAt`, `pushOut`, `empty`, `stats`. See [World host contract](#world-host-contract) and [Collision](#collision-worldspatial). |
| `rendering` / `style` | `{ renderer, scene, camera }` | `{ id, render(frame) }` | provides `rendering`: `renderer`, `stats()`. Emits `rendering:resized { width, height, aspect }`. |
| `rendering` / `postProcess` | `{ renderer, scene, camera }` | `{ render(frame) }`, runs after the style, every effect in plugin order, over the finished frame (must not clear it) | |
| `theme` / `preset` | `{}` | `{ id, name, tokens }` | provides `theme`: `preset`, `setPreset(file)`. |
| `menu` / `screen` | `{ show(id), home(), refresh() }` (`home` shows the entry screen of the current app mode, `refresh` builds the shown screen again) | `{ build() }`, `build()` returns an element. The id of a screen is its file name | |
| `content` / `source` | `{}` | `{ root, writable }`: `root` is a folder name under `content/`, `writable` a boolean. The id of a source is its file name | provides `content`: `sources()` (`[{ id, root, writable }]`), `source(id)` (or `null`). |
| `interaction` / `action` | `{}` | `{ run(target, params) }` (may be async). The id of an action is its file name | provides `interaction`: `actions()`, `has(id)`, `run(id, target, params)`. Emits `interaction:ran { action, target, params, ok }`. |
| `hud` / `element` | `{}` | `{ build() }`, `build()` returns an element. May export `update(ctx, frame)` | provides `hud`: `ids()`, `element(id)`. |
| `popup` / `item` | `{}` | `{ build(params, { close(value) }) }`, `build` returns an element | provides `popup`: `open(id, params)`, `close(id, value)`, `closeAll()`, `ids()`. |
| `editor` / `tool`, `panel`, `inspectorSection`, `command` | `{ selection }` (the `selection` object of the `editor` service) | tool: nothing. panel: `{ title, build() }`. inspectorSection: `{ title, supports(selection), build(selection) }`. command: `{ run(params) }` | provides `editor`: `selection`, `tool`, `sections(selection)`, `commands()`, `run(id, params)`. Emits `editor:selectionChanged { selection }`, `editor:toolChanged { tool }`. |

**Contracts of the five newer hosts** (receives, returns, provides; the same three lines for each). A throw inside a plugin is caught by the host: `run` and `open` answer `{ ok: false, reason }`, a `build` that throws is logged and that element, panel or section is left out. `run` and `open` answer `{ ok: true, result }` or `{ ok: true, value }`.

- **`content/source`** (every mode). Receives `{}`. Returns `{ root, writable }`, otherwise the source is warned about once and left out. Provides `content.sources()` and `content.source(id)`; the write guard that refuses a write into a read-only source is not here but on the server (see [`contentWrite`](#contentwrite-scene-writes-in-dev)); `writable` here only tells the editor whether to offer Save.
- **`interaction/action`** (playing). Receives `{}`. Returns `{ run(target, params) }`; `target` is whatever the caller passes (an entity id), `params` an object. Provides `interaction.run(id, target, params)`; it is refused (`ok: false`) in an app mode where the action does not run.
- **`hud/element`** (playing). Receives `{}`. Returns `{ build() }` and may export `update(ctx, frame)`; elements appear in plugin order in the layer of the setting `mount` (`#hud`, not clickable). Provides `hud.ids()` and `hud.element(id)`; talk to other modules with `ctx.on`, not by importing them.
- **`popup/item`** (every mode). Receives `{}`. Returns `{ build(params, api) }` and ends itself with `api.close(value)`. Provides `popup.open(id, params)`, which resolves when the item closes; with the setting `closeOnModeChange` (default `true`) every open item closes, resolving `{ ok: true, value: undefined }`, when the app mode changes.
- **`editor/*`** (editing). Receives `{ selection }` (`get()`, `set(list)`). Returns, per kind, what the table says; one `tool` runs at a time, the one named by the setting `tool` (change it with `editor.tool.set(file)` or the settings screen). Provides `editor.sections(selection)` for an inspector panel to show, `editor.run(id, params)` for commands, and emits `editor:selectionChanged`; panels are put in a ui-kit panel in the layer of the setting `mount` (`#editor`).

**Patterns the slice settled.**

- A host creates one `pluginTrack` in `activate` (see [Shared](#shared-sourceshared)). The kernel stops a plugin when the mode leaves its `appModes`; the tracker starts it again on `mode:changed`.
- A host that runs **one** plugin of a kind (`camera` mode, `rendering` style, `theme` preset) passes `pick`; the choice is a setting holding the plugin's file name (the camera host holds one per app mode, `modeFor`).
- A plugin registers everything in `activate` through `ctx.on`, `ctx.scope.add` and `ctx.settings.onChange`, and writes no cleanup. Things it adds to the world or the page are removed by a `ctx.scope.add` disposer (`objectDispose` for three.js objects).
- A plugin reads values from its settings file and action names from settings (`camera/mode/walkSettings.js` has `bindings`). No key code, speed, colour, selector or mode name is written in plugin code.
- State: a plugin keeps module-level state, exposes it with `serializeState` / `restoreState`, and the host calls them (camera does, between activations, and keeps the copy in `ctx.session`).
- Leaving play is a pointer-lock loss, because the browser consumes the Esc key while the pointer is locked. `input` setting `lockLoss` maps the current mode to the mode to request. Resume must come from a click (a user gesture), so Esc does not resume. Esc can arrive twice (the key and the lock loss): a second request for the mode already being entered, or for the mode that is current, is answered `{ ok: true }` and logged at `debug`, not refused. A refused pointer lock is also `debug`; a click on the viewport asks again.

**Checks.** In the browser console, after `npm run dev`:

```js
lingpus.mode.current                              // 'menu' | 'playing' | 'paused' | 'editing'
lingpus.service.get('rendering').stats()          // { geometries, textures, calls, triangles }
lingpus.modules.status()                          // every host: idle | active | failed
lingpus.plugins.status()                          // every plugin: idle | ready | active | failed
```

Pause and resume ten times, and go menu > play > pause > editor > play several times, then call `stats()`: `geometries` and `textures` must be the same as after the first Resume (calls and triangles depend on the view and are not compared).

### Host status

What each of the eleven hosts reads, what exists, and what has been run. "Headless" = run with stub objects and the real manifests, not in a browser.

| Host | Reads plugin kinds | Plugins today | Service | Run so far |
| --- | --- | --- | --- | --- |
| `input` | `device` | `keyboardMouse` | `input` | browser |
| `camera` | `mode` | `walk`, `surveyor` (stub) | `camera` | browser |
| `world` | `entity`, `collider`, `system`, `environment` | `box`; `mesh`, `bounds`, `none`; `sceneLoad`, `sceneSerialize`, `spatial`; `sky`, `lighting`, `ground`, `landmarks` | `world`, `spatial` | browser |
| `rendering` | `style`, `postProcess` | `pr` | `rendering` | browser (`postProcess`: headless check only) |
| `theme` | `preset` | `dark`, `light` | `theme` | browser |
| `menu` | `screen` | `main`, `scenes`, `pause`, `closed`, `settings` | none | browser (`scenes`, Exit and `closed`: not yet) |
| `content` | `source` | `engine`, `user` | `content` | browser, and `contentWrite` against a live dev server |
| `interaction` | `action` | none | `interaction` | headless |
| `hud` | `element` | none | `hud` | headless (layers `#hud` checked in the browser) |
| `popup` | `item` | none | `popup` | headless |
| `editor` | `tool`, `panel`, `inspectorSection`, `command` | none | `editor` | headless (layer `#editor` checked in the browser) |

The contract of each host is the table under [The vertical slice](#the-vertical-slice) plus the longer ones for [camera](#camera-host-contract), [world](#world-host-contract), [collision](#collision-worldspatial) and [the settings screen](#settings-screen).

### The frame

Each frame: `rafDrive` (dt clamped to `maxDelta`) → `clockAdvance` (game time from `timeScale` and pause) → `stepSplit` (whole fixed steps, capped by `maxSteps`) → the phases the current mode allows. The frame object is reused; modules must not keep it:

`{ frame, mode, dt, rawDt, elapsed, gameDt, gameElapsed, steps, stepDt, alpha }`

Modes are data in `modeSwitch` in `source/config/coreSettings.js`: `transitions`, `phases` (a mode missing there runs all phases, `paused` skips `simulate`) and `prefetch` (empty by default: nothing is loaded before a mode asks for it).

### Detected, not configured

Module and plugin lists (scan), plugin ids (`<host>.<file>`), plugin `appModes` (read from the file), mode list (transitions plus every `appModes` of modules and plugins), which modules run in the loop (those that export `update`), valid setting names (from the settings files in `source/config/module/`, plugins included), unreachable modes and bad phase names (warned), a missing `requestAnimationFrame` and an unavailable settings endpoint (both degrade instead of crashing).


### Camera host contract

The camera host (`source/module/camera/module.js`) names no camera mode and no key. A new camera mode is one file in `camera/mode/` plus one settings file; the host is not edited.

**Pose.** One neutral pose owned by the host: `{ position: { x, y, z }, yaw, pitch }` (metres, radians; pitch below 0 looks down). The host puts it on the camera every frame. A mode never touches the camera object.

**What a mode receives and returns.** `activate(ctx, api)` gets `api = { pose }`, the host's own object: read it and change it in place (`api.pose.position.x += ...`). It returns nothing. `update(ctx, frame)` runs while the mode is chosen. `serializeState()` / `restoreState(ctx, saved)` are for data that is not the pose (Walk: crouch, Surveyor: orbit target); the host keeps it and gives it back.

**Per-mode settings the host reads** (in `config/module/camera/mode/<file>Settings.js`):

| Setting | Meaning |
| --- | --- |
| `start` | Partial pose used when nothing else applies; a missing field keeps its value (Walk leaves `y` to `eyeHeight`). |
| `onSwitchFrom` | `'inherit'`: continue from the pose the previous mode left (after a page load: the saved pose, else `start`). `'restore-own'`: the pose this mode saved last, else `start`. Walk and Surveyor both ship with `'restore-own'`, so the player and the editor camera each return to where they were left. Use `'inherit'` only for a mode that should follow the camera of the previous one (for example a second editor view). |
| `action`, `keys` | The input action that switches to this mode and the key codes bound to it. The host binds them through `input.bind`; `inputSettings.js` is not edited. A key only works in an app mode where the mode runs. |

**Saving.** In `ctx.session` of the camera host, key `sessionKey` (default `{scene}/{mode}`) with `{scene}` = the scene id of the `world` service (`<pack>:<scene>`; the setting `sceneFallback`, `'untitled'`, while the world has none) and `{mode}` = the plugin file. Value: `{ pose, state }`. Written when the mode changes, while the pose changes (at most every `saveInterval` seconds), and on `app:flush`, which the kernel emits just before the session is written on `pagehide` / `visibilitychange`.

**Input side.** `input.bind(action, codes)` returns an unbind function. Every press of a key bound to an action emits `input:action { action }`.

---

### World host contract

The world host (`source/module/world/module.js`) owns the one three.js `Scene`, chooses the scene for this run and loads it through plugins. It names no asset type and no scene.

**Scene id.** `<pack id>:<scene name>` (`lingPusITS:sandbox`; a scene in a sub folder is `mine:old/castle`). It names no source, no folder and no file ending, so it is the same wherever the file lives. The separator is `idSeparator` in `config/module/content/contentSettings.js`. Pack ids are unique across sources (the content scan refuses a duplicate). The `content` service turns an id into a file: `content.scene(id)` returns `{ id, pack, name, source, writable, url }`. It also has `packs()`, `scenes(pack?)`, `sceneId(pack, name)` and `defaultScene(pack)`.

**Which scene runs.** The mode params key `sceneParam` (`scene`), else the default scene of the pack `defaultPack`: the `defaultScene` of its `pack.json`, else the first scene of the pack. An id that is not in the content is warned about and the default is used. A scene is chosen when the world starts (entering `playing` or `editing` from the menu). The v1 way to open another scene is a full page reload with the id in the launch request: `ctx.mode.request('playing', { scene: id }, { reload: true })`.

**Scene file** (`*.scene.json`, version = setting `schemaVersion`):

```json
{
  "version": 1,
  "name": "Sandbox",
  "entities": [
    { "id": "start", "name": "PlayerStart", "category": "playerStart", "transform": { "position": [0, 0, 6] }, "metadata": {} },
    { "id": "crate1", "name": "Crate", "category": "prop", "asset": { "type": "box", "size": [1, 1, 1], "color": "#b5651d" },
      "transform": { "position": [0, 0.5, 0], "rotation": [0, 30, 0], "scale": [1, 1, 1] }, "metadata": {} }
  ]
}
```

- `id` is required and unique in the file. `name` and `category` are free text (`category` defaults to empty). `transform` fields are optional (position in metres, rotation in **degrees** XYZ, scale), a missing field is the identity. `metadata` is a free object and **is saved**: interactions and other features keep their data there. `asset` is optional: `{ type, ...options }`; `type` is the file name of a plugin in `world/entity/`, and the other keys belong to that builder (box: `size`, `color`). An entity without `asset` is an empty node (a marker). An asset type without a builder file is warned about once and built as an empty node.
- A bad entity (no id, a repeated id, a transform that is not three numbers) is left out and warned about by index. A wrong `version` or a missing `entities` list leaves the world empty.
- **PlayerStart**: the entity whose `category` is `spawnCategory`. `world.spawn()` returns `{ position, yaw }` (or `null`). A camera mode with the setting `useSpawn: true` starts there when it has no saved pose. A scene without one is warned about and the camera mode's own `start` is used.

**Plugins.** `world/entity/<type>.js` is a builder: `export const activate = (ctx) => ({ build(entity) { return object3d; } })`, settings in `config/module/world/entity/<type>Settings.js` (default values for what the asset leaves out). A new asset type is one file plus one settings file. `world/system/sceneLoad` reads the file and fills `store.entities` (entity id to `{ data, object }`); `world/system/sceneSerialize` writes it back with `world.serialize()` (transforms are read from the objects, the rest from the loaded data, so an editor that moves an object is saved correctly). Both are removed again with the world (`ctx.scope`). `world/environment/landmarks` is the old stand-in for a scene: delete the file and `landmarksSettings.js` when the real scenes exist.

### Collision (`world/spatial`)

Who bumps into what is three small parts, so a new kind of object or a new kind of shape is one file:

| Part | Where | Job |
| --- | --- | --- |
| collider | `world/collider/<name>.js` | `{ shapes(object) }`: the geometry (world space) that stands for an object. `mesh` = its **real triangles** (any box, glTF or primitive), `bounds` = one box around it (cheap, for heavy models), `none` = walk through. |
| spatial system | `world/system/spatial.js` | For each entity of the loaded scene picks a collider and adds the result to the solid set. Order: `asset.collision` in the scene file, setting `colliderByType` (asset type to collider), setting `colliderDefault` (`mesh`). An entity without geometry (a marker) has no solid. |
| solid set | `world/lib/solidSet.js`, service `spatial` | One BVH (`three-mesh-bvh`) per shape; answers the questions below. Plain `{ x, y, z }` in and out. |

Anything that is not an entity can be solid too: an environment plugin calls `api.store.solids.add(object, colliderName, owner)` and puts the returned remove function in `ctx.scope.add` (`environment/ground` and `landmarks` do, their collider is a setting).

```js
// scene file: this model is only a box for collision (a heavy model); a decoration the player walks through
{ "id": "tree1", "asset": { "type": "glb", "path": "...", "collision": "bounds" }, ... }
{ "id": "flag1", "asset": { "type": "box", "collision": "none" }, ... }
```

Service `spatial` (safe to call in any app mode; it answers from the solids that exist now):

| Call | Answer |
| --- | --- |
| `raycast(origin, direction, far)` | nearest `{ point, normal, distance, owner }` or `null`. The normal faces the ray. `owner` is the entity id (the interaction look-at will use this). |
| `groundAt(origin, distance)` | the surface straight below `origin` within `distance`: `{ y, normal, distance, owner }` or `null`. |
| `pushOut(position, { radius, low, high })` | `{ x, y, z, hit }`: a capsule (segment from `position.y + low` to `position.y + high`, widened by `radius`) moved out of the solids. `hit` is true when it had to move. |
| `empty()`, `stats()` | no solids at all; `{ solids, triangles }`. |

Solids are **static**: the shape is taken (and baked to world space, so any scale or rotation works) when the scene is built. A moving door needs its own solid that is replaced when it moves (later, with the interaction toggle). Settings of the host: `pushIterations`, `pushSlack`, `rayBackfaces` (see `worldSettings.js`); a ray hits only the front of a triangle by default, so a floor must face up.

**Walk** uses the service through `camera/lib/bodyMove.js` (a capsule: slides along walls, steps up to `stepHeight`, stands on the ground, falls, jumps, slides down slopes steeper than `maxSlopeDeg`). Its numbers are in `config/module/camera/mode/walkSettings.js`. A pose restored from an earlier visit is checked with `bodyStand.js`: inside geometry or over empty space means the spawn point. Without any solid Walk moves freely and does not fall.

### Settings screen

The screen `menu/screen/settings` (reached by the Settings item of the main and pause screens) is built only from the `ui` descriptions in the settings files. A new setting with a `ui` entry shows up with no other edit.

```js
// source/config/module/camera/mode/walkSettings.js
export default { speed: 4.5, ... };
export const ui = {
  speed: { type: 'slider', label: 'Speed (m/s)', min: 0.5, max: 20, step: 0.1 },
};
```

- `label` is optional (default: the setting name in words). Other keys are given to the widget. A section per settings id (`camera.walk` becomes "Camera / Walk"), each with a "Reset section" button. A change is saved to `saved/config/<host>/<file>.json` (host-level: `saved/config/<host>.json`) like any setting. The id keeps the dot (`world.ground`); only the file path is split at `idSeparator`.
- A `ui` key that is not a setting of that file, an entry without a string `type`, and a `ui` for an id with no module are warned about at boot (core, `uiCheck`). An unknown `type` is warned about when the menu starts (`settingsCheck`) and the setting is not shown.
- Types today: `slider` (`min`, `max`, `step`), `number` (`min`, `max`, `step`; a wrong value is put back), `checkbox`, `color` (`'#rrggbb'`), `keymap` (action -> key codes, one text field per action; a text that is not a list of codes is put back), `dropdown` (`options`: `['a', 'b']` or `[{ value, label }]`, or `{ plugins: { host, kind } }` to list the plugin files of a folder), `readonly`.
- **A new type is one file** in `source/ui-kit/widget/`, named `<type>Create.js`, exporting `fieldType = '<type>'` and `<type>Create({ label, value, onChange, ...the ui entry })`, which returns an element (use `fieldBuild` from `ui-kit/lib` for the label row). A widget can export `fieldNeeds = ['min', ...]`, the options its ui entry must have; a slider needs `min` and `max`, a dropdown needs `options`. A missing one is warned about when the menu starts and the setting is not shown.
- `restart: true` in a ui entry (no setting uses it now) would mark a setting the module reads only when it starts; the label gets `restartMark` (setting of `menu/screen/settings`, default " (reload needed)"). `widgetRender.js` finds it by itself. A widget file without `fieldType` (`panel`, `section`, `button`, `item`, `shelf`) is layout, not a field.
- Core provides the service `settings` (name: `bootStart.settingsService`): `ids()` (ids that have a ui description), `ui(id)`, `handle(id)` (`get`, `set`, `all`, `reset`, `onChange` of that id; the same object the module itself uses), `files(host, kind)` (plugin file names). Those ids are opened at boot, so the screen can change settings of modules that are not loaded in the current app mode.

## How to add things (copy-paste guides)

Adding a feature is **one plugin file plus one settings file**. No host, no list and no manifest is edited; the scanner finds the file and `npm run check` tells you when the wiring is wrong. The four guides below are complete files. They were copied into a copy of the project and `npm run check` answered `0 errors, 0 warnings` (and the check warns when a folder or an `appModes` is misspelled). Keep them out of the repo unless you want the feature: they are templates.

**The routine for every plugin**

1. Pick the host and the plugin kind from the table in [Module folder layout](#module-folder-layout-feature--plugin-kind) (`camera/mode`, `interaction/action`, `editor/inspectorSection`, `rendering/postProcess`, ...). The file name is the id of the plugin; use letters only (no `.`).
2. Write `source/module/<host>/<kind>/<file>.js`: only the [exports the contract allows](#plugin-files). `appModes` and `index` are literals. Imports: your own host's `lib/`, `source/shared/`, `source/ui-kit/` and packages (`three`). Never another feature, never `core`.
3. Write `source/config/module/<host>/<kind>/<file>Settings.js`: every number, name, colour and key your code uses. Read it with `ctx.settings.get(name)`. An optional `export const ui` puts a setting on the settings screen ([Settings screen](#settings-screen)).
4. Run `npm run check`, then `npm run dev` (adding a file reloads the page by itself; the dev server prints the new plugin in its table).
5. In the console, `lingpus.plugins.status()` shows `active` for your plugin; `failed` means the console already printed why.

If a plugin does not show up: a misspelled folder (`kind-unread`), an `appModes` the host never runs in (`plugin-never-runs`), a missing settings file, or a name with a `.` in it. All of these are warned about by `npm run check` or at boot.

### Add a camera mode

A second way for the player to move. This one is a free camera (no gravity, no collision). The camera host is not edited: it binds the key from the settings and generates the mode switch.

`source/module/camera/mode/fly.js`

```js
// Fly: a free camera for the player. Look with the mouse (pointer lock), move with the move.* actions, no gravity and no collision.
import { angleWrap }   from '../../../shared/math/angleWrap.js';
import { numberClamp } from '../../../shared/math/numberClamp.js';

export const appModes = ['playing'];

let pose = null;   // the host's neutral pose { position, yaw, pitch }: Fly changes it in place

export function activate(ctx, api) {
  const input = ctx.service.require('input');
  pose = api.pose;

  input.look();   // drop mouse movement from before
  ctx.on('input:click', () => input.lock.request());
  input.lock.request();
  ctx.scope.add(() => { pose = null; input.lock.release(); });
}

export function update(ctx, frame) {
  const input = ctx.service.require('input');
  const get   = ctx.settings.get;
  const keys  = get('bindings');

  const look = input.look();
  pose.yaw   = angleWrap(pose.yaw - look.x * get('lookSensitivity'));
  pose.pitch = numberClamp(pose.pitch - look.y * get('lookSensitivity'), -get('pitchLimit'), get('pitchLimit'));

  const forward = input.axis(keys.back, keys.forward);
  const strafe  = input.axis(keys.left, keys.right);
  const rise    = input.axis(keys.down, keys.up);
  const step    = get('speed') * frame.gameDt;

  pose.position.x += (-Math.sin(pose.yaw) * forward + Math.cos(pose.yaw) * strafe) * step;
  pose.position.z += (-Math.cos(pose.yaw) * forward - Math.sin(pose.yaw) * strafe) * step;
  pose.position.y += rise * step;
}
```

`source/config/module/camera/mode/flySettings.js`

```js
// speed: metres per second. pitchLimit: radians. bindings: names of the input actions Fly reads (see inputSettings.js).
// start: partial pose used when nothing is saved. onSwitchFrom 'inherit': Fly continues from where the previous camera mode left the camera.
// action, keys: the input action that switches to this camera mode, and its key codes (the camera host binds them).
export default {
  speed           : 8,
  lookSensitivity : 0.0022,
  pitchLimit      : 1.5,
  start           : { position: { x: 0, y: 3, z: 8 }, yaw: 0, pitch: 0 },
  onSwitchFrom    : 'inherit',
  useSpawn        : false,
  action          : 'camera.mode.fly',
  keys            : ['Digit3'],
  bindings        : { forward: 'move.forward', back: 'move.back', left: 'move.left', right: 'move.right', up: 'move.jump', down: 'move.sprint' },
};

export const ui = {
  speed           : { type: 'slider', label: 'Speed (m/s)', min: 0.5, max: 50, step: 0.5 },
  lookSensitivity : { type: 'number', label: 'Look sensitivity', min: 0.0001, max: 0.02, step: 0.0001 },
};
```

Play, press `3`: the camera flies from where you stood; press `1`: Walk again, at the place Walk was left (`restore-own`). Rules the host reads from the settings are in [Camera host contract](#camera-host-contract): `start`, `onSwitchFrom`, `useSpawn`, `action`, `keys`. To make Fly the mode a user starts in, change `modeFor` in `cameraSettings.js` (or in the settings); do not name it in code. Choose an unused key: nothing warns about two modes sharing one (`Digit1` Walk, `Digit2` Surveyor in the editor). Fly never asks the spatial service, so it passes through walls; use `ctx.service.get('spatial')` as `walk.js` does to collide.

### Add an interaction action

Something that can happen when the player uses an object. The host lists it, runs it with `callSafe`, and emits `interaction:ran`.

`source/module/interaction/action/toggle.js`

```js
// Toggle: shows or hides the object of one entity. run(target, params): target is the entity id.
export const appModes = ['playing'];

export function activate(ctx) {
  return {
    run(target, params) {
      const found = ctx.service.require('world').entity(target);
      if (!found?.object) throw new Error(`no entity "${target}"`);

      found.object.visible = !found.object.visible;
      ctx.emit(ctx.settings.get('event'), { target, visible: found.object.visible, ...params });
      return { visible: found.object.visible };
    },
  };
}
```

`source/config/module/interaction/action/toggleSettings.js`

```js
// event: the name of the bus event the action emits after it ran.
export default {
  event : 'interaction:toggled',
};
```

Try it in the console while playing: `await lingpus.service.get('interaction').run('toggle', 'crate1')` answers `{ ok: true, result: { visible: false } }` and the crate disappears (run it again: it returns). A throw (`'nope'`) answers `{ ok: false, reason }` and the game keeps running. Notes: the action id is the file name; `target` is whatever the caller passes (an entity id); the toggle changes the live object only, `world.serialize()` writes transforms and `metadata`, not `visible`, so it never reaches a saved scene; the collision of a hidden object stays (solids are static, see [Collision](#collision-worldspatial)). The look-at, the key and the prompt that call `run` are the interaction work, not part of this guide.

### Add an inspector section

A block of the inspector for the selected object, in the editor. The editor host collects them with `editor.sections(selection)`; a panel that shows them is the editor work. The section builds with ui-kit widgets, never raw markup.

`source/module/editor/inspectorSection/entityInfo.js`

```js
// Entity info: shows id, name and category of the selected entity. The selection is a list of entity ids.
import { readonlyCreate } from '../../../ui-kit/widget/readonlyCreate.js';
import { sectionCreate }  from '../../../ui-kit/widget/sectionCreate.js';

export const appModes = ['editing'];
export const index = 10;   // order among the inspector sections

export function activate(ctx) {
  const rows = ctx.settings.get('rows');   // [{ key, label }]: which fields of the entity to show

  return {
    title   : ctx.settings.get('title'),
    supports: (selection) => selection.length === 1 && ctx.service.require('world').entity(selection[0]) !== null,
    build   : (selection) => {
      const { data } = ctx.service.require('world').entity(selection[0]);
      return sectionCreate({
        title   : ctx.settings.get('title'),
        open    : true,
        children: rows.map(({ key, label }) => readonlyCreate({ label, value: String(data[key] ?? '') })),
      });
    },
  };
}
```

`source/config/module/editor/inspectorSection/entityInfoSettings.js`

```js
// title: heading of the section. rows: the entity fields shown, in order (key = field of the entity in the scene file).
export default {
  title : 'Entity',
  rows  : [
    { key: 'id',       label: 'Id' },
    { key: 'name',     label: 'Name' },
    { key: 'category', label: 'Category' },
  ],
};
```

Try it: menu > play > pause > Open editor, then in the console `lingpus.service.get('editor').sections(['crate1'])` returns one `{ id: 'entityInfo', title: 'Entity', element }`; `sections(['crate1', 'crate2'])` returns none (`supports` is false). `data` is the entity as written in the scene file; `metadata` of an entity is where an interaction section keeps its data (`data.metadata`). `world` is read through its service: an editor plugin never imports a file of the world feature.

### Add a post-process effect

A screen effect drawn after the style. `rendering/postProcess` plugins run every frame in `index` order over the finished frame; they receive `{ renderer, scene, camera }` and return `{ render(frame) }`. This one lays a colour over the picture.

`source/module/rendering/postProcess/tint.js`

```js
// Tint: lays a flat colour over the finished frame. A screen effect in its simplest form: one full-screen quad drawn after the style.
import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene } from 'three';

export const appModes = ['playing'];
export const index = 0;   // effects run in index order

export function activate(ctx, { renderer }) {
  const get      = ctx.settings.get;
  const geometry = new PlaneGeometry(2, 2);
  const material = new MeshBasicMaterial({ color: get('color'), opacity: get('opacity'), transparent: true, depthTest: false, depthWrite: false });
  const overlay  = new Scene().add(new Mesh(geometry, material));
  const camera   = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;

  ctx.settings.onChange(() => {
    material.color.set(get('color'));
    material.opacity = get('opacity');
  });
  ctx.scope.add(() => { geometry.dispose(); material.dispose(); });

  return {
    render() {
      const keep = renderer.autoClear;
      renderer.autoClear = false;   // the frame is already drawn: do not wipe it
      renderer.render(overlay, camera);
      renderer.autoClear = keep;
    },
  };
}
```

`source/config/module/rendering/postProcess/tintSettings.js`

```js
// color: '#rrggbb'. opacity: 0 shows nothing, 1 hides the scene.
export default {
  color   : '#ff8000',
  opacity : 0.15,
};

export const ui = {
  color   : { type: 'color', label: 'Colour' },
  opacity : { type: 'slider', label: 'Opacity', min: 0, max: 1, step: 0.01 },
};
```

Play: the picture has an orange veil; Settings > Rendering / Tint changes colour and opacity at once. Rules: free what you create in `ctx.scope.add` (the leak check `stats()` must stay equal after the pause/editor loop); never clear the frame; the effect runs in every mode its `appModes` lists and the style is drawn before it. Effects that need the finished frame as a texture (blur, bloom) need a render target and are a later step in this host: this contract draws over the frame only. `rendering/pass` and `rendering/viewMode` are not read by the host yet; a file in those folders is warned about (`kind-unread`) until the host reads it.

Which of these ran: the plugin logic of Fly and Toggle was run against a stub `ctx` (Fly moved the pose, Toggle flipped `visible` and threw for an unknown id); `npm run check` passed for all four. Not run in a browser: the `tint` drawing and the `entityInfo` widgets.

---

## Shared (`source/shared`)

Stateless browser helpers any module may import. No module state, no services.

| File | What it does |
| --- | --- |
| `math/numberClamp.js` | Limits a number to a range. |
| `math/angleWrap.js` | Brings an angle in radians into `[-PI, PI]`, same direction. Walk wraps its yaw with it, so a saved yaw never grows without end. |
| `disposal/objectDispose.js` | Removes a three.js object and frees its geometry, materials, textures and lights. |
| `plugin/callSafe.js` | Runs one plugin call for a host and never throws: `{ ok: true, result }` or `{ ok: false, reason }`; a promise is awaited. Used by `interaction.run`, `editor.run`. |
| `plugin/pluginTrack.js` | A host's helper: keeps the plugins of some kinds activated while their mode is current (`sync`, `start`, `entries`, `seen`, `update`, `clear`, with `pick` and `before`). It lives here because it holds no state of its own beyond one host's list; if every host needs it, promote it into `source/core`. |
| `naming/nameHumanize.js` | `sprintMultiplier` -> `Sprint multiplier`, for labels. |
| `naming/nameUnique.js` | `nameUnique(name, taken, { separator })`: a free name stays (`Crate`), a taken one gets the smallest free number (`Crate.1`, `Crate.2`). A trailing number is replaced, never stacked (`Crate.1` taken gives `Crate.2`). `taken` is a Set, any iterable, or a function. Throws on an empty name. Not used by a module yet: the editor (spawn, duplicate, Save As) is the first caller. |

Rules for this folder: a file imports only other files of `source/shared/` (no `three`, no packages, no browser globals, no `node:`); it keeps no state; one exported function per file, named like the file. `npm run check` enforces the imports. What may import `shared`: `module`, `core`, `ui-kit` and `app` (the table in [Guard rails](#guard-rails-npm-run-check)); `tool` may not, because it is Node code and `shared` is browser code.

Import rule for browser modules: **own `lib/`, `source/shared/` and `source/ui-kit/` only**.

---

## Settings and local overrides

All default settings live in `source/config/`, as plain data with no logic:

| File | Holds | Read by |
| --- | --- | --- |
| `projectSettings.js` | Values every other settings file shares. Today: `scope` (`lingpus`), the prefix of plugin names, log tags and storage keys; `hiddenPrefix` (`.`), files and folders that start with it are never scanned. | `viteSettings.js`, `coreSettings.js` |
| `viteSettings.js` | Defaults of every Vite plugin, keyed by the plugin's file name (`contentScan`, `contentWrite`, `savedSync`, `sourceAppRoot`, `sourceConfigScan`, `sourceModuleScan`), plus `userSettings`. | `source/tool/vite/settingsResolve.js` |
| `coreSettings.js` | Defaults of every core system, keyed by the system's file name, plus `userSettings`. | `source/core/settingsResolve.js` |
| `module/<host>/...Settings.js` | Default settings of a host (`<host>/<host>Settings.js`) or a plugin (`<host>/<kind>/<file>Settings.js`). One file each, detected by `sourceConfigScan`. | `source/core/bootStart.js` (through `virtual:config-manifest`) |

Rules for `source/config/`: files are named `<domain>Settings.js`, the keys inside are the file names of the code they configure, and they import nothing except other settings files. `source/tool/vite` and `source/core` each keep their own resolver (the two never import each other); both only import from `source/config/`.

**Project root.** Settings never hardcode where the project is. Any plugin block with `root: null` gets the project root detected at start: the nearest folder above `source/tool/vite` that holds `userSettings.rootMarker` (`package.json`). Moving the tool folder needs no settings change. Set `userSettings.root` or a plugin's `root` only to override it.

`settingsResolve` merges three layers; later ones win:

1. Defaults in `source/config/viteSettings.js`
2. `saved/config/vite.json` (the path is `userSettings.file`; the file is optional and git-ignored)
3. Options passed in `vite.config.js`, for example `contentScan({ reloadDelay: 100 })`

Example `saved/config/vite.json`:

```json
{
  "sourceAppRoot": { "port": 3000 },
  "contentScan": {
    "folders": { "audio": { "ext": ["mp3", "flac"] } },
    "mime": { "flac": "audio/flac" }
  }
}
```

Behaviour:

- Plain objects are **deep-merged**. The `mime` override above keeps all existing MIME types.
- Arrays and values are **replaced**. `audio.ext` above becomes exactly `mp3`, `flac`. (`flac` also needs a `*.flac` line in `.gitattributes`.)
- An unknown option name inside a plugin block (for example `prot`) throws `[settings] unknown option for <plugin>: prot`.
- Invalid JSON in `saved/config/vite.json` throws `[settings] saved/config/vite.json is not valid JSON: ...`.
- The user file is read once per Vite process. Restart the dev server after editing it.

### Option reference

**`userSettings`** (not overridable from `saved/config/vite.json`)

| Option | Default | Meaning |
| --- | --- | --- |
| `root` | `null` (detected) | Project root. |
| `rootMarker` | `package.json` | File that marks the project root during detection. |
| `file` | `saved/config/vite.json` | The optional user layer. |

**`contentScan`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:content-scan` | Vite plugin name and log tag. |
| `root` | `null` (detected) | Base for the paths below. |
| `contentDir` | `content` | Folder to scan. |
| `levels` | `['source', 'pack', 'folder']` | Names of the three folder levels below `contentDir`, in this order. Must be exactly three. |
| `hiddenPrefix` | from `projectSettings.js` | Files and folders starting with it are skipped (for example `_off` turns a pack off). |
| `publicPath` | `content` | URL prefix in dev and folder name inside `dist`. |
| `gitAttributes` | `.gitattributes` | File that lists allowed extensions. |
| `packFile` | `pack.json` | Pack metadata file name. |
| `packRefs` | `defaultScene`, `thumbnail` | `pack.json` keys checked to point to existing files. |
| `virtualId` | `virtual:content-manifest` | Import id of the manifest. |
| `reloadDelay` | `50` | Reload debounce in ms. |
| `folders` | see file | Per-folder rules: `suffix` and/or `ext`. |
| `mime` | see file | Extension → MIME type for the dev server. |
| `fallbackMime` | `application/octet-stream` | MIME type for unknown extensions. |

**`sourceConfigScan`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:source-config-scan` | Vite plugin name and log tag. |
| `root` | `null` (detected) | Base for `configDir`. |
| `configDir` | `source/config/module` | Folder with one settings file per module. |
| `hiddenPrefix` | from `projectSettings.js` | Files starting with it are skipped. |
| `suffix` | `Settings.js` | File name ending; what comes before it is the host or file name. |
| `idSeparator` | `.` | Joins host and file in a plugin id; same value as in `sourceModuleScan`. |
| `uiExport` | `ui` | Name of the optional export that describes a settings file for the settings screen. |
| `virtualId` | `virtual:config-manifest` | Import id of the manifest. |
| `reloadDelay` | `50` | Reload debounce in ms. |

**`sourceModuleScan`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:source-module-scan` | Vite plugin name and log tag. |
| `root` | `null` (detected) | Base for `moduleDir`. |
| `moduleDir` | `source/module` | Folder that holds the feature folders. |
| `levels` | `['feature']` | Names of the folder levels below `moduleDir` that make a host; the last one is the host id. A `module.json` must be exactly this deep (names are only labels). |
| `pluginLevels` | `['kind']` | Names of the folder levels below a host that make a plugin file; the last one is the plugin kind. |
| `libFolders` | `['lib']` | Folders of a host that are never plugin folders. |
| `pluginExt` | `['js']` | Extensions that make a file a plugin. |
| `idSeparator` | `.` | Joins host and file in a plugin id; neither name may contain it. |
| `hiddenPrefix` | from `projectSettings.js` | Files and folders starting with it are skipped. |
| `moduleFile` | `module.json` | Host data file name. |
| `entryFile` | `module.js` | Host code file name. |
| `virtualId` | `virtual:module-manifest` | Import id of the manifest. |
| `reloadDelay` | `50` | Reload debounce in ms. |
| `table` | see file | The dev-start listing: `enabled`, `columns` (`id`, `host`, `appModes`), `separator`, `empty` (cell for nothing), `any` (cell for every mode). |

**`savedSync`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:saved-sync` | Vite plugin name. |
| `root` | `null` (detected) | Base for `savedDir`. |
| `savedDir` | `saved` | Folder the endpoint serves. |
| `mountPath` | `saved-sync` | URL prefix in dev. |
| `virtualId` | `virtual:saved-sync` | Import id of `{ endpoint }`. |
| `folders` | `config` | Subfolders of `savedDir` that can be reached. |
| `segmentPattern` | `^[A-Za-z0-9_-]+$` | Allowed name of one folder or file (without the extension). |
| `extension` | `.json` | Required ending of the file. |
| `maxDepth` | `3` | Most segments after the folder (host/file = 2). |
| `protect` | `vite.json` | Paths (relative to the folder) that are refused. |
| `emptyDelete` | `true` | A `PUT` of `{}` removes the file and its empty folders. |
| `maxBytes` | `262144` | Largest accepted body. |

**`contentWrite`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:content-write` | Vite plugin name. |
| `root` | `null` (detected) | Base for `contentScan.contentDir` and `sourceDir`. |
| `mountPath` | `content-write` | URL prefix in dev. |
| `virtualId` | `virtual:content-write` | Import id of `{ endpoint }`. |
| `sourceDir` | `source/config/module/content/source` | Folder of the content source settings files (`<id><sourceSuffix>`, `{ root, writable }`). |
| `sourceSuffix` | `Settings.js` | Ending of those files (the same constant as `sourceConfigScan.suffix`). |
| `sceneFolder` | `scenes` | Folder of a pack that holds scenes. The value of `content.sceneFolder` (`contentSettings.js`); the file ending comes from `contentScan.folders`. |
| `segmentPattern` | `^[A-Za-z0-9_-]+$` | Allowed name of a pack id or of one part of a scene name (without the ending). |
| `reserved` | `con`, `prn`, `aux`, `nul`, `com1`-`com9`, `lpt1`-`lpt9` | Names refused (Windows cannot use them for a file). |
| `maxDepth` | `3` | Most parts of a scene name (`castle/hall/door`). |
| `maxBytes` | `4194304` | Largest accepted body. |
| `createPack` | `true` | A scene in a pack that does not exist creates the pack. |
| `packMeta` | `{ version: '0.1.0' }` | Written into a new `pack.json` after `id` and `name`. |

`contentWrite` also reads `contentDir`, `folders`, `packFile` and `hiddenPrefix` from the `contentScan` settings, so the two never disagree on where content is.

**`sourceAppRoot`**: see the table in [`sourceAppRoot`](#sourceapproot-project-layout-for-vite), plus `pluginName` (`lingpus:source-app-root`) and `root` (`null`, detected).

---

## Helper library `source/tool/vite/lib`

Small functions with one job each (`source/core/lib` follows the same rule for the browser). They use Node APIs (`node:fs`, `node:path`), so they run at build time only.

| File | What it does |
| --- | --- |
| `directoryWalk.js` | Lists every file under a folder (iterative; returns `[]` if the folder does not exist). |
| `exportRead.js` | Reads `export const <name> = <literal>;` from source text without running it (used for a plugin's `appModes` and `index`). |
| `directoryScan.js` | Turns that list into records (`file`, `rel`, `name`, `dirs`, plus one field per level) filtered by an `accept` function and sorted by path. |
| `fileMatch.js` | Builds a checker that says whether a file name is allowed in a folder, by suffix or by extension. |
| `fileServe.js` | Dev middleware that serves only allowed files, with Range, ETag/304 and HEAD. |
| `fileEmit.js` | Emits the scanned files as build assets. |
| `fileWatch.js` | Watches paths and, after a debounce, runs a callback, invalidates virtual modules and sends a full reload. An optional `onEvent` sees every event first. |
| `hiddenCheck.js` | Tells whether a name starts with the hidden prefix. |
| `tableFormat.js` | Formats rows as a plain-text table (the dev-start listing of modules and plugins). |
| `gitAttributesRead.js` | Reads the extensions from `*.<ext> <attribute>` lines of `.gitattributes`. |
| `virtualModuleCreate.js` | Creates the `resolveId` and `load` pair for a virtual module. |
| `pathNormalize.js` | Converts a path to forward slashes. |
| `projectRootFind.js` | Walks up from a folder to the nearest one that holds a marker file (`package.json`). |
| `pathContain.js` | Tells whether a file is inside a root folder. |
| `settingsMerge.js` | Deep-merges setting layers; arrays and values are replaced. |
| `requestBodyRead.js` | Reads a request body up to a size limit. |
| `fileWrite.js` | Writes a file through a temp file. |
| `savedServe.js` | Dev middleware that reads and writes the allowed `saved/` files. |
| `writeServe.js` | Dev middleware of `contentWrite`: the guard and the write of one scene file. |
| `writeResolve.js` | Turns a request path into the scene file to write, or the refusal (404, 403, 400). Pure: no disk access. |
| `sourceRead.js` | Reads the content sources (`{ id, root, writable }`) from their default settings files, on every call. |
| `packFind.js` | Finds where a pack id already exists among the source folders of `content/` (without case). |
| `pathRealContain.js` | `pathContain` for the real disk: a symbolic link that leads out of the root is not contained. |
| `jsonSend.js` | Answers a request with a JSON body. Shared by both endpoints. |
| `sameOrigin.js` | Tells whether a request comes from the page the dev server serves. Shared by both endpoints. |

---

## Naming convention

File names are camelCase and read as **object + action**: the first words say what the file acts on (usually the folder or thing it works in), the last word is a verb that says what it does. The name of the exported function is the file name.

| Name | Reads as |
| --- | --- |
| `sourceAppRoot` | in `source/app`, set the root |
| `sourceConfigScan` | in `source/config`, scan |
| `sourceModuleScan` | in `source/module`, scan |
| `contentScan` | in `content/`, scan |
| `contentWrite` | to `content/`, write |
| `savedSync` | for `saved/`, sync |
| `directoryWalk`, `directoryScan` | for a directory: walk, scan |
| `fileMatch`, `fileServe`, `fileEmit`, `fileWatch`, `fileWrite` | for files: match, serve, emit, watch, write |
| `settingsResolve`, `settingsMerge`, `settingsDiff` | for settings: resolve, merge, diff |
| `pathNormalize`, `pathContain` | for a path: normalize, contain check |
| `projectRootFind` | for the project root: find |
| `storageWrap`, `sessionKeep` | for storage: wrap; for the session: keep |
| `virtualModuleCreate`, `gitAttributesRead`, `hiddenCheck` | for that thing: create, read, check |
| `exportRead`, `tableFormat` | for an export: read; for a table: format |
| `pluginRun`, `pluginCheck` | for plugins: run, check |
| `requestBodyRead`, `savedServe` | for a request body: read; for saved files: serve |

Module folders and plugin files: feature and plugin-kind folders are singular camelCase nouns (`camera/mode`, `rendering/postProcess`); plugin files are camelCase nouns (`walk.js`, `pieMenu.js`); the plugin id is `<host>.<file>`.

Exceptions, because a tool fixes the name or the file is data, not code:

- `vite.config.js`, `package.json`, `index.html`: names the tools look for.
- `module.json`, `pack.json`: the file names the scanners look for (they are settings in `viteSettings.js`).
- `<domain>Settings.js` in `source/config/`: data, named after the domain it configures.
- `style.css`: stylesheet of the app.

Keys in the settings files equal the file names they configure (`sourceModuleScan`, `savedSync`, `bootStart`, `loopRun`, ...). Content files use suffixes: `.scene.json`, `.prefab.json`. Vite plugin names use `lingpus:<kebab-file-name>`, for example `lingpus:source-module-scan`.

---

## Code style used in this repo

- `.editorconfig`: UTF-8, **LF** line endings, final newline, no trailing whitespace (except in `*.md`), 2-space indent.
- Imports: named imports first, then default imports, each group alphabetical; `from` is aligned within a file.
- Settings, folder names, ports, extensions and ids live in `source/config/`, not inside functions. Paths are never positional: the project root is detected.
- Plugins only wire Vite hooks together. Reusable logic lives in `source/tool/vite/lib`.
- `source/tool` (Node, build time) and the browser folders (`app`, `core`, `module`, `ui-kit`) never import from each other. Both may import from `source/config`. Browser globs must never include `source/tool`.
- Modules import only their own `lib/`, `source/shared/` and `source/ui-kit/`, never another module's files.
- In `source/core`: systems are default exports, helpers are named exports in `lib/`, helpers never import systems, and nothing in core touches THREE, the DOM tree, canvas or input.

---

## Git rules

- `.gitattributes`: `* text=auto eol=lf`. It also lists the asset extensions that `contentScan` accepts (audio, environment maps and textures, models).
- `.gitignore` excludes `node_modules`, `dist`, logs, `.env` and `.env.*` (except `.env.example`), `*.local`, editor files, and everything inside `saved/` and `content/userContent/` except `.gitkeep` files.

---

## Guard rails: `npm run check`

`npm run check` reads the code without running it and prints findings grouped by file. It needs no dependencies (`source/tool/check/check.js`, helpers in `source/tool/check/lib/`). Its rules are data in `source/config/checkSettings.js`, so a new layer or rule is a settings change.

```bash
npm run check                          # exit 1 when there is an error
node source/tool/check/check.js --strict   # warnings fail too
```

**Errors** (they fail the run). Every folder of `source/` is a layer and may import only the layers it lists in `layers.<name>.allow`:

| Layer | May import | Also |
| --- | --- | --- |
| `module` (features) | `shared`, `ui-kit`, and `lib/` of **its own feature** | any package (`three`); never another feature, never `core`, `config`, `tool` |
| `core` | `core`, `config`, `shared` | no packages (no `three`), no browser globals |
| `shared` | `shared` | no packages, no browser globals |
| `ui-kit` | `ui-kit`, `shared` | any package |
| `config` | `config` | plain data: no packages, no browser globals |
| `tool` | `tool`, `config` | `node:` modules; never browser code (`module`, `core`, `ui-kit`, `shared`, `app`) |
| `app` | `core`, `config`, `shared`, `ui-kit` | the only layer that reads `virtual:` modules |

A browser global is a bare use of `window`, `document`, `navigator`, `localStorage`, `sessionStorage`, `requestAnimationFrame`, `cancelAnimationFrame` or `HTMLElement` (the list is `domGlobals`). `env.window`, a property named `window` and words in strings or comments do not count: core receives the browser through a parameter.

**Warnings** (the wiring works but does nothing):

| Rule | Meaning |
| --- | --- |
| `plugin-never-runs` | Every mode in the plugin's `appModes` is outside the `appModes` of its host. |
| `plugin-mode-unused` | Some modes of the plugin are outside the host's `appModes` (the host is never active there). |
| `unknown-mode` | A host or plugin lists an app mode that no transition in `modeSwitch` knows: probably a typo. |
| `kind-unread` | A plugin folder holds plugin files but the host never reads that kind (a misspelled folder such as `modes/`). The check finds the kinds in `ctx.plugins('<kind>')`, in `pluginTrack(ctx, '<kind>')` or `pluginTrack(ctx, ['<a>', '<b>'])` (call names in `structure.kindCalls`) and in a `kinds` list in the host's default settings (`structure.kindSettings`). |
| `settings-no-module` | A file in `source/config/module/` has no host or plugin to belong to. |

Limits: a dynamic `import(variable)` and a plugin kind passed as a variable cannot be read; a regular expression literal that contains a quote character confuses the comment and string reader. Disabled (hidden) files and folders are skipped, as in the scanners.

---

## Known limits

- **Dev only.** The project is run with `npm run dev` only. The `build` and `preview` scripts were removed because saving (`saved/config/*.json`, and later scenes) needs the dev server's endpoints. The build hooks inside the Vite plugins are unused.
- **Scans run at dev-server start.** New files in `content/` appear after a page reload (the plugin triggers a full reload).
- **`pack.json` is only partly validated**: `id` and the `packRefs` keys. Fields such as `name` and `version` are not checked.
- **Some files are ignored silently**: files in folders that are not in `folders`, and files loose in a pack folder.
- **Dev reload is a full page reload** when files are added or removed.
- **`thumbnails` accepts `ktx2` and `tga`** in addition to common image formats, as configured in `source/config/viteSettings.js`.
- **Settings and saves need the dev server**: `savedSync` is the only way the browser writes to `saved/`, and `contentWrite` the only way it writes to `content/`. Without it (not a supported mode) settings and the launch request fall back to defaults and `localStorage`.
- **Services outlive deactivation**: a module's services stay until it is disposed, so their API must cope with the module being idle.
- **Plugin `appModes` and `index` must be literals**: the scanner reads them from the file text. `export const appModes = MODES;` is warned about and falls back to the host's modes. Write each on its own line, starting with `export const`.
- **`npm run check` is static**: it reads source text, so a dynamic `import(variable)` or a plugin kind held in a variable is not seen. See [Guard rails](#guard-rails-npm-run-check).
- **Four hosts have no real plugins yet** (`interaction`, `hud`, `popup`, `editor`; `content` has `engine` and `user`). Their contract is tested headless with in-memory plugins only, not yet in the browser. `editor` has no inspector panel, no selection tool and no save command: `editor.sections()` waits for a panel that shows them. The [How to add things](#how-to-add-things-copy-paste-guides) examples are the first plugins any of them would get.
- **`rendering` reads `style` and `postProcess` only.** A `postProcess` effect draws over the finished frame; it cannot read the frame back (no render target, so no blur or bloom yet). `pass` and `viewMode` folders are reserved and warned about by `npm run check` (`kind-unread`) if a file is put in them. The `postProcess` host path was not run in a browser.
- **Plugin kinds are checked only by `npm run check`**: the kernel treats any subfolder of a host as a plugin folder, so a misspelled folder (`modes/`) loads fine and is never read. The check warns about it (`kind-unread`); at run time nothing does.
- **The ui-kit is small**: plain widgets and a provisional token list. Missing: vector3, list-menu with children, snap, a key capture (the `keymap` widget takes typed codes). Do not add raw markup in modules; extend the ui-kit.
- **The settings screen shows a setting only if it has a `ui` entry, and a change only has an effect where the module reads the setting again**: Walk reads its settings every frame, camera `fov`/`near`/`far`, the theme `preset`, the `pr` tone mapping and exposure, and the keybinds apply at once. Every setting that is shown applies at once: the world host restarts the plugin whose setting changed (and the plugins built from it, see `restartAlso` in the world settings), and the rendering host builds a new renderer when a `contextKeys` setting (antialias, powerPreference) changes. Not shown yet: settings inside a nested object (`lighting` sun and hemisphere, ground `grid`), lists (`landmarks` boxes), and `modeActions` / `lockLoss` / the per-mode `keys`. A `ui` entry describes a top-level setting only, so nested ones need a nested ui or a widget for the whole object. Dropdown options that name a plugin folder list the files of the kind, not whether they run in the current app mode.
- **Collision is static and untested in a browser until you run it**: solids are baked when the scene is built, so an object moved later (editor, door) keeps its old collision until the solid is replaced. Skinned and instanced meshes collide with their rest shape / not at all. The spatial queries use `three-mesh-bvh` and were not run headless (the walking logic was). Very large models should use `collision: "bounds"` (a triangle count warning is logged, setting `triangleWarn`).
- **The editor is a stub**: the `editing` mode runs a Surveyor camera with a fixed pose and no controls, and shows no panel. The main menu lists the scenes (Play opens the scene list), and a chosen scene opens by a page reload (`mode.request('playing', { scene }, { reload: true })`); there is no Create new scene item yet, and a card shows a picture only for the default scene of a pack (`pack.json`), when that file exists. The write endpoint exists (`contentWrite`), but nothing in the browser calls it yet: the editor Save command is still to be written.
- **`contentWrite` trusts the settings files, not the page**: whoever edits `source/config/module/content/source/*Settings.js` (or runs the dev server) decides what is writable. It guards the app, not the machine. A scene's content is not validated (only "a JSON object"); a broken scene is found when it loads. No delete or rename yet. The guard was tested against a live dev server by hand (a request list), not by a test file.
- **`source/core` is covered by a headless run only**: the browser run is by hand (see Checks under [The vertical slice](#the-vertical-slice)).

---

## Planned plugins

What is still to be written. Every row is one plugin file plus one settings file in a host that already exists ([How to add things](#how-to-add-things-copy-paste-guides)), except where a new host is named. The folder tree of what exists is under [Project layout](#project-layout) and [Module folder layout](#module-folder-layout-feature--plugin-kind).

| Host | Plugin kind | Planned files |
| --- | --- | --- |
| `input` | `device` | `gamepad` |
| `camera` | `mode` | `drone` (player), a real `surveyor` (editor: orbit and fly) |
| `world` | `entity`, `environment` | `glb` (glTF models), `prefab`; `timeOfDay`, `fog` |
| `rendering` | `style`, `pass`, `viewMode`, `postProcess` | `npr` (toon); the host must read `pass` and `viewMode` first; `wireframe`, `collision`; effects that need a render target |
| `interaction` | `action` | `info`, `toggle`, `teleport`, `sound` (needs an `audio` host; packs already have an `audio/` folder) |
| `hud` | `element` | `crosshair`, `prompt` |
| `popup` | `item` | `confirm`, `notice`, pie menu |
| `editor` | `tool`, `panel`, `inspectorSection`, `command` | `select`, `place`, `transform`; `hierarchy`, `contentBrowser`, `inspector`; `transform`, `interaction`; `save`, `saveAs` |
| `ui-kit` | `widget` | `vector3`, list-menu with children, `snap` |

Design notes that still hold:

- **Feature / plugin kind.** `source/module/<feature>/<plugin kind>/<file>`: a feature folder is a host, a plugin is a file in one of its plugin folders, and its id is `<host>.<file>`. Adding something means dropping a file; no list is edited. There are no player or editor folders, so nothing is duplicated.
- **App modes.** The kernel decides when a module or plugin runs from its `appModes`, never from its folder.
- **`shared/` vs `tool/`.** `shared/` holds browser helpers; `tool/` holds Node build-time code only. Neither imports the other.
- **Theme.** `ui-kit` widgets use only `var(--token)`. `module/theme` owns the token values and overrides the `ui-kit` defaults at runtime. `ui-kit` never imports the theme module, and the theme module never imports widgets.
- **Modules** talk to each other only through services, the bus and `parts`, never by importing another module's files.

---

## License

MIT. See [LICENSE](LICENSE).

---
