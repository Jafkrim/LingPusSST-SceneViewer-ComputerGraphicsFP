# Saved Data

[← Back to README](../README.md)

| What | Where | Content |
| :--- | :--- | :--- |
| Changed settings | `saved/config/` | Only the difference from defaults |
| Module memory between visits | `saved/session/` | E.g. camera pose per scene: `<pack>/<scene>/camera.json` (pack and scene names are lower-cased) |

## Layout

```text
saved/
├── config/        # core.json, vite.json, <module>.json, <module>/<plugin>.json
├── session/       # one folder per pack and one per scene
├── autosaves/     # Reserved for editor autosaves
├── logs/          # Reserved for log files
└── screenshots/   # Reserved for screenshots
```

`saved/` is per-user and git-ignored (only `.gitkeep` is tracked).

## Rules

- Saved settings use the same key names as the defaults. An unknown key throws `[settings] unknown setting`.
- Writes go through the `savedSync` Vite plugin, see [Vite Plugins](vitePlugins.md#limits).
- Settings model: [Settings File Format](settingsFileFormat.md).
