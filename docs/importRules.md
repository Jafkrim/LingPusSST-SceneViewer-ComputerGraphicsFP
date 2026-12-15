# Import Rules

[← Back to README](../README.md)

Enforced by `npm run check`. The rules are data in `source/config/checkSettings.js`.

| Layer | May import | npm packages | `virtual:` | Browser globals |
| :--- | :--- | :--- | :--- | :--- |
| `app` | core, config, shared, ui-kit | any | yes | yes |
| `core` | core, config, shared | none | no | no |
| `config` | config | none | no | no |
| `module` | shared, ui-kit, **own feature `lib/` only** | any | no | yes |
| `shared` | shared | none | no | no |
| `ui-kit` | ui-kit, shared | any | no | yes |
| `tool` | tool, config | any (+ `node:`) | no | no |

## Notes

- A feature never imports another feature. Use [services, bus and parts](featureCommunication.md).
- A module never imports `core`. It receives `ctx`.
- Warnings you may see: `kind-unread`, `plugin-never-runs`, `plugin-mode-unused`, `unknown-mode`, `settings-no-module`. See [Adding Features](addingFeatures.md#add-a-plugin-step-by-step).
