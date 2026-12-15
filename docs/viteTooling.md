# Vite Tooling

Build-time and dev-server plugins that scan the project and expose the results to the browser.

All plugins live in `source/tool/vite/`. Defaults are in `source/config/viteSettings.js`. `vite.config.js` only lists the plugins and contains no logic.

## Plugins

| Plugin | Job | Virtual module |
| :--- | :--- | :--- |
| `serverHttps` | Optional HTTPS and HTTP/2 (off by default) | - |
| `contentScan` | Scans `content/`, serves it, pushes live list updates | `virtual:content-manifest` |
| `contentWrite` | Dev-only write guard: `PUT /content-write/<source>/<pack>/<scene name>.scene.json` | `virtual:content-write` |
| `sourceConfigScan` | Scans `source/config/module/**/*Settings.js` (and the optional `ui` export) | `virtual:config-manifest` |
| `sourceModuleScan` | Scans `source/module/` for hosts and plugins, prints the startup table | `virtual:module-manifest` |
| `savedSync` | Reads and writes `saved/config` and `saved/session` over `PUT /saved-sync` | `virtual:saved-sync` |
| `sourceAppRoot` | Sets the app root `source/app`, build output `dist`, the port, and `strictPort` | - |

## Guards

All limits are configured in `viteSettings.js`.

| Guard | Rule |
| :--- | :--- |
| `contentWrite` name | Each part matches `^[A-Za-z0-9_-]+$`. Maximum 3 parts (`castle/hall/door`). Windows reserved names (`con`, `prn`, `aux`, `nul`, `com1-9`, `lpt1-9`) are refused. Maximum 4 MB (4194304 B). |
| `contentWrite` pack | A scene written to a missing pack creates the pack with `pack.json` (`createPack`, `packMeta`). |
| `contentWrite` writable | Decided by the DEFAULT settings of the content sources, never by `saved/config`. |
| `savedSync` file | `<folder>/<segment>[/<segment>]<.json>`. Folders `config` and `session`. Maximum depth 3. Maximum 256 KB (262144 B). `vite.json` is protected. |
| `savedSync` empty | `PUT {}` (nothing differs from defaults) deletes the file and its empty folders. |

## Scan Behavior

- Scanners read file text, not executed modules. This is why plugin metadata must be literal. See [Plugin Contract](pluginContract.md#plugin-file-format).
- A name starting with `.` is skipped by every scanner. This is how a module or plugin is disabled.
- A new or removed file triggers a page reload, and the startup table is printed again.

## Related

- Content scanning rules: [Content Packs](contentPacks.md)
- Saved data layout: [Configuration](configuration.md#saved-data)
