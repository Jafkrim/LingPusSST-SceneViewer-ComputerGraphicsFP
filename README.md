# LingPusSST Scene Viewer

A Three.js scene player and editor for the Informatics Engineering 2026 Computer Graphics C final project.

## Current state

This repository is the **project scaffold, build tooling and the application kernel (`source/core`)**. The application modules are not written yet.

| Area | State |
| --- | --- |
| `source/app/index.html` | Present. Title `LingPusSST's Scene Viewer`, links `./style.css`, loads `./main.js` as a module. |
| `source/app/main.js` | Hands the two virtual modules to `bootStart`. |
| `source/app/style.css` | Empty file. |
| `source/core/` | The kernel: lifecycles only (modes, modules, loop, bus, services, scopes, settings, session). See [Core](#core-sourcecore). Tested headless with Node; not yet run in a browser or under Vite. |
| `source/config/` | The default settings: `projectSettings.js`, `viteSettings.js`, `coreSettings.js`. Plain data, see [Settings and local overrides](#settings-and-local-overrides). |
| `source/module/`, `source/ui-kit/` | Empty (only `.gitkeep`). |
| `source/tool/vite/` | Four Vite plugins, a settings resolver and 15 helpers. Build-time only. |
| `content/engineContent/lingPusITS/` | One pack with `pack.json` and empty asset folders. |

Because the pack's scene and thumbnail files do not exist yet, the dev server prints two warnings (see [Warnings](#warnings)).

---

## Table of contents

1. [Requirements and commands](#requirements-and-commands)
2. [Project layout](#project-layout)
3. [How the tooling fits together](#how-the-tooling-fits-together)
4. [`contentScan`: content packs](#contentscan-content-packs)
5. [`sourceModuleScan`: application modules](#sourcemodulescan-application-modules)
6. [`savedSync`: saved settings in dev](#savedsync-saved-settings-in-dev)
7. [`sourceAppRoot`: project layout for Vite](#sourceapproot-project-layout-for-vite)
8. [Core (`source/core`)](#core-sourcecore)
9. [Settings and local overrides](#settings-and-local-overrides)
10. [Helper library `source/tool/vite/lib`](#helper-library-sourcetoolvitelib)
11. [Naming convention](#naming-convention)
12. [Code style used in this repo](#code-style-used-in-this-repo)
13. [Git rules](#git-rules)
14. [Known limits](#known-limits)

---

## Requirements and commands

- Node.js `>=22.12.0` (from `package.json` `engines`)
- npm

```bash
npm install
npm run dev        # Vite dev server on port 12169 (the only supported way to run the project)
```

Dependencies: `three ^0.187.0`, `three-mesh-bvh ^0.10.0`. Dev dependency: `vite ^8.3.8`. The package is `"type": "module"`, `private`, MIT licensed.

`dev` runs on port **12169** with `strictPort: true`: if the port is busy, Vite stops instead of choosing another. Change it in [Settings and local overrides](#settings-and-local-overrides).

---

## Project layout

```text
.
├── vite.config.js              Registers the four plugins. No logic.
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
│   │   └── coreSettings.js             Default settings of every core system
│   ├── core/                       The kernel (browser), see Core
│   ├── module/                     One folder per module (module.json + module.js), empty for now
│   ├── tool/vite/                  Build-time code (Node). Never part of the browser app.
│   │   ├── settingsResolve.js          defaults + saved/config/vite.json + options
│   │   ├── sourceAppRoot.js            Plugin
│   │   ├── contentScan.js              Plugin
│   │   ├── sourceModuleScan.js         Plugin
│   │   ├── savedSync.js                Plugin
│   │   └── lib/                        15 single-purpose helpers
│   └── ui-kit/                     Empty
│
├── content/                    Scanned by contentScan
│   ├── engineContent/              tracked in git
│   │   └── lingPusITS/                 pack.json + audio, environments, models,
│   │                                   prefabs, scenes, thumbnails (all empty)
│   └── userContent/                ignored by git (only .gitkeep tracked)
│
└── saved/                      Per-user data, ignored by git (only .gitkeep tracked)
    ├── autosaves/
    ├── config/                     optional vite.json and core.json, plus one <module>.json per module with changed settings
    ├── logs/
    └── screenshots/
```

---

## How the tooling fits together

`vite.config.js` registers, in this order:

```js
plugins: [contentScan(), sourceModuleScan(), savedSync(), sourceAppRoot()]
```

| Plugin | Job |
| --- | --- |
| `contentScan` | Scans `content/`, serves it in dev, copies it into the build, exposes `virtual:content-manifest`. |
| `sourceModuleScan` | Scans `source/module/*/module.json`, exposes `virtual:module-manifest` with one lazy `load()` per module. |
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

Not warned (silently ignored): files in folders that are not in `folders`, and files placed directly in a pack folder other than `pack.json`.

The repository as it is now produces two warnings: `scenes/lingpus-2026.scene.json` and `thumbnails/lingpus-2026.webp` are referenced by `pack.json` but do not exist yet.

---

## `sourceModuleScan`: application modules

A module is a folder `source/module/<id>/` with a data file and, optionally, code:

```text
source/module/camera/
├── module.json     required. Read before any code runs.
└── module.js       optional. default export is the module object (see Core). No file = data-only module.
```

The plugin scans these folders and exposes `virtual:module-manifest`:

```js
import manifest from 'virtual:module-manifest';
// { modules: [ { ...module.json, id: 'camera', load: () => import('/abs/path/module.js') }, ... ] }
```

- The folder name is the module id. A different `id` in `module.json` is warned about and ignored.
- `load` is `null` for a data-only module. Every `module.js` becomes its own chunk, loaded only when a mode needs it.
- Contents of `module.json` are passed through untouched; `source/core` validates them (see [module.json](#modulejson)).
- Folders starting with `.` are skipped.

| Message | Cause |
| --- | --- |
| `<id> has module.js but no module.json, ignored` | A code file without its data file. |
| `<id>/module.json is not valid JSON: ...` | Parse error. The module is left out. |
| `<id>/module.json must be a JSON object, ignored` | The file holds an array or a value. |
| `<id>/module.json: id "<x>" does not match folder name, ...` | `id` differs from the folder name. |

Dev reload (full page, after a debounce): `module.json` added, removed or changed, and `module.js` added or removed. Editing the code of a `module.js` does not trigger the plugin's reload.

---

## `savedSync`: saved settings in dev

The browser cannot write files, so in `npm run dev` this plugin serves a small endpoint (`/saved-sync/<folder>/<name>.json`) over `saved/`:

- `GET`/`HEAD` read a file, `PUT` writes it (body must be JSON, `Content-Type: application/json`, written through a temp file).
- Only the folders in `folders` (`config`) and names matching `namePattern` are reachable, and the path must stay inside `saved/`. Anything else is `404`. A valid file that was never written (for example `core.json` on a first run) answers `204 No Content`, not `404`, so the browser console stays clean; `savedFetch.read` treats `204` as "no file".
- Files in `protect` (`vite.json`, the file `settingsResolve` reads) are refused (`403`).
- Bodies over `maxBytes` are refused (`413`). A request whose `Origin` differs from `Host` is refused (`403`).
- `virtual:saved-sync` exports `{ endpoint }`. The endpoint is `null` in `build` and `preview`, so settings are then kept in memory only.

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
├── settingsBind.js      per-module settings: module.json "settings" < saved/config/<id>.json < runtime
├── settingsSave.js      writes only the diff from the defaults to saved/config/, debounced
├── bootStart.js         the only entry: wires everything, reads a launch request, enters the first mode, starts the loop
├── moduleRun.js         lifecycle: load, init once, activate / deactivate per mode, update, dispose; isolates failures
├── modeSwitch.js        mode state machine: request(next, params, { reload }), guards, phases per mode, prefetch
├── loopRun.js           the frame ("game tick"): frame object, phases in order, fixed steps, error isolation
├── busCreate.js         events: on / once / off / emit, every handler isolated
├── serviceRegister.js   provide / get / require between modules
├── scopeOpen.js         named lifetimes with disposers (activation, scene, ...)
├── sessionKeep.js       crash-safe localStorage (throttled, flushed on page hide)
├── logWrite.js          tagged log levels
└── lib/                 25 helpers, see the file headers
```

### Boot

`source/app/main.js`:

```js
bootStart({ manifest, saved });   // virtual:module-manifest, virtual:saved-sync
```

`bootStart` loads `saved/config/core.json`, resolves every system's settings, validates the manifest, detects the modes, enters the start mode (or the mode in a launch request left by a reload) and starts the loop. Without `requestAnimationFrame` (tests) it does not start the loop; call `app.loop.tick(dt)`.

### module.json

Keys are checked against `manifestRead` in `source/config/coreSettings.js`; unknown keys and bad values warn and fall back.

| Key | Default | Meaning |
| --- | --- | --- |
| `appModes` | every mode | Modes in which the module is active. |
| `phase` | `simulate` | `input`, `simulate`, `render` or `ui` (from `loopRun.phases`). |
| `index` | `0` | Order inside a phase. Order is phase, then index, then id. No dependency graph. |
| `requires` | `[]` | Ids of modules that must be active in the same mode, or this module is skipped for that mode (with a warning naming them). |
| `parts` | `{}` | `{ <partName>: [items] }`: items this module offers under a name it declares. |
| `contributes` | `{}` | `{ <partName>: [items] }`: items added under another module's part name. |
| `settings` | `{}` | Defaults of this module's settings. Also the list of valid setting names. |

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

A failing `load`, `init`, `activate` or repeated `update` marks that module as failed, names it in the log and emits `module:failed`; everything else keeps running.

### The frame

Each frame: `rafDrive` (dt clamped to `maxDelta`) → `clockAdvance` (game time from `timeScale` and pause) → `stepSplit` (whole fixed steps, capped by `maxSteps`) → the phases the current mode allows. The frame object is reused; modules must not keep it:

`{ frame, mode, dt, rawDt, elapsed, gameDt, gameElapsed, steps, stepDt, alpha }`

Modes are data in `modeSwitch` in `source/config/coreSettings.js`: `transitions`, `phases` (a mode missing there runs all phases, `paused` skips `simulate`) and `prefetch` (empty by default: nothing is loaded before a mode asks for it).

### Detected, not configured

Module list (scan), mode list (transitions plus every `appModes`), which modules run in the loop (those that export `update`), valid setting names (from `module.json`), unreachable modes and bad phase names (warned), a missing `requestAnimationFrame` and an unavailable settings endpoint (both degrade instead of crashing).

---

## Settings and local overrides

All default settings live in `source/config/`, as plain data with no logic:

| File | Holds | Read by |
| --- | --- | --- |
| `projectSettings.js` | Values every other settings file shares. Today: `scope` (`lingpus`), the prefix of plugin names, log tags and storage keys. | `viteSettings.js`, `coreSettings.js` |
| `viteSettings.js` | Defaults of every Vite plugin, keyed by the plugin's file name (`contentScan`, `savedSync`, `sourceAppRoot`, `sourceModuleScan`), plus `userSettings`. | `source/tool/vite/settingsResolve.js` |
| `coreSettings.js` | Defaults of every core system, keyed by the system's file name, plus `userSettings`. | `source/core/settingsResolve.js` |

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
| `publicPath` | `content` | URL prefix in dev and folder name inside `dist`. |
| `gitAttributes` | `.gitattributes` | File that lists allowed extensions. |
| `packFile` | `pack.json` | Pack metadata file name. |
| `packRefs` | `defaultScene`, `thumbnail` | `pack.json` keys checked to point to existing files. |
| `virtualId` | `virtual:content-manifest` | Import id of the manifest. |
| `reloadDelay` | `50` | Reload debounce in ms. |
| `folders` | see file | Per-folder rules: `suffix` and/or `ext`. |
| `mime` | see file | Extension → MIME type for the dev server. |
| `fallbackMime` | `application/octet-stream` | MIME type for unknown extensions. |

**`sourceModuleScan`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:source-module-scan` | Vite plugin name and log tag. |
| `root` | `null` (detected) | Base for `moduleDir`. |
| `moduleDir` | `source/module` | Folder with one subfolder per module. |
| `moduleFile` | `module.json` | Data file name. |
| `entryFile` | `module.js` | Code file name. |
| `virtualId` | `virtual:module-manifest` | Import id of the manifest. |
| `reloadDelay` | `50` | Reload debounce in ms. |

**`savedSync`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:saved-sync` | Vite plugin name. |
| `root` | `null` (detected) | Base for `savedDir`. |
| `savedDir` | `saved` | Folder the endpoint serves. |
| `mountPath` | `saved-sync` | URL prefix in dev. |
| `virtualId` | `virtual:saved-sync` | Import id of `{ endpoint }`. |
| `folders` | `config` | Subfolders of `savedDir` that can be reached. |
| `namePattern` | `^[A-Za-z0-9_-]+\.json$` | Allowed file names (regular expression). |
| `protect` | `vite.json` | File names that are refused. |
| `maxBytes` | `262144` | Largest accepted body. |

**`sourceAppRoot`**: see the table in [`sourceAppRoot`](#sourceapproot-project-layout-for-vite), plus `pluginName` (`lingpus:source-app-root`) and `root` (`null`, detected).

---

## Helper library `source/tool/vite/lib`

Small functions with one job each (`source/core/lib` follows the same rule for the browser). They use Node APIs (`node:fs`, `node:path`), so they run at build time only.

| File | What it does |
| --- | --- |
| `directoryWalk.js` | Lists every file under a folder (iterative; returns `[]` if the folder does not exist). |
| `directoryScan.js` | Turns that list into records (`file`, `rel`, `name`, `dirs`, plus one field per level) filtered by an `accept` function and sorted by path. |
| `fileMatch.js` | Builds a checker that says whether a file name is allowed in a folder, by suffix or by extension. |
| `fileServe.js` | Dev middleware that serves only allowed files, with Range, ETag/304 and HEAD. |
| `fileEmit.js` | Emits the scanned files as build assets. |
| `fileWatch.js` | Watches paths and, after a debounce, runs a callback, invalidates virtual modules and sends a full reload. |
| `gitAttributesRead.js` | Reads the extensions from `*.<ext> <attribute>` lines of `.gitattributes`. |
| `virtualModuleCreate.js` | Creates the `resolveId` and `load` pair for a virtual module. |
| `pathNormalize.js` | Converts a path to forward slashes. |
| `projectRootFind.js` | Walks up from a folder to the nearest one that holds a marker file (`package.json`). |
| `pathContain.js` | Tells whether a file is inside a root folder. |
| `settingsMerge.js` | Deep-merges setting layers; arrays and values are replaced. |
| `requestBodyRead.js` | Reads a request body up to a size limit. |
| `fileWrite.js` | Writes a file through a temp file. |
| `savedServe.js` | Dev middleware that reads and writes the allowed `saved/` files. |

---

## Naming convention

File names are camelCase and read as **object + action**: the first words say what the file acts on (usually the folder or thing it works in), the last word is a verb that says what it does. The name of the exported function is the file name.

| Name | Reads as |
| --- | --- |
| `sourceAppRoot` | in `source/app`, set the root |
| `sourceModuleScan` | in `source/module`, scan |
| `contentScan` | in `content/`, scan |
| `savedSync` | for `saved/`, sync |
| `directoryWalk`, `directoryScan` | for a directory: walk, scan |
| `fileMatch`, `fileServe`, `fileEmit`, `fileWatch`, `fileWrite` | for files: match, serve, emit, watch, write |
| `settingsResolve`, `settingsMerge`, `settingsDiff` | for settings: resolve, merge, diff |
| `pathNormalize`, `pathContain` | for a path: normalize, contain check |
| `projectRootFind` | for the project root: find |
| `storageWrap`, `sessionKeep` | for storage: wrap; for the session: keep |
| `virtualModuleCreate`, `gitAttributesRead` | for that thing: create, read |
| `requestBodyRead`, `savedServe` | for a request body: read; for saved files: serve |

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
- In `source/core`: systems are default exports, helpers are named exports in `lib/`, helpers never import systems, and nothing in core touches THREE, the DOM tree, canvas or input.

---

## Git rules

- `.gitattributes`: `* text=auto eol=lf`. It also lists the asset extensions that `contentScan` accepts (audio, environment maps and textures, models).
- `.gitignore` excludes `node_modules`, `dist`, logs, `.env` and `.env.*` (except `.env.example`), `*.local`, editor files, and everything inside `saved/` and `content/userContent/` except `.gitkeep` files.

---

## Known limits

- **Dev only.** The project is run with `npm run dev` only. The `build` and `preview` scripts were removed because saving (`saved/config/*.json`, and later scenes) needs the dev server's endpoints. The build hooks inside the Vite plugins are unused.
- **Scans run at dev-server start.** New files in `content/` appear after a page reload (the plugin triggers a full reload).
- **`pack.json` is only partly validated**: `id` and the `packRefs` keys. Fields such as `name` and `version` are not checked.
- **Some files are ignored silently**: files in folders that are not in `folders`, and files loose in a pack folder.
- **Dev reload is a full page reload** when files are added or removed.
- **`thumbnails` accepts `ktx2` and `tga`** in addition to common image formats, as configured in `source/config/viteSettings.js`.
- **Settings and saves need the dev server**: `savedSync` is the only way the browser writes to `saved/`. Without it (not a supported mode) settings and the launch request fall back to defaults and `localStorage`.
- **`source/core` is tested headless only**: it has not been run in a browser or under Vite yet, and the repository has no test runner.
- **Services outlive deactivation**: a module's services stay until it is disposed, so their API must cope with the module being idle.
- **The application is not implemented**: there are no modules yet, `style.css` is empty and `ui-kit` is empty.

---

## License

MIT. See [LICENSE](LICENSE).

---

## Idea for later: target folder structure

> **Idea for later, not implemented.** This is the planned layout once the application modules are written. Items marked **(new)** do not exist yet. Today `source/module/` is flat (`source/module/<id>/`); this layout needs `sourceModuleScan` to scan two levels (`source/module/<group>/<id>/`) and `shared/` and `ui-kit/` to be added to the import rules in [Naming convention](#naming-convention).

```text
.
├── package.json                      # Project metadata, dependencies, and the single `dev` script.
├── package-lock.json                 # Locked dependency versions for identical installs.
├── vite.config.js                    # Registers the four Vite plugins, no logic.
├── README.md                         # Project documentation and architecture rules.
├── LICENSE                           # MIT license.
├── .editorconfig                     # Editor rules: UTF-8, LF, 2 spaces.
├── .gitattributes                    # Line endings and the allowed asset extensions.
├── .gitignore                        # Excludes node_modules, dist, saved/ and userContent/.
│
├── source/                           # All project code.
│   │
│   ├── app/                          # Browser entry shell (the Vite root).
│   │   ├── index.html                # HTML page that loads main.js.
│   │   ├── main.js                   # Hands the virtual modules to bootStart.
│   │   └── style.css                 # Global stylesheet of the app.
│   │
│   ├── config/                       # Default settings as plain data, no logic.
│   │   ├── projectSettings.js        # Values shared by all settings (project scope name).
│   │   ├── viteSettings.js           # Defaults of every Vite plugin.
│   │   └── coreSettings.js           # Defaults of every core system (modes, phases, loop).
│   │
│   ├── core/                         # Kernel: lifecycles only, no THREE, canvas or UI.
│   │   ├── bootStart.js              # Single entry: wires everything and starts the loop.
│   │   ├── moduleRun.js              # Runs module load, init, activate, update, dispose.
│   │   ├── modeSwitch.js             # Mode state machine with guards and transitions.
│   │   ├── loopRun.js                # The frame loop, phases and fixed steps.
│   │   ├── busCreate.js              # Event bus (on, once, off, emit).
│   │   ├── serviceRegister.js        # Lets modules provide and get services.
│   │   ├── scopeOpen.js              # Named lifetimes with automatic cleanup.
│   │   ├── sessionKeep.js            # Crash-safe session storage in localStorage.
│   │   ├── settingsResolve.js        # Merges defaults, saved core.json and code options.
│   │   ├── settingsBind.js           # Per-module settings: manifest, saved file, runtime.
│   │   ├── settingsSave.js           # Writes only changed settings to saved/config.
│   │   ├── logWrite.js               # Tagged logger with levels.
│   │   └── lib/                      # 25 single-purpose helpers for the kernel.
│   │
│   ├── shared/ (new)                 # Stateless helpers any browser code may import.
│   │   ├── math/                     # Pure math (clamp, lerp, angles).
│   │   ├── disposal/                 # Frees Three.js geometries, materials, textures.
│   │   └── naming/                   # Collision-free entity names (Name, Name.1).
│   │
│   ├── ui-kit/                       # Reusable UI widgets shared by all modules.
│   │   ├── widget/ (new)             # registerSetting widgets (vector3, number, list-menu...).
│   │   └── style/ (new)              # Token contract and default token values; widgets use only var(--token).
│   │
│   ├── module/                       # Features: <group>/<id>/ folders, auto-detected.
│   │   │                             # Every module folder = module.json + module.js + optional lib/.
│   │   ├── input/ (new)              # Group: user input.
│   │   │   └── keyboardMouse/        # Keys, mouse, pointer lock, rebindable actions.
│   │   ├── world/ (new)              # Group: scene data and spatial queries.
│   │   │   ├── scene/                # Scene graph, entities, selection data.
│   │   │   ├── spatial/              # BVH raycast and walk/drone collision.
│   │   │   └── sceneLoad/            # Loads and unloads .scene.json files.
│   │   ├── rendering/ (new)          # Group: drawing.
│   │   │   ├── pipeline/             # Renderer, render passes, batching.
│   │   │   ├── lighting/             # Light rig and time of day.
│   │   │   └── viewMode/             # Lit, Unlit, Wireframe, Collision views.
│   │   ├── camera/ (new)             # Group: cameras.
│   │   │   ├── core/                 # Camera rig, controller registry, state save/restore.
│   │   │   ├── walk/                 # First-person walking (player).
│   │   │   ├── drone/                # Drone flight (player).
│   │   │   └── surveyor/             # Orbit and fly camera (editor).
│   │   ├── menu/ (new)               # Group: menu mode screens.
│   │   │   ├── main/                 # Open scene, new scene, settings, close engine.
│   │   │   └── settings/             # Settings screen, keybinds, theme choice.
│   │   ├── player/ (new)             # Group: playing mode features.
│   │   │   ├── hud/                  # Crosshair and interact prompt.
│   │   │   ├── pause/                # Resume, open editor, quit to title.
│   │   │   └── interact/             # Look at an object, press a key, run an action.
│   │   ├── content/ (new)            # Group: content access.
│   │   │   ├── source/               # Engine read-only and user writable rules.
│   │   │   └── browser/              # Asset browser panel (editor).
│   │   ├── editor/ (new)             # Group: editing mode tools.
│   │   │   ├── shell/                # Editor layout, toolbar, play button.
│   │   │   ├── hierarchy/            # Scene outliner tree.
│   │   │   ├── inspector/            # Property panel including the Interaction section.
│   │   │   ├── tools/                # Select, place and transform gizmo.
│   │   │   └── save/                 # Save, Save As and the dirty flag.
│   │   └── ui/ (new)                 # Group: shared UI systems.
│   │       ├── theme/                # Owns token values: loads presets, applies them to :root, overrides ui-kit defaults.
│   │       └── pie/                  # Radial pie menu.
│   │
│   └── tool/                         # Node-only code, never imported by the browser.
│       └── vite/                     # Vite plugins and their settings resolver.
│           ├── sourceAppRoot.js      # Makes source/app the Vite root and sets the dev port.
│           ├── contentScan.js        # Scans content/ and builds the content manifest.
│           ├── sourceModuleScan.js   # Scans source/module for module.json (needs 2-level update).
│           ├── savedSync.js          # Dev endpoint to read and write saved/config.
│           ├── settingsResolve.js    # Merges defaults, saved vite.json and code options.
│           └── lib/                  # 15 single-purpose Node helpers.
│               ├── directoryScan.js      # Scans a directory for files.
│               ├── directoryWalk.js      # Lists every file under a folder.
│               ├── fileEmit.js           # Emits files as build assets.
│               ├── fileMatch.js          # Checks if a file name is allowed.
│               ├── fileServe.js          # Serves content files in dev.
│               ├── fileWatch.js          # Watches files and triggers reload.
│               ├── fileWrite.js          # Writes a file safely through a temp file.
│               ├── gitAttributesRead.js  # Reads allowed extensions from .gitattributes.
│               ├── pathContain.js        # Checks a path stays inside a folder.
│               ├── pathNormalize.js      # Normalizes file paths.
│               ├── projectRootFind.js    # Finds the project root.
│               ├── requestBodyRead.js    # Reads a request body with a size limit.
│               ├── savedServe.js         # Serves and writes saved/ files over HTTP.
│               ├── settingsMerge.js      # Deep-merges settings layers.
│               └── virtualModuleCreate.js # Creates a Vite virtual module.
│
├── content/                          # Game and user content scanned by contentScan.
│   ├── engineContent/                # Built-in content, tracked in git, read-only.
│   │   └── lingPusITS/               # The Lingpus ITS content pack.
│   │       ├── pack.json             # Pack id, name, default scene, thumbnail.
│   │       ├── scenes/               # .scene.json scene files.
│   │       ├── models/               # .glb and .gltf models with textures.
│   │       ├── prefabs/              # Reusable .prefab.json groups.
│   │       ├── environments/         # HDR or EXR sky and lighting maps.
│   │       ├── audio/                # Sound files.
│   │       └── thumbnails/           # Scene preview images.
│   └── userContent/                  # Player-created content, git-ignored, writable.
│
└── saved/                            # Per-user data written at runtime, git-ignored.
    ├── config/                       # Changed settings per system or module (.json).
    ├── logs/                         # Log output.
    ├── autosaves/                    # Automatic scene backups.
    └── screenshots/                  # Captured screenshots.
```

Design notes for this layout:

- **Groups.** `source/module/<group>/<id>/`: the module id is the folder name and must be unique across groups. Adding a feature means dropping in a folder with `module.json`; no list is edited.
- **`shared/` vs `tool/`.** `shared/` holds browser helpers; `tool/` holds Node build-time code only. Neither imports the other.
- **Theme.** `ui-kit` widgets use only `var(--token)`. `module/ui/theme` owns the token values and overrides the `ui-kit` defaults at runtime. `ui-kit` never imports the theme module, and the theme module never imports widgets.
- **Modules** talk to each other only through services, the bus and `parts`, never by importing another module's files.
