# Import Rules

Layer boundaries and the rules every contribution must follow. Enforced by `npm run check`, configured in `source/config/checkSettings.js`.

## Layer Matrix

| Layer | May import | npm packages | `virtual:` | Browser globals |
| :--- | :--- | :--- | :--- | :--- |
| `app` | core, config, shared, ui-kit | any | yes | yes |
| `core` | core, config, shared | none | no | no |
| `config` | config | none | no | no |
| `module` | shared, ui-kit, **own feature `lib/` only** | any | no | yes |
| `shared` | shared | none | no | no |
| `ui-kit` | ui-kit, shared | any | no | yes |
| `tool` | tool, config | any (plus `node:`) | no | no |

## Engine Rules

1. **Settings, not literals.** Every number, name, color, key, and selector goes in the settings file and is read with `ctx.settings.get(name)`.
2. **No manual cleanup.** Register in `activate` with `ctx.on`, `ctx.scope.add`, or `ctx.settings.onChange`. The kernel cleans up at `deactivate`.
3. **Literal metadata.** `appModes` and `index` are literals, on their own line, starting with `export const`.
4. **Own imports only.** Allowed: the feature's own `lib/`, `source/shared/`, `source/ui-kit/`, and packages (`three`). Never another feature, never `core`.
5. **Other features through** `ctx.service.get` / `require`, bus events, or parts. See [Runtime API](runtimeApi.md#talking-to-other-features).
6. **UI from ui-kit only.** Build with `panelCreate`, `sectionCreate`, `buttonCreate`, `sliderCreate`, and the other widgets. Color only through `var(--token)`. No own markup styles or colors. A missing widget is added as `ui-kit/widget/<type>Create.js` exporting `fieldType` and `<type>Create(options)` (optional `fieldNeeds`).
7. **Private helpers** go in the same feature's `lib/`, one purpose per file.
8. **Disable** a plugin or module by prefixing its file or folder name with `.`.

## Checker

```bash
npm run check
```

The expected result is `0 errors, 0 warnings`.

| Finding | Meaning |
| :--- | :--- |
| Wrong import | An import that the layer matrix forbids |
| `kind-unread` | The host never reads a plugin kind folder (usually a misspelled folder name) |
| `plugin-never-runs` | All of the plugin's `appModes` are outside the host's `appModes` |
| `plugin-mode-unused` | Some of the plugin's `appModes` are modes in which the host is never active |
| `unknown-mode` | A host or plugin lists an app mode that no transition knows (usually a typo) |
| `settings-no-module` | A settings file without a matching host or plugin |
