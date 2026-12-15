# App Modes

[← Back to README](../README.md)

Allowed transitions are defined in `coreSettings.js` → `modeSwitch.transitions`.

| From | To |
| :--- | :--- |
| `menu` (start) | `playing`, `editing` |
| `playing` | `paused`, `editing` |
| `paused` | `playing`, `editing`, `menu` |
| `editing` | `playing`, `menu` |

```mermaid
stateDiagram-v2
    [*] --> menu
    menu --> playing
    menu --> editing
    playing --> paused
    playing --> editing
    paused --> playing
    paused --> editing
    paused --> menu
    editing --> playing
    editing --> menu
```

## Rules

- `paused` runs only the phases `input`, `render` and `ui`. Other modes run all four.
- After entering a mode, the chunks of its likely next modes are prefetched in the background (`prefetch` setting).
- A module or plugin runs in a mode only when its `appModes` includes it. See [Modules](modules.md) and [Plugin File Format](pluginFileFormat.md).
