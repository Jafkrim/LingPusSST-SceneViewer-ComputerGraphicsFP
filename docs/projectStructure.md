# Project Structure

[← Back to README](../README.md)

Comments in the trees start with `#`.

## Root

```text
.
├── vite.config.js      # Registers the 7 Vite plugins. No logic.
├── package.json        # Scripts (dev, check), dependencies, Node version
├── package-lock.json   # Locked dependency versions
├── .editorconfig       # UTF-8, LF, 2 spaces, final newline
├── .gitattributes      # LF endings + list of asset extensions content may use
├── .gitignore          # Ignores node_modules, dist, logs, .env, saved/, content/userContent/ (keeps .gitkeep)
├── LICENSE             # MIT
├── README.md           # Project landing page
├── docs/               # Detailed documentation
├── source/             # All project code
├── content/            # Scenes and assets, scanned by contentScan
└── saved/              # Per-user data, git-ignored (only .gitkeep tracked)
```

## content

Path rule: `content/<source>/<pack>/<folder>/...`

```text
content/
├── engineContent/               # Ships with the project. Tracked in git. Read-only for the app.
│   └── lingPusITS/              # One content pack
│       ├── pack.json            # Pack metadata: id, name, version, defaultScene, thumbnail
│       ├── audio/               # .m4a .mp3 .ogg .wav
│       ├── environments/        # .exr .hdr
│       ├── models/              # Any extension listed in .gitattributes (glb, gltf, bin, ...)
│       ├── prefabs/             # *.prefab.json
│       ├── scenes/              # *.scene.json (lingpus-2026.scene.json)
│       └── thumbnails/          # .jpg .jpeg .png .webp (scene card picture: lingpus-2026.webp)
└── userContent/                 # Made by users (scenes saved from the editor). Git-ignored.
```

A file is accepted when its folder allows its suffix, or its extension is allowed for the folder AND listed in `.gitattributes`.

`.gitattributes` extension list: `m4a mp3 ogg wav exr hdr jpg jpeg png webp bin glb gltf`.

## saved

See [Saved Data](savedData.md).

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
│   ├── input/                  # Keyboard, mouse, keybinds, pointer lock          # kind: device/
│   ├── camera/                 # Camera ownership, pose saving, walk, surveyor    # kind: mode/
│   ├── world/                  # Loaded scene, entities, collision, environment   # kinds: entity/ collider/ system/ environment/
│   ├── rendering/              # Renderer and look of the frame                   # kinds: style/ postProcess/ (pass/ viewMode/ reserved)
│   ├── content/                # Where scenes come from (engine, user)            # kind: source/
│   ├── theme/                  # Colors and UI scale as CSS variables             # kind: preset/
│   ├── menu/                   # Full-screen menu screens                         # kind: screen/
│   ├── interaction/            # Look at object, press key, something happens     # kind: action/
│   ├── hud/                    # Always-on-screen info, not clickable             # kind: element/
│   ├── popup/                  # Appears on demand, goes away                     # kind: item/
│   └── editor/                 # Everything for editing a scene                   # kinds: tool/ panel/ inspectorSection/ command/
│       # every feature = module.json (wiring) + module.js (host code) + lib/ (private helpers)
│
├── ui-kit/                     # Shared UI building blocks
│   ├── style/                  # token.css (default values), tokenContract.js, widget.css
│   ├── widget/                 # Layout: button, panel, section, item, shelf. Fields: slider, number, checkbox, dropdown, readonly, color, keymap
│   ├── lib/fieldBuild.js       # Label row used by field widgets
│   └── widgetRender.js         # Maps a `ui` type from a settings file to its widget
│
├── shared/                     # Stateless browser helpers: math/, naming/, disposal/, plugin/
│
└── tool/                       # Node code, never shipped to the browser
    ├── vite/                   # The 7 Vite plugins, settingsResolve.js, lib/ helpers
    └── check/                  # npm run check: import-rule + plugin-wiring checker (no dependencies)
```

## Naming rules

- Files: camelCase, **what/where + what it does**: `sourceAppRoot`, `contentScan`, `savedSync`, `settingsResolve`, `bootStart`.
- Settings files: `<domain>Settings.js`.
- Tool-fixed names stay as they are: `vite.config.js`, `package.json`, `index.html`, `module.json`, `pack.json`.
- Plugin file name = plugin id part. Letters only.
- A name starting with `.` is skipped by every scanner. This is how to disable a module or plugin.
- Documentation files in `docs/` are camelCase `.md`.
