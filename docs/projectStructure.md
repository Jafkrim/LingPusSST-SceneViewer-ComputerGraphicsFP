# Project Structure

Repository layout and naming rules. Comments in the trees start with `#`.

## Root

```text
.
├── vite.config.js      # Registers the Vite plugins. No logic.
├── package.json        # Scripts (dev, check), dependencies, Node version
├── package-lock.json   # Locked dependency versions
├── .editorconfig       # UTF-8, LF, 2 spaces, final newline
├── .gitattributes      # LF endings + list of asset extensions content may use
├── .gitignore          # Ignores node_modules, dist, logs, .env, saved/, content/userContent/ (keeps .gitkeep)
├── LICENSE             # MIT
├── README.md           # Entry point and documentation index
├── docs/               # Project documentation
├── source/             # All project code
├── content/            # Scenes and assets, scanned by contentScan
└── saved/              # Per-user data, git-ignored (only .gitkeep tracked)
```

## docs

```text
docs/
├── gettingStarted.md     # Install, run, verify
├── overview.md           # Scope, stack, design rules
├── architecture.md       # Boot flow, frame loop, app modes, module wiring
├── projectStructure.md   # This file
├── configuration.md      # Settings files, ui descriptions, saved data
├── pluginContract.md     # Plugin file format and per-host contracts
├── runtimeApi.md         # ctx API, services, bus events, console tools
├── importRules.md        # Layer import rules and engine rules
├── extendingEngine.md    # What can be added and how
├── contentPacks.md       # Packs, scene format, asset rules
└── viteTooling.md        # Vite plugins and guards
```

## content

Path rule: `content/<source>/<pack>/<folder>/...`

```text
content/
├── engineContent/               # Ships with the project. Tracked in git. Writable from the editor in the dev server.
│   └── lingPusITS/              # One content pack
│       ├── pack.json            # Pack metadata: id, name, version, defaultScene, thumbnail
│       ├── audio/               # .m4a .mp3 .ogg .wav
│       ├── environments/        # .exr .hdr
│       ├── models/              # Any extension listed in .gitattributes (glb, gltf, bin, ...)
│       ├── prefabs/             # *.prefab.json
│       ├── scenes/              # *.scene.json
│       └── thumbnails/          # .jpg .jpeg .png .webp (scene card picture)
└── userContent/                 # Made by users (scenes saved from the editor). Git-ignored.
```

Acceptance and pack rules are in [Content Packs](contentPacks.md).

## saved

```text
saved/
├── config/        # Only settings a user changed: core.json, vite.json, <module>.json, <module>/<plugin>.json
├── session/       # What modules keep between visits, one folder per pack and one per scene
├── autosaves/     # Reserved for editor autosaves
├── logs/          # Reserved for log files
└── screenshots/   # Reserved for screenshots
```

