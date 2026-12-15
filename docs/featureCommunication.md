# Feature Communication

[← Back to README](../README.md)

Never import another feature's file. Use one of these three ways.

| Way | Use for | Example |
| :--- | :--- | :--- |
| Service | Ask a feature something | `ctx.service.require('spatial').groundAt(...)` |
| Bus event | Tell everyone something happened | `ctx.on('input:click', ...)`, `ctx.emit(...)` |
| Part | Add items into another module's list | `module.json`: `parts` (declare a named list) / `contributes` (add to someone's list), read by `ctx.part(name)` |

## Parts

- An item without its own `appModes` follows its module's `appModes`.
- Contributing to an undeclared part, or declaring one name twice, only warns.

## Services

Provided by features: `settings`, `input`, `world`, `spatial`, `camera`, `rendering`, `theme`, `content`, `hud`, `popup`, `interaction`, `editor`.

Provided by `app/main.js`: `content-manifest`, `content-watch`, `content-write`.

## Bus events

| Group | Events |
| :--- | :--- |
| Kernel | `mode:changed`, `settings:changed`, `module:failed`, `module:progress`, `bus:error`, `app:flush` |
| Input | `input:click`, `input:lockChanged`, `input:action` |
| Rendering | `rendering:resized` |
| Interaction | `interaction:ran` |
| Editor | `editor:selectionChanged`, `editor:toolChanged` |

## `module.json` keys

| Key | Meaning | Default |
| :--- | :--- | :--- |
| `appModes` | Modes the module runs in | every mode |
| `phase` | `input` \| `simulate` \| `render` \| `ui` | `simulate` |
| `index` | Order inside the phase | `0` |
| `requires` | Module ids that must be active in the mode, else the module is skipped with a message | none |
| `parts` | Named lists this module declares | none |
| `contributes` | Items this module adds to someone's part | none |
| `name` | Display name | - |

## Related

- [ctx API](ctxApi.md)
- [Import Rules](importRules.md)
