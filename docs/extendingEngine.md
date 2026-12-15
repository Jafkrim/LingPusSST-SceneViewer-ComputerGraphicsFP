# Extending the Engine

How to add features, plugins, and file types without editing existing code.

The design follows the graphics pipeline: fixed stages are provided by the engine, programmable stages are written by whoever adds a feature.

## Fixed vs Programmable

| | Fixed pipeline (engine provides, nobody edits to add a feature) | Programmable pipeline (team writes) |
| :--- | :--- | :--- |
| Kernel | `source/core`: modes, 4 frame phases, module and plugin lifecycles with error isolation, bus, services, scopes, settings and session storage | - |
| Hosts | `module.js` of each feature: defines the contract (what a plugin receives and returns). A host never lists its plugins. | - |
| UI | ui-kit tokens, panels, sections, field widgets | A new widget file, only if a field type is missing |
| Scanners | `source/tool/vite`: find content, settings, modules, and plugins by folder and file name | - |
| Settings screen | Built from `ui` descriptions | `export const ui` in a settings file |
| Features | - | **Plugin file** (named exports, all optional) and **settings file** (defaults and optional `ui`) |

## What Can Be Added

| What | Where | Needs |
| :--- | :--- | :--- |
| Camera mode (walk, fly, drone) | `module/camera/mode/` | plugin + settings |
| Input device | `module/input/device/` | plugin + settings |
| Asset type builder (`box`, `shape`, `light`, `model`, `prefab`) | `module/world/entity/` | plugin + settings |
| Collider kind (`mesh`, `bounds`, `none`) | `module/world/collider/` | plugin + settings |
| World system (`sceneLoad`, `sceneSerialize`, `spatial`) | `module/world/system/` | plugin + settings |
| Environment feature (`sky`, `lighting`, `ground`, `landmarks`, `hdri`, `viewportGuides`) | `module/world/environment/` | plugin + settings |
| Rendering style (`pr` now, toon later) | `module/rendering/style/` | plugin + settings |
| Viewport view mode (`lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`) | `module/rendering/viewMode/` | plugin + settings |
| Screen effect over the frame (`bloomGrade`, `selectionOutline`, `transformGizmo`) | `module/rendering/postProcess/` | plugin + settings |
| Theme preset (dark, light) | `module/theme/preset/` | plugin + settings (tokens are the settings) |
| Menu screen | `module/menu/screen/` | plugin + settings |
| Content source | `module/content/source/` | plugin + settings |
| Interaction action (`info`, `teleport`, `toggleLight`, `toggleVisibility`) | `module/interaction/action/` | plugin + settings |
| HUD element (`crosshair`, `interactPrompt`, `compass`, `controlsHint`) | `module/hud/element/` | plugin + settings |
| Popup item (`confirm`, `infoCard`, `pieMenu`, `settingsModal`) | `module/popup/item/` | plugin + settings |
| Editor tool, panel, inspector section, command | `module/editor/{tool,panel,inspectorSection,command}/` | plugin + settings |
| New field type for the settings screen | `ui-kit/widget/<type>Create.js` | one widget file |
| New asset file type | `.gitattributes` and `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`) | one line each |
| Scene, model, texture, sound | `content/<source>/<pack>/<folder>/` | the file (and `pack.json` for a new pack) |
| Whole new feature | `module/<feature>/` | `module.json` + `module.js` (+ plugin folders) |

## Add a Plugin

1. **Classify.** Pick the feature and kind from [What Can Be Added](#what-can-be-added). A free camera is `camera/mode`. Create a new feature only when none fits.
2. **Create the plugin file** `source/module/<feature>/<kind>/<file>.js`. The letters-only name is the id. Follow the [Plugin Contract](pluginContract.md). `appModes` and `index` are literals.
3. **Create the settings file** `source/config/module/<feature>/<kind>/<file>Settings.js`. Put all defaults there, and add `ui` for user-changeable keys. See [Configuration](configuration.md).
4. **UI** only from ui-kit. **Helpers** in `<feature>/lib/`. See [Import Rules](importRules.md#engine-rules).
5. **Run `npm run check`.** It must print `0 errors, 0 warnings`.
6. **Run `npm run dev`.** The new file reloads the page and the startup table lists the plugin. `lingpus.plugins.status()` in the console must show `active`. `failed` means the console already printed why.
7. **Commit** the plugin and its settings together. No host, list, or manifest is edited.

### Example

A hypothetical `hud/element/crosshair`:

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

1. Create `source/module/<feature>/module.json` (keys in [Runtime API](runtimeApi.md#modulejson-keys)), `module.js` (host), and `lib/`.
2. Create `source/config/module/<feature>/<feature>Settings.js` (and `ui`). Put any layer selector in a setting `mount`. The element must exist in `source/app/index.html`.
3. Write the host `module.js` default export:
   - `init(ctx)` provides services with `ctx.service.provide`.
   - `activate(ctx)` starts plugins with `pluginTrack(ctx, '<kind>', { api, pick })` from `source/shared/plugin/pluginTrack.js`.
   - `update(frame)`, `deactivate`, and `dispose` as needed.
4. State the contract (what a plugin receives and returns) in the header comment of `module.js`, like every existing host.
5. Declare the kinds the host reads as literals (`pluginTrack(ctx, 'kind')` or `ctx.plugins('kind')`) or in a setting `kinds`. The checker reads them to find unread folders.
6. Add `<kind>/` folders with `.gitkeep` until they hold a plugin.
7. Document the feature: add a row to [What Can Be Added](#what-can-be-added) and a row to the [host contracts](pluginContract.md#host-contracts).

## Add Content

Scenes, models, textures, and sounds are content, not code. See [Content Packs](contentPacks.md).
