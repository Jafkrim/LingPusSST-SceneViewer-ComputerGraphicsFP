# Extending the Engine

Design comes from the graphics pipeline: fixed stages are provided by the engine, programmable stages are written by whoever adds a feature.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## Fixed vs Programmable

| | Fixed pipeline (engine provides, nobody edits to add a feature) | Programmable pipeline (team writes) |
| :--- | :--- | :--- |
| Kernel | `source/core`: modes, 4 frame phases, module/plugin lifecycles with error isolation, bus, services, scopes, settings + session storage | - |
| Hosts | `module.js` of each feature: defines the contract (what a plugin receives and returns). A host never lists its plugins. | - |
| UI | ui-kit tokens, panels, sections, field widgets | A new widget file only if a field type is missing |
| Scanners | `source/tool/vite`: find content, settings, modules, plugins by folder and file name | - |
| Settings screen | Built from `ui` descriptions | `export const ui` in a settings file |
| Features | - | **Plugin file** (named exports, all optional) + **settings file** (defaults + optional `ui`) |

- Plugin id = `<host>.<file>`.
- Plugin app modes come from its own `appModes`, never from its folder. One `camera/mode/walk.js` serves player and editor, no duplicate folder.

## What Can Be Added

| What | Where | Needs |
| :--- | :--- | :--- |
| Camera mode (walk, fly, drone...) | `module/camera/mode/` | plugin + settings |
| Input device | `module/input/device/` | plugin + settings |
| Asset type builder (`box`, `shape`, `light`, `model`, `prefab`) | `module/world/entity/` | plugin + settings |
| Collider kind (`mesh`, `bounds`, `none`) | `module/world/collider/` | plugin + settings |
| World system (`sceneLoad`, `sceneSerialize`, `spatial`) | `module/world/system/` | plugin + settings |
| Environment feature (`sky`, `lighting`, `fog`, `globalIllumination`, `hdri`, `viewportGuides`...) | `module/world/environment/` | plugin + settings |
| Rendering style (`pr` now, toon later) | `module/rendering/style/` | plugin + settings |
| Viewport view mode (`lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`) | `module/rendering/viewMode/` | plugin + settings |
| Screen effect over the frame (`ssr`, `bloomGrade`, `selectionOutline`, `transformGizmo`...) | `module/rendering/postProcess/` | plugin + settings |
| Theme preset (dark, light...) | `module/theme/preset/` | plugin + settings (tokens are the settings) |
| Menu screen | `module/menu/screen/` | plugin + settings |
| Content source | `module/content/source/` | plugin + settings |
| Interaction action (`info`, `teleport`, `toggleLight`, `toggleVisibility`...) | `module/interaction/action/` | plugin + settings |
| HUD element (`crosshair`, `interactPrompt`, `compass`, `controlsHint`...) | `module/hud/element/` | plugin + settings |
| Popup item (`confirm`, `infoCard`, `pieMenu`, `settingsModal`) | `module/popup/item/` | plugin + settings |
| Editor tool / panel / inspector section / command | `module/editor/{tool,panel,inspectorSection,command}/` | plugin + settings |
| New field type for settings screen | `ui-kit/widget/<type>Create.js` | one widget file |
| New asset file type | `.gitattributes` + `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`) | one line each |
| Scene, model, texture, sound | `content/<source>/<pack>/<folder>/` | the file (+ `pack.json` for a new pack) |
| Whole new feature | `module/<feature>/` | `module.json` + `module.js` (+ plugin folders) |

`rendering/pass` is reserved: the host does not read it yet, so `npm run check` warns about files there.

## Adapt to the Engine Rules

1. **Settings, not literals.** Every number, name, color, key, selector goes in the settings file, read with `ctx.settings.get(name)`.
2. **No manual cleanup.** Register in `activate` with `ctx.on`, `ctx.scope.add`, `ctx.settings.onChange`. The kernel cleans at `deactivate`.
3. **Literal metadata.** `appModes` and `index`: literal, own line, `export const`.
4. **Own imports only.** Own feature `lib/`, `source/shared/`, `source/ui-kit/`, packages (`three`). Never another feature, never `core`.
5. **Other features via** `ctx.service.get/require`, bus, parts.
6. **UI from ui-kit only.** Build with `panelCreate`, `sectionCreate`, `buttonCreate`, `sliderCreate`, ... Color only by `var(--token)`. No own markup styles or colors. Missing widget -> add `ui-kit/widget/<type>Create.js` exporting `fieldType` and `<type>Create(options)` (optional `fieldNeeds`).
7. **Private helpers** go in the same feature's `lib/` (one purpose per file).
8. **Disable** a plugin or module by prefixing its file/folder name with `.`.

## Add a Plugin Step by Step

1. **Classify.** Pick feature + kind from [What Can Be Added](#what-can-be-added) (free camera = `camera/mode`). Create a new feature only when none fits.
2. **Plugin file:** `source/module/<feature>/<kind>/<file>.js`. Letters-only name = id. Follow the [plugin contract](pluginReference.md#plugin-contract-per-host). `appModes` + `index` literals.
3. **Settings file:** `source/config/module/<feature>/<kind>/<file>Settings.js`. All defaults + `ui` for user-changeable ones.
4. **UI** only from ui-kit. **Helpers** in `<feature>/lib/`.
5. **`npm run check`** -> must print `0 errors, 0 warnings`. Catches: wrong import, misspelled kind folder (`kind-unread`), `appModes` the host never runs in (`plugin-never-runs`, `plugin-mode-unused`), unknown mode name (`unknown-mode`), settings without owner (`settings-no-module`).
6. **`npm run dev`.** New file reloads the page, the startup table lists the plugin. Console `lingpus.plugins.status()` must show `active`. `failed` = console already printed why.
7. **Commit** plugin + settings together. No host, list or manifest edited.

Example (hypothetical `hud/element/crosshair`):

```js
// source/module/hud/element/crosshair.js
export const appModes = ['playing'];   // literal, own line
export const activate = (ctx) => ({ build: () => { /* element from ui-kit, size = ctx.settings.get('size') */ } });
```

```js
// source/config/module/hud/element/crosshairSettings.js
export default { size: 16 };
export const ui = { size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 } };
```

## Add a Whole New Feature

1. Create `source/module/<feature>/module.json` (keys above), `module.js` (host), `lib/`.
2. Create `source/config/module/<feature>/<feature>Settings.js` (+ `ui`). Put any layer selector in a setting `mount`; the element must exist in `source/app/index.html`.
3. Host `module.js` default export: `init(ctx)` provides services (`ctx.service.provide`), `activate(ctx)` starts plugins with `pluginTrack(ctx, '<kind>', { api, pick })` from `source/shared/plugin/pluginTrack.js`, `update(frame)`, `deactivate`, `dispose`.
4. State the contract (what plugin receives and returns) in the header comment of `module.js`, like every existing host.
5. Declare kinds the host reads as literals (`pluginTrack(ctx, 'kind')` or `ctx.plugins('kind')`) or in a setting `kinds`: the checker reads them to find unread folders.
6. Add `<kind>/` folders with `.gitkeep` until they hold a plugin.
7. Document the feature: add a row to [What Can Be Added](#what-can-be-added) in this file and a row to [Plugin Contract per Host](pluginReference.md#plugin-contract-per-host).

---

Previous: [Project Structure](projectStructure.md) | Next: [Plugin Reference](pluginReference.md) | [Documentation index](../README.md#documentation)
