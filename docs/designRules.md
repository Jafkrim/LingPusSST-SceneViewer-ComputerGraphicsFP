# Design Rules

[← Back to README](../README.md)

## What it is

- Loads a scene file (`*.scene.json`) from a content pack.
- The player walks the scene in first person with collision.
- Editor mode exists but is still being built (stub camera only).
- Everything visible or tunable is a **module** or **plugin**, found by folder scanning.
- Every default value is a settings file. The engine has no hardcoded content.
- Stack: Three.js (`three`), `three-mesh-bvh` (collision queries), Vite (dev server and build-time scanning). Plain JavaScript modules, no framework.

## Rules

| Rule | How the code does it |
| :--- | :--- |
| Manageable | One purpose per file. File name says what/where + what it does. |
| Modular | Feature = folder. Plugin = file. Nothing is registered by hand: scanners find them. |
| Scalable | Add a file, not an edit. No host, list or manifest changes when adding a plugin. |
| Configurable | Every number, name, color, key, selector is in a `*Settings.js`. User changes are saved as a diff in `saved/config/`. The settings screen is generated from `ui` descriptions. |
| No hardcode | `ctx.settings.get(name)` only. Reading an unknown name throws. |
| Strict separation of concern | Layers with import rules, enforced by `npm run check`. Features talk only through services, bus and parts. |

## Related

- Layer matrix: [Import Rules](importRules.md)
- Settings: [Settings File Format](settingsFileFormat.md)
- Cross-feature talk: [Feature Communication](featureCommunication.md)
