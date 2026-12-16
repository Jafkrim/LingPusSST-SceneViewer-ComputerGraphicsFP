# Vite Tooling

Build-time plugins that scan the project and serve content, settings and modules to the browser.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## Plugins

All in `source/tool/vite/`. Defaults in `source/config/viteSettings.js`. `vite.config.js` only lists them (no logic).

| Plugin | Job | Virtual module |
| :--- | :--- | :--- |
| `serverHttps` | Optional HTTPS/HTTP2 (off by default) | - |
| `contentScan` | Scans `content/`, serves it, pushes live list updates | `virtual:content-manifest` |
| `contentWrite` | Dev-only write guard: `PUT /content-write/<source>/<pack>/<scene name>.scene.json` | `virtual:content-write` |
| `sourceConfigScan` | Scans `source/config/module/**/*Settings.js` (+ optional `ui` export) | `virtual:config-manifest` |
| `sourceModuleScan` | Scans `source/module/` for hosts and plugins, prints the startup table | `virtual:module-manifest` |
| `savedSync` | Reads/writes `saved/config` and `saved/session` over `PUT /saved-sync` | `virtual:saved-sync` |
| `sourceAppRoot` | Sets app root `source/app`, build out `dist`, port 12169, `strictPort` | - |

Limits (all in `viteSettings.js`):

| Guard | Rule |
| :--- | :--- |
| `contentWrite` name | Each part matches `^[A-Za-z0-9_-]+$`; max 3 parts (`castle/hall/door`); Windows reserved names (`con`, `prn`, `aux`, `nul`, `com1-9`, `lpt1-9`) refused; max 4 MB (4194304 B) |
| `contentWrite` pack | A scene in a missing pack creates it with `pack.json` (`createPack`, `packMeta`) |
| `contentWrite` writable | Decided by the DEFAULT settings of the content sources, never by `saved/config` |
| `savedSync` file | `<folder>/<segment>[/<segment>]<.json>`, folders `config` and `session`, max depth 3, max 256 KB (262144 B), `vite.json` protected |
| `savedSync` empty | `PUT {}` (nothing differs from defaults) deletes the file and its empty folders |

---

Previous: [Engine Runtime](engineRuntime.md) | Next: [Project Structure](projectStructure.md) | [Documentation index](../README.md#documentation)
