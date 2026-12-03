# LingPusSST Scene Viewer

A Three.js scene player and editor for the Informatics Engineering 2026 Computer Graphics C final project.

## Current state

This repository is the **project scaffold plus build tooling**. The application itself is not written yet.

| Area | State |
| --- | --- |
| `source/app/index.html` | Present. Title `LingPusSST's Scene Viewer`, links `./style.css`, loads `./main.js` as a module. |
| `source/app/main.js`, `source/app/style.css` | Empty files. |
| `source/config/`, `source/core/`, `source/module/`, `source/ui-kit/` | Empty (only `.gitkeep`). |
| `tool/vite/` | Complete: two Vite plugins, a settings resolver and 11 helpers. |
| `content/engineContent/lingPusITS/` | One pack with `pack.json` and empty asset folders. |

Because the pack's scene and thumbnail files do not exist yet, the dev server prints two warnings (see [Warnings](#warnings)).

---

## Table of contents

1. [Requirements and commands](#requirements-and-commands)
2. [Project layout](#project-layout)
3. [How the tooling fits together](#how-the-tooling-fits-together)
4. [`contentScan`: content packs](#contentscan-content-packs)
5. [`sourceAppRoot`: project layout for Vite](#sourceapproot-project-layout-for-vite)
6. [Settings and local overrides](#settings-and-local-overrides)
7. [Helper library `tool/vite/lib`](#helper-library-toolvitelib)
8. [Naming convention](#naming-convention)
9. [Code style used in this repo](#code-style-used-in-this-repo)
10. [Git rules](#git-rules)
11. [Known limits](#known-limits)

---

## Requirements and commands

- Node.js `>=22.12.0` (from `package.json` `engines`)
- npm

```bash
npm install
npm run dev        # Vite dev server on port 12169
npm run build      # vite build, output in dist/
npm run preview    # vite preview, same port 12169 (run build first)
```

Dependencies: `three ^0.187.0`, `three-mesh-bvh ^0.10.0`. Dev dependency: `vite ^8.3.8`. The package is `"type": "module"`, `private`, MIT licensed.

`dev` and `preview` both run on port **12169** with `strictPort: true`: if the port is busy, Vite stops instead of choosing another. Change it in [Settings and local overrides](#settings-and-local-overrides).

---

## Project layout

```text
.
├── vite.config.js              Registers the two plugins. No logic.
├── package.json
├── .editorconfig               UTF-8, LF, 2 spaces, final newline
├── .gitattributes              LF endings + the list of allowed asset extensions
├── .gitignore
├── LICENSE                     MIT, (c) 2026 LingPusSST
│
├── tool/vite/                  Build-time code (Node). Not part of the browser app.
│   ├── viteSettings.js             Default settings of every plugin
│   ├── settingsResolve.js          defaults + saved/config/vite.json + options
│   ├── sourceAppRoot.js            Plugin
│   ├── contentScan.js              Plugin
│   └── lib/                        11 single-purpose helpers
│
├── source/                     Application code (browser)
│   ├── app/                        index.html, main.js, style.css  (Vite root)
│   ├── config/                     empty
│   ├── core/                       empty
│   ├── module/                     empty
│   └── ui-kit/                     empty
│
├── content/                    Scanned by contentScan
│   ├── engineContent/              tracked in git
│   │   └── lingPusITS/                 pack.json + audio, environments, models,
│   │                                   prefabs, scenes, thumbnails (all empty)
│   └── userContent/                ignored by git (only .gitkeep tracked)
│
└── saved/                      Per-user data, ignored by git (only .gitkeep tracked)
    ├── autosaves/
    ├── config/                     optional vite.json (see Settings)
    ├── logs/
    └── screenshots/
```

---

## How the tooling fits together

`vite.config.js` registers, in this order:

```js
plugins: [contentScan(), sourceAppRoot()]
```

| Plugin | Job |
| --- | --- |
| `contentScan` | Scans `content/`, serves it in dev, copies it into the build, exposes `virtual:content-manifest`. |
| `sourceAppRoot` | Makes `source/app/` the Vite root and sets build output, env folder and dev server port. |

Every plugin calls `settingsResolve(name, options)` to get its settings, and every plugin is a thin wiring layer over helpers in `tool/vite/lib`.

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

Content is organised as `content/<source>/<pack>/<folder>/...`. These three levels are fixed in `contentScan.js` (`source`, `pack`, `folder`).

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
- The allowed folders and extensions come from `contentScan.folders` in `viteSettings.js`.

### Which files are accepted

A file in a known folder is accepted when either rule of that folder matches:

- **`suffix`**: the file name ends with one of the suffixes, case-insensitive (`scenes` → `.scene.json`, `prefabs` → `.prefab.json`).
- **`ext`**: the extension is in the folder's list **and** is listed in `.gitattributes`. `ext: '*'` (used by `models`) accepts any extension listed in `.gitattributes`.

An extension counts as "listed in `.gitattributes`" when a line has the form `*.<ext> <attribute>`. Today that is: `m4a mp3 ogg wav exr hdr jpg jpeg ktx2 png tga webp bin glb gltf`. So `models/` accepts `.glb`, `.gltf` and `.bin`, and also every other extension in that list, because `*` means "any listed".

If `.gitattributes` is missing, nothing listed under `ext` rules is accepted.

To support a new asset type:

1. Add a line such as `*.<ext> binary` to `.gitattributes`.
2. Add the extension to the right folder rule in `viteSettings.js`.
3. Add its MIME type to `mime` in `viteSettings.js`. Unknown extensions are served as `application/octet-stream`.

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

It also sets `server.fs.allow` to the project root, so files outside `source/app` (for example `content`) can be served by the dev server. Paths are resolved against `root` (the project root).

---

## Settings and local overrides

Every plugin reads its settings from `tool/vite/viteSettings.js`, which is organised by plugin name (`contentScan`, `sourceAppRoot`) plus `userSettings`. A shared `scope` (`lingpus`) builds the plugin names, for example `lingpus:content`.

`settingsResolve` merges three layers; later ones win:

1. Defaults in `viteSettings.js`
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

**`contentScan`**

| Option | Default | Meaning |
| --- | --- | --- |
| `pluginName` | `lingpus:content` | Vite plugin name and log tag. |
| `root` | project root | Base for the paths below. |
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

**`sourceAppRoot`**: see the table in [`sourceAppRoot`](#sourceapproot-project-layout-for-vite), plus `pluginName` (`lingpus:source-app-root`) and `root`.

---

## Helper library `tool/vite/lib`

Small functions with one job each. They use Node APIs (`node:fs`, `node:path`), so they run at build time only.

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
| `pathPosix.js` | Converts a path to forward slashes. |
| `pathContain.js` | Tells whether a file is inside a root folder. |
| `settingsMerge.js` | Deep-merges setting layers; arrays and values are replaced. |

---

## Naming convention

File names are camelCase and read as **context + action**: the first word says where it acts, the last says what it does.

| Name | Reads as |
| --- | --- |
| `sourceAppRoot` | in the source app, set the root |
| `contentScan` | in `content/`, scan |
| `directoryWalk`, `directoryScan` | for a directory: walk, scan |
| `fileMatch`, `fileServe`, `fileEmit`, `fileWatch` | for files: match, serve, emit, watch |
| `settingsResolve`, `settingsMerge` | for settings: resolve, merge |
| `virtualModuleCreate`, `gitAttributesRead` | for that thing: create, read |
| `pathPosix`, `pathContain` | for a path: posix form, contain check |

Content files use suffixes: `.scene.json`, `.prefab.json`. Vite plugin names use `lingpus:<kebab-name>`.

---

## Code style used in this repo

- `.editorconfig`: UTF-8, **LF** line endings, final newline, no trailing whitespace (except in `*.md`), 2-space indent.
- Imports: named imports first, then default imports, each group alphabetical; `from` is aligned within a file.
- Settings, folder names, ports, extensions and ids live in `viteSettings.js`, not inside functions.
- Plugins only wire Vite hooks together. Reusable logic lives in `tool/vite/lib`.
- `tool/` (Node, build time) and `source/` (browser) do not import from each other.

---

## Git rules

- `.gitattributes`: `* text=auto eol=lf`. It also lists the asset extensions that `contentScan` accepts (audio, environment maps and textures, models).
- `.gitignore` excludes `node_modules`, `dist`, logs, `.env` and `.env.*` (except `.env.example`), `*.local`, editor files, and everything inside `saved/` and `content/userContent/` except `.gitkeep` files.

---

## Known limits

- **Scans run at dev-server start and build.** The manifest is fixed for a production build, so content created at runtime is not discovered.
- **`userContent` is copied into `dist`** together with `engineContent`.
- **`pack.json` is only partly validated**: `id` and the `packRefs` keys. Fields such as `name` and `version` are not checked.
- **Some files are ignored silently**: files in folders that are not in `folders`, and files loose in a pack folder.
- **Dev reload is a full page reload** when files are added or removed.
- **`thumbnails` accepts `ktx2` and `tga`** in addition to common image formats, as configured in `viteSettings.js`.
- **The application is not implemented**: `main.js` and `style.css` are empty and the `config`, `core`, `module` and `ui-kit` folders are empty.

---

## License

MIT. See [LICENSE](LICENSE).
