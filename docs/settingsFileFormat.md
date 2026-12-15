# Settings File Format

[← Back to README](../README.md)

## Location

| Owner | Path |
| :--- | :--- |
| Host | `source/config/module/<feature>/<feature>Settings.js` |
| Plugin | `source/config/module/<feature>/<kind>/<file>Settings.js` |

## Shape

```js
// <comment each key: what it is, unit, allowed values>
export default { size: 16 };                       // all defaults, plain data, no imports of logic
export const ui = {                                // optional: shows the key on the settings screen
  size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 },
};
```

## `ui` types

| `ui` type | Required options |
| :--- | :--- |
| `slider` | `min`, `max` (`step` optional) |
| `number` | none enforced (`min`, `max`, `step` optional) |
| `checkbox` | - |
| `dropdown` | `options` |
| `readonly` | - |
| `color` | - |
| `keymap` | - |

- `type` is required. `label` is the text shown.
- Keys without a `ui` entry are not shown.
- A missing option or unknown type is reported at the settings screen (`fieldProblem`).

## Naming and ownership

- The host file name must be exactly `<host>Settings.js`.
- A settings file without a matching host or plugin gives the warning `settings-no-module`.

## Saved overrides

- User changes use the same key names: `saved/config/<host>.json` or `<host>/<file>.json`.
- An unknown key throws `[settings] unknown setting`.
- See [Saved Data](savedData.md).

## Restart behavior (world host)

When a plugin's setting changes, that plugin restarts (joined after `restartDelay` ms) together with those listed in `restartAlso`. Plugins in `inPlace` are left running.

## Adding a new field type

Add `ui-kit/widget/<type>Create.js` exporting `fieldType` and `<type>Create(options)` (optional `fieldNeeds`). See [Extending the Engine](extendingEngine.md#adapt-to-the-engine-rules).