Details are in [Configuration](configuration.md#saved-data).

## source

```text
source/
├── app/                        # What the browser loads first
│   ├── index.html              # The 5 layers (viewport, hud, editor, screen, popup)
│   ├── main.js                 # Hands virtual modules to bootStart, exposes `lingpus` to the console
│   └── style.css               # Imports ui-kit tokens, positions the layers
│
├── config/                     # Default settings. Plain data, no logic.
│   ├── projectSettings.js      # Values shared by all settings files (scope, hidden prefix)
│   ├── viteSettings.js         # Defaults of every Vite plugin
│   ├── coreSettings.js         # Defaults of every kernel system (modes, phases, loop)
│   ├── checkSettings.js        # Layers and import rules used by npm run check
│   └── module/                 # One settings file per module and plugin, same folders as source/module
│                               # <host>/<host>Settings.js and <host>/<kind>/<file>Settings.js
│
├── core/                       # Kernel: lifecycles only. Knows nothing about THREE, canvas, DOM or input.
│   ├── bootStart.js            # The only entry
│   ├── moduleRun.js            # Module lifecycle
│   ├── pluginRun.js            # Plugin lifecycle
│   ├── modeSwitch.js           # App modes and transitions
│   ├── loopRun.js              # Frame loop and phases
│   ├── busCreate.js            # Event bus
│   ├── serviceRegister.js      # Services
│   ├── scopeOpen.js            # Scopes (auto cleanup)
│   ├── sessionKeep.js          # Session storage
│   ├── settingsBind.js         # Settings get/set/onChange
│   ├── settingsSave.js         # Saves the settings diff
│   ├── settingsResolve.js      # Defaults + saved = settings
│   ├── logWrite.js             # Logger
│   └── lib/                    # Single-purpose kernel helpers
│
├── module/                     # Features, as <feature>/<plugin kind>/<file>.js
│   ├── input/                  # Keyboard, mouse, chords, wheel/pinch, pointer lock        # kind: device/
│   ├── camera/                 # Camera ownership, persp/ortho, hybrid walk, surveyor, drone  # kind: mode/
│   ├── world/                  # Loaded scene, entities, batching, collision, environment   # kinds: entity/ collider/ system/ environment/
│   ├── rendering/              # Renderer, Reversed-Z, GPU telemetry, frame look            # kinds: style/ viewMode/ postProcess/ (pass/ reserved)
│   ├── content/                # Asset index, sources (engine, user), workspace scene save  # kind: source/
│   ├── theme/                  # Colors and UI scale as CSS variables                       # kind: preset/
│   ├── menu/                   # Full-screen menu screens                                   # kind: screen/
│   ├── interaction/            # Look at object, press key, something happens              # kind: action/
│   ├── hud/                    # Always-on-screen info, not clickable                       # kind: element/
│   ├── popup/                  # Appears on demand (confirm, pieMenu, settingsModal)        # kind: item/
│   └── editor/                 # Everything for editing a scene                             # kinds: tool/ panel/ inspectorSection/ command/
│       # every feature = module.json (wiring) + module.js (host code) + lib/ (private helpers)
│
├── ui-kit/                     # Shared UI building blocks
│   ├── style/                  # token.css (default values), tokenContract.js, tokenRead.js, widget.css
│   ├── widget/                 # <type>Create.js widgets: layout/editor and field widgets
│   ├── lib/fieldBuild.js       # Label row used by field widgets
│   └── widgetRender.js         # Maps a `ui` type from a settings file to its widget
│
├── shared/                     # Stateless browser helpers: math/, naming/, disposal/, plugin/
│
└── tool/                       # Node code, never shipped to the browser
    ├── vite/                   # The Vite plugins, settingsResolve.js, lib/ helpers
    └── check/                  # npm run check: import-rule + plugin-wiring checker (no dependencies)
```

### ui-kit Widgets

| Group | Widgets |
| :--- | :--- |
| Layout and editor | `dockLayout`, `panel`, `section`, `item`, `shelf`, `toolbar`, `tabs`, `tree`, `assetGrid`, `pieMenu`, `statList`, `axisGizmo`, `settingsTree` |
| Fields | `button`, `slider`, `number`, `scrubNumber`, `vectorRow`, `checkbox`, `dropdown`, `readonly`, `color`, `keymap` |

## Naming Rules

| Rule | Detail |
| :--- | :--- |
| Files | camelCase. The name states what and where, plus what it does: `sourceAppRoot`, `contentScan`, `savedSync`, `settingsResolve`, `bootStart`. |
| Documentation | camelCase `.md` files in `docs/`. `README.md` is the only upper-case exception. |
| Settings files | `<domain>Settings.js` |
| Tool-fixed names | Stay as is: `vite.config.js`, `package.json`, `index.html`, `module.json`, `pack.json`. |
| Plugin file name | Equals the plugin id part. Letters only. |
| Disabled item | A name starting with `.` is skipped by every scanner. |
