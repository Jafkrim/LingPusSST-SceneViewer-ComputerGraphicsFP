# Vite Plugins

[← Back to README](../README.md)

All plugins live in `source/tool/vite/`. Defaults are in `source/config/viteSettings.js`. `vite.config.js` only lists them (no logic).

## Plugins

| Plugin | Job | Virtual module |
| :--- | :--- | :--- |
| `serverHttps` | Optional HTTPS/HTTP2 (off by default) | - |
| `contentScan` | Scans `content/`, serves it, pushes live list updates | `virtual:content-manifest` |
| `contentWrite` | Dev-only write guard: `PUT /content-write/<source>/<pack>/<scene name>.scene.json` | `virtual:content-write` |
| `sourceConfigScan` | Scans `source/config/module/**/*Settings.js` (+ optional `ui` export) | `virtual:config-manifest` |
| `sourceModuleScan` | Scans `source/module/` for hosts and plugins, prints the startup table | `virtual:module-manifest` |
| `savedSync` | Reads and writes `saved/config` and `saved/session` over `PUT /saved-sync` | `virtual:saved-sync` |
| `sourceAppRoot` | Sets app root `source/app`, build out `dist`, port 12169, `strictPort` | - |

## Limits

All limits are set in `viteSettings.js`.

| Guard | Rule |
| :--- | :--- |
| `contentWrite` name | Each part matches `^[A-Za-z0-9_-]+$`. Max 3 parts (`castle/hall/door`). Windows reserved names (`con`, `prn`, `aux`, `nul`, `com1-9`, `lpt1-9`) are refused. Max 4 MB (4194304 B). |
| `contentWrite` pack | A scene in a missing pack creates it with `pack.json` (`createPack`, `packMeta`). |
| `contentWrite` writable | Decided by the DEFAULT settings of the content sources, never by `saved/config`. |
| `savedSync` file | `<folder>/<segment>[/<segment>]<.json>`. Folders `config` and `session`. Max depth 3. Max 256 KB (262144 B). `vite.json` is protected. |
| `savedSync` empty | `PUT {}` (nothing differs from defaults) deletes the file and its empty folders. |

## Related

- Where saved files go: [Saved Data](savedData.md)
- Asset types the scanner accepts: [Project Structure](projectStructure.md#content)
