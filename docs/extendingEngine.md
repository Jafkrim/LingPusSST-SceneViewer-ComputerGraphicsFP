# Extending the Engine

[← Back to README](../README.md)

The design follows the graphics pipeline: fixed stages are provided by the engine, programmable stages are written by whoever adds a feature.

## Fixed vs programmable

| | Fixed pipeline (engine provides, nobody edits to add a feature) | Programmable pipeline (team writes) |
| :--- | :--- | :--- |
| Kernel | `source/core`: modes, 4 frame phases, module/plugin lifecycles with error isolation, bus, services, scopes, settings + session storage | - |
| Hosts | `module.js` of each feature: defines the contract (what a plugin receives and returns). A host never lists its plugins. | - |
| UI | ui-kit tokens, panels, sections, field widgets | A new widget file only if a field type is missing |
| Scanners | `source/tool/vite`: find content, settings, modules, plugins by folder and file name | - |
| Settings screen | Built from `ui` descriptions | `export const ui` in a settings file |
| Features | - | **Plugin file** (named exports, all optional) + **settings file** (defaults + optional `ui`) |

- Plugin id = `<host>.<file>`.
- Plugin app modes come from its own `appModes`, never from its folder. One `camera/mode/walk.js` serves player and editor, with no duplicate folder.

## What can be added

| What | Where | Needs |
| :--- | :--- | :--- |
| Camera mode (walk, fly, drone...) | `module/camera/mode/` | plugin + settings |
| Input device | `module/input/device/` | plugin + settings |
| Asset type builder (box now; glb, prefab later) | `module/world/entity/` | plugin + settings |
| Collider kind (mesh, bounds, none) | `module/world/collider/` | plugin + settings |
| World system (scene load, serialize, spatial) | `module/world/system/` | plugin + settings |
| Environment feature (sky, lighting, ground, fog...) | `module/world/environment/` | plugin + settings |
| Rendering style (pr now, toon later) | `module/rendering/style/` | plugin + settings |
| Screen effect over the frame | `module/rendering/postProcess/` | plugin + settings |
| Theme preset (dark, light...) | `module/theme/preset/` | plugin + settings (tokens are the settings) |
| Menu screen | `module/menu/screen/` | plugin + settings |
| Content source | `module/content/source/` | plugin + settings |
| Interaction action (info, toggle, teleport, sound) | `module/interaction/action/` | plugin + settings |
| HUD element (crosshair, prompt) | `module/hud/element/` | plugin + settings |
| Popup item (confirm, notice, pie menu) | `module/popup/item/` | plugin + settings |
| Editor tool / panel / inspector section / command | `module/editor/{tool,panel,inspectorSection,command}/` | plugin + settings |
| New field type for the settings screen | `ui-kit/widget/<type>Create.js` | one widget file |
| New asset file type | `.gitattributes` + `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`) | one line each |
| Scene, model, texture, sound | `content/<source>/<pack>/<folder>/` | the file (+ `pack.json` for a new pack) |
| Whole new feature | `module/<feature>/` | `module.json` + `module.js` (+ plugin folders) |

`rendering/pass` and `rendering/viewMode` are reserved: the host does not read them yet, so `npm run check` warns about files there.

## Adapt to the engine rules

1. **Settings, not literals.** Every number, name, color, key and selector goes in the settings file, read with `ctx.settings.get(name)`.
2. **No manual cleanup.** Register in `activate` with `ctx.on`, `ctx.scope.add`, `ctx.settings.onChange`. The kernel cleans at `deactivate`.
3. **Literal metadata.** `appModes` and `index`: literal, own line, `export const`.
4. **Own imports only.** Own feature `lib/`, `source/shared/`, `source/ui-kit/`, packages (`three`). Never another feature, never `core`.
5. **Other features via** `ctx.service.get/require`, bus, parts.
6. **UI from ui-kit only.** Build with `panelCreate`, `sectionCreate`, `buttonCreate`, `sliderCreate`, ... Color only by `var(--token)`. No own markup styles or colors. Missing widget → add `ui-kit/widget/<type>Create.js` exporting `fieldType` and `<type>Create(options)` (optional `fieldNeeds`).
7. **Private helpers** go in the same feature's `lib/` (one purpose per file).
8. **Disable** a plugin or module by prefixing its file or folder name with `.`.

## Next

- Step-by-step: [Adding Features](addingFeatures.md)
- Contracts: [Plugin Contracts](pluginContracts.md)
