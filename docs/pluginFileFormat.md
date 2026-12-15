# Plugin File Format

[← Back to README](../README.md)

A plugin is one `.js` file in `source/module/<feature>/<kind>/`. It exports only the names below. All are optional.

| Export | Kind | Meaning |
| :--- | :--- | :--- |
| `appModes` | meta | App modes the plugin runs in. Omitted = host's `appModes`. |
| `index` | meta | Order inside the host (low first, then id). Default 0. |
| `activate(ctx, api)` | hook | Start. The return value is what the host defines ([contracts](pluginContracts.md)). |
| `update(ctx, frame)` | hook | Every frame. |
| `deactivate(ctx)` | hook | Stop. Usually not needed: the scope cleans up. |
| `serializeState` / `restoreState` | hook | Keep own data between visits (the host decides when, e.g. camera). |

## Rules

- `appModes` and `index` must be **literals on their own line starting with `export const`**. The scanner reads the file text, not the module.
- A host `module.js` (default export) is different: `init(ctx)`, `activate(ctx)`, `update(frame)`, `deactivate(ctx)`, `dispose()`.

## Error isolation

| Event | Result |
| :--- | :--- |
| `activate` throws | Plugin is `failed` |
| 3 `update` errors in a row | Plugin is `failed` |
| Any other role throws | Logged only |

A failed plugin never stops the app. The console prints why.

## The `frame` object

One reused object. Do not keep a reference to it.

`frame, mode, dt, rawDt, elapsed, gameDt, gameElapsed, steps, stepDt, alpha`

Use `gameDt` for movement.
