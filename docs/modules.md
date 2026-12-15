# Modules

[← Back to README](../README.md)

Wiring comes from each `source/module/<feature>/module.json`. An empty value means default (`appModes`: every mode, `index`: 0).

| Module | appModes | phase | index | requires |
| :--- | :--- | :--- | ---: | :--- |
| `content` | all | simulate | -100 | - |
| `theme` | all | ui | -100 | - |
| `input` | all | input | 0 | - |
| `popup` | all | ui | 100 | theme |
| `menu` | menu, paused | ui | 0 | theme |
| `world` | playing, paused, editing | simulate | 0 | content |
| `camera` | playing, paused, editing | simulate | 10 | input, world |
| `interaction` | playing | simulate | 20 | input, world, camera |
| `rendering` | playing, paused, editing | render | 0 | world, camera |
| `hud` | playing | ui | 0 | theme |
| `editor` | editing | ui | 0 | input, content, theme, world, camera, rendering |

## Ordering

Modules are ordered by phase, then `index`, then id. A module whose `requires` are not active in the current mode is skipped with a message.

## Feature summary

| Feature | Job | Plugin kinds |
| :--- | :--- | :--- |
| `input` | Keyboard, mouse, keybinds, pointer lock | `device/` |
| `camera` | Camera ownership, pose saving, walk, surveyor | `mode/` |
| `world` | Loaded scene, entities, collision, environment | `entity/` `collider/` `system/` `environment/` |
| `rendering` | Renderer and look of the frame | `style/` `postProcess/` (`pass/` `viewMode/` reserved) |
| `content` | Where scenes come from (engine, user) | `source/` |
| `theme` | Colors and UI scale as CSS variables | `preset/` |
| `menu` | Full-screen menu screens | `screen/` |
| `interaction` | Look at an object, press a key, something happens | `action/` |
| `hud` | Always-on-screen info, not clickable | `element/` |
| `popup` | Appears on demand, goes away | `item/` |
| `editor` | Everything for editing a scene | `tool/` `panel/` `inspectorSection/` `command/` |

See [`module.json` keys](featureCommunication.md#modulejson-keys) for the full key list.
