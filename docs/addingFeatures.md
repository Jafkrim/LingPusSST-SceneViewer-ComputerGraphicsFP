# Adding Features

[← Back to README](../README.md)

## Add a plugin, step by step

1. **Classify.** Pick feature + kind from [What can be added](extendingEngine.md#what-can-be-added) (a free camera is `camera/mode`). Create a new feature only when none fits.
2. **Plugin file:** `source/module/<feature>/<kind>/<file>.js`. A letters-only name is the id. Follow the [contract](pluginContracts.md). `appModes` and `index` are literals.
3. **Settings file:** `source/config/module/<feature>/<kind>/<file>Settings.js`. All defaults, plus `ui` for the user-changeable ones.
4. **UI** only from ui-kit. **Helpers** in `<feature>/lib/`.
5. **`npm run check`** must print `0 errors, 0 warnings`. It catches:
   - wrong import
   - misspelled kind folder (`kind-unread`)
   - `appModes` the host never runs in (`plugin-never-runs`, `plugin-mode-unused`)
   - unknown mode name (`unknown-mode`)
   - settings without an owner (`settings-no-module`)
6. **`npm run dev`.** A new file reloads the page and the startup table lists the plugin. In the console, `lingpus.plugins.status()` must show `active`. `failed` means the console already printed why.
7. **Commit** plugin and settings together. No host, list or manifest is edited.

### Example

Hypothetical `hud/element/crosshair`:

```js
// source/module/hud/element/crosshair.js
export const appModes = ['playing'];   // literal, own line
export const activate = (ctx) => ({ build: () => { /* element from ui-kit, size = ctx.settings.get('size') */ } });
```

```js
// source/config/module/hud/element/crosshairSettings.js
export default { size: 16 };
export const ui = { size: { type: 'slider', label: 'Size (px)', min: 4, max: 64, step: 1 } };
```

## Add a whole new feature

1. Create `source/module/<feature>/module.json` ([keys](featureCommunication.md#modulejson-keys)), `module.js` (host) and `lib/`.
2. Create `source/config/module/<feature>/<feature>Settings.js` (+ `ui`). Put any layer selector in a setting `mount`. The element must exist in `source/app/index.html`.
3. Host `module.js` default export: `init(ctx)` provides services (`ctx.service.provide`), `activate(ctx)` starts plugins with `pluginTrack(ctx, '<kind>', { api, pick })` from `source/shared/plugin/pluginTrack.js`, then `update(frame)`, `deactivate`, `dispose`.
4. State the contract (what a plugin receives and returns) in the header comment of `module.js`, like every existing host.
5. Declare the kinds the host reads as literals (`pluginTrack(ctx, 'kind')` or `ctx.plugins('kind')`) or in a setting `kinds`. The checker reads them to find unread folders.
6. Add `<kind>/` folders with `.gitkeep` until they hold a plugin.
7. Document it: add the row to [What can be added](extendingEngine.md#what-can-be-added) and to [Plugin Contracts](pluginContracts.md).
