# Configuration

How settings are defined, exposed to users, saved, and read. The engine contains no hardcoded content: every default is a settings file.

## Principles

- Every number, name, color, key, and selector is defined in a `*Settings.js` file.
- Code reads values with `ctx.settings.get(name)`. Reading an unknown name throws.
- User changes are stored as a diff against defaults in `saved/config/`.
- The settings screen is generated from `ui` descriptions. A new setting appears with no screen edit.

## Settings File Location

| Owner | Path |
| :--- | :--- |
| Host | `source/config/module/<feature>/<feature>Settings.js` |
| Plugin | `source/config/module/<feature>/<kind>/<file>Settings.js` |
| Kernel | `source/config/coreSettings.js` |
| Vite plugins | `source/config/viteSettings.js` |
| Check tool | `source/config/checkSettings.js` |
| Shared values | `source/config/projectSettings.js` |

Rules:

- A host settings file name must be exactly `<host>Settings.js`.
- A settings file without a matching host or plugin gives the warning `settings-no-module`.

## Settings File Format

```js
// <comment each key: what it is, unit, allowed values>
export default { size: 16 };                       // all defaults, plain data, no imports of logic
export const ui = {                                // optional: shows the key on the settings screen
  size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 },
};
```

| Export | Required | Meaning |
| :--- | :--- | :--- |
| `default` | Yes | Plain-data defaults. No logic imports. |
| `ui` | No | Describes which keys appear on the settings screen and how. |

## `ui` Field Types

| `type` | Required options | Optional options |
| :--- | :--- | :--- |
| `slider` | `min`, `max` | `step` |
| `number` | none enforced | `min`, `max`, `step` |
| `checkbox` | - | - |
| `dropdown` | `options` | - |
| `readonly` | - | - |
| `color` | - | - |
| `keymap` | - | - |

- `type` is required. `label` is the text shown.
- Keys without a `ui` entry are not shown.
- A missing option or an unknown type is reported at the settings screen (`fieldProblem`).
- A new field type is added as one widget file: `source/ui-kit/widget/<type>Create.js`. See [Extending the Engine](extendingEngine.md#what-can-be-added).

## Saved Data

| What | Where | Content |
| :--- | :--- | :--- |
| Changed settings | `saved/config/` | Only the difference from defaults |
| Module memory between visits | `saved/session/` | For example the camera pose per scene: `<pack>/<scene>/camera.json` (pack and scene names are lower-cased) |

- Saved keys use the same names as the settings file: `saved/config/<host>.json` or `saved/config/<host>/<file>.json`.
- An unknown saved key throws `[settings] unknown setting`.
- Writing an empty diff deletes the file. See [Vite Tooling](viteTooling.md#guards) for write limits.
- `saved/` is git-ignored. Only `.gitkeep` files are tracked.

## Live Changes

| Case | Behavior |
| :--- | :--- |
| Any plugin | `ctx.settings.onChange(fn)` reacts to changes. The subscription is cleaned at deactivate. |
| `world` host | When a plugin setting changes, that plugin restarts (joined after `restartDelay` ms) together with the plugins listed in `restartAlso`. Plugins listed in `inPlace` are left running. |

## Related

- Runtime access to settings: [Runtime API](runtimeApi.md#ctx-api)
- Theme tokens are settings of `theme/preset` plugins: [Plugin Contract](pluginContract.md#host-contracts)
