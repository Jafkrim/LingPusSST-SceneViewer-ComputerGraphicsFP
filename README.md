# LingPusSST's Scene Viewer
A Three.js scene viewer built for the Computer Graphics C (2026) final project.

## Team 8 - LingPusSST
| NRP | Member Name |
| :--- | :--- |
| 5025241040 | Ja'far Balyan Al Karim |
| 5025241107 | Muhammad Zahran Rizki Primanda |
| 5025241111 | Hanif Aqil Janardana |
| 5025241223 | Muhammad Akhdan Alwaafy |

## Installation
1. **Install prerequisites:** Ensure [Node.js](https://nodejs.org/) (v18 or newer) is installed on your system.
2. **Clone the repository:**
   ```bash
   git clone https://github.com/Jafkrim/LingPusSST-SceneViewer-ComputerGraphicsFP.git
   ```
3. **Navigate to the project directory:**
   ```bash
   cd LingPusSST-SceneViewer-ComputerGraphicsFP
   ```
4. **Install dependencies:**
   ```bash
   npm install
   ```

## Run
Start the local development server:
```bash
npm run dev
```

## About the Project
A modular, extensible 3D scene viewer built on Three.js and Vite, designed with strict separation of concerns between core engine lifecycle management, swappable rendering styles (Photorealistic PBR and Non-Photorealistic Cel-Shading), `BatchedMesh` draw-call instancing, BVH-accelerated spatial interaction, and zero-code content pack loading.

### 1. Top-Level Overview
```text
LingPusSST-SceneViewer-ComputerGraphicsFP/
├── node_modules/       # Installed npm packages (external dependencies)
├── public/             # Engine & user content (zero-code auto-discovery)
├── src/                # Modular application source code organized by system domain
├── .gitattributes      # Enforces consistent line endings (LF) and marks binary assets across OSes
├── .gitignore          # Excludes node_modules, build output, and local scratch files from Git
├── LICENSE             # Repository software license terms
├── package-lock.json   # Locked dependency tree for reproducible installs across machines
├── package.json        # Project dependencies (three, three-mesh-bvh, vite) and npm scripts
├── README.md           # Technical Design Document (TDD), architecture rules, and setup guide
└── vite.config.js      # Vite dev/build config, root mapping, config/scene persistence endpoints, and live manifest SSE
```

### 2. Static Content Packs (`public/`)
Assets placed inside `public/` follow a **convention-over-configuration** folder hierarchy so engine packs and custom user packs can be discovered without editing core engine logic. Vite watches `public/` and pushes live manifest updates via Server-Sent Events (`/__content-events`).
```text
public/
├── engineContent/         # Built-in engine-shipped packs
│   └── starterPack/       # Default pack & structural template for custom user packs
│       ├── environments/  # Skybox HDRIs & Image-Based Lighting maps (.hdr, .exr)
│       ├── models/        # Placeable 3D models (.glb, .gltf, .bin) & textures (.png, .jpg, .jpeg, .webp, .tga)
│       ├── prefabs/       # Reusable multi-mesh groups & furniture sets (.prefab.json)
│       └── scenes/        # Saved scene layouts & lighting presets (.scene.json)
└── userContent/           # Custom user packs following the starterPack hierarchy
```

### 3. UI Theme Token Contract (`src/ui/themes/`)
HUD components styled via modular stylesheets in `src/ui/styles/` (entry: `src/app/style.css`) and viewport guides/outlines in `src/rendering/` consume CSS custom properties applied at runtime by `ThemeManager` (`themePresets/builtInDark.json`, `themePresets/builtInLight.json`, or any `.json` theme dropped into `src/ui/themes/themePresets/`, auto-discovered and listed A-Z) instead of hardcoding hex or RGB values.

#### Color & Outline Tokens (Overridden by Themes)
Color tokens are hex colors. Where a token needs transparency (overlays, backdrops, viewport grid and axis guides), use 8-digit hex `#RRGGBBAA`: the last pair is the alpha (`00` = fully transparent, `ff` = opaque, `cc` ≈ 80%, `80` ≈ 50%). Each grid/axis token carries its own alpha, so minor grid, major grid, and each axis can have different opacity. A plain 6-digit hex is fully opaque. Legacy `rgba(...)` values still parse.

| Category | Token | Role & Usage | `builtInDark` | `builtInLight` |
| :--- | :--- | :--- | :---: | :---: |
| **Surfaces** | `--bg-viewport` | Outer canvas backdrop & fallback scene background | `#1d1d1d` | `#e2e8f0` |
| | `--bg-panel` | Floating HUD panel containers | `#2b2b2b` | `#f8fafc` |
| | `--bg-panel-header` | Panel title bars, section headers, and tab strips | `#232323` | `#edf2f7` |
| | `--bg-input` | Text fields, numeric inputs, dropdowns, search bars, and sliders | `#383838` | `#ffffff` |
| | `--bg-hover` | Hover state for buttons, list rows, cards, and tree items | `#474747` | `#dbeafe` |
| | `--bg-overlay` | Dimmed backdrop behind modals and theme/scene dialogs | `#0000008c` | `#0f172a59` |
| | `--bg-modal-backdrop` | Dimmed backdrop behind the centered Settings modal dialog | `#000000ad` | `#0f172a85` |
| **Borders** | `--border-subtle` | Panel outer frames and section dividers | `#181818` | `#cbd5e1` |
| | `--border-widget` | Control borders for inputs, buttons, toggles, and selects | `#444444` | `#94a3b8` |
| **Text** | `--text-primary` | Main labels, active values, and headings | `#e6e6e6` | `#0f172a` |
| | `--text-secondary` | Field labels, secondary metadata, and inactive tabs | `#a6a6a6` | `#475569` |
| | `--text-muted` | Disabled controls, placeholders, and low-priority telemetry | `#737373` | `#64748b` |
| | `--text-on-accent` | Foreground text/icons over `--accent-primary` surfaces | `#ffffff` | `#ffffff` |
| **Accents** | `--accent-primary` | Active selections, primary buttons, and slider fills | `#4772b3` | `#2563eb` |
| | `--accent-primary-hover` | Hover state for primary accent buttons and active controls | `#5680c2` | `#1d4ed8` |
| **Semantic** | `--status-warning` | Performance/GPU warnings (e.g., high draw calls or iGPU limits) | `#d9822b` | `#d97706` |
| | `--status-danger` | Destructive actions, errors, and invalid theme/scene alerts | `#e04f5f` | `#dc2626` |
| **Axes & Grid** | `--axis-x` | X-axis indicator badge and gizmo accent | `#ff0000` | `#ff0000` |
| | `--axis-y` | Y-axis indicator badge and gizmo accent | `#00ff00` | `#00ff00` |
| | `--axis-z` | Z-axis indicator badge and gizmo accent | `#0000ff` | `#0000ff` |
| | `--viewport-grid-minor` | Minor `1m` grid lines; alpha pair = line opacity (`ViewportGuides`) | `#525252cc` | `#cbd5e1cc` |
| | `--viewport-grid-major` | Major `10m` grid lines; alpha pair = line opacity (`ViewportGuides`) | `#7a7a7acc` | `#94a3b8cc` |
| | `--viewport-axis-x` | World X-axis guide line; alpha pair = line opacity (`ViewportGuides`) | `#ff0000cc` | `#ff0000cc` |
| | `--viewport-axis-y` | World Y-axis guide line; alpha pair = line opacity (`ViewportGuides`) | `#00ff00cc` | `#00ff00cc` |
| | `--viewport-axis-z` | World Z-axis guide line; alpha pair = line opacity (`ViewportGuides`) | `#0000ffcc` | `#0000ffcc` |
| **Content Browser** | `--cb-cat-folder` | Folder category badge & card accent | `#d99b26` | `#b45309` |
| | `--cb-cat-scene` | Scene (`.scene.json`) category badge & card accent | `#f97316` | `#c2410c` |
| | `--cb-cat-prefab` | Prefab (`.prefab.json`) category badge & card accent | `#ec4899` | `#be185d` |
| | `--cb-cat-exr` | EXR (`.exr`) environment map category badge & card accent | `#a855f7` | `#7e22ce` |
| | `--cb-cat-hdr` | HDR (`.hdr`) environment map category badge & card accent | `#10b981` | `#047857` |
| | `--cb-cat-glb` | Binary glTF (`.glb`) category badge & card accent | `#3b82f6` | `#1d4ed8` |
| | `--cb-cat-gltf` | JSON glTF (`.gltf`) category badge & card accent | `#06b6d4` | `#0e7490` |
| | `--cb-cat-binary` | glTF binary buffer (`.bin`) category badge & card accent | `#64748b` | `#475569` |
| | `--cb-cat-texture` | Strict texture (`.png`, `.jpg`, `.jpeg`, `.webp`, `.tga`) badge & card accent | `#ef4444` | `#dc2626` |
| **Scrollbars** | `--scrollbar-track` | Scrollbar track background | `#232323` | `#e2e8f0` |
| | `--scrollbar-thumb` | Scrollbar thumb | `#4a4a4a` | `#94a3b8` |
| | `--scrollbar-thumb-hover` | Scrollbar thumb hover | `#606060` | `#64748b` |
| **Checkboxes** | `--check-bg` | Unchecked checkbox fill | `#383838` | `#ffffff` |
| | `--check-border` | Checkbox border | `#5a5a5a` | `#94a3b8` |
| | `--check-active-bg` | Checked / mixed (`−`) checkbox fill | `#4772b3` | `#2563eb` |
| | `--check-mark` | Check / mixed mark colour | `#ffffff` | `#ffffff` |
| **Toggles & Sliders** | `--toggle-track` | Slider track / inactive toggle track | `#474747` | `#cbd5e1` |
| | `--toggle-track-active` | Slider fill / active toggle | `#4772b3` | `#2563eb` |
| | `--toggle-thumb` | Slider thumb | `#e6e6e6` | `#ffffff` |
| **Selection** | `--selection-outline` | Screen-space silhouette outline color (`RenderPipeline`) | `#ff8000` | `#ffff00` |
| | `--selection-outline-width` | Screen-space silhouette outline thickness in pixels | `3.0` | `3.0` |

#### Layout & Typography Tokens
Theme-configurable layout/font tokens live inside each theme preset (`builtInDark.json`, `builtInLight.json`), while runtime scaling and transition tokens live as root CSS variables:

| Token | Owner | Role & Usage | Default Value |
| :--- | :---: | :--- | :--- |
| `--radius-sm` | Theme JSON | Corner radius for inputs, badges, and compact buttons | `3px` |
| `--radius-md` | Theme JSON | Corner radius for floating panels and modal dialogs | `4px` |
| `--font-ui` | Theme JSON | UI labels, headers, buttons, and menus | `system-ui, -apple-system, 'Segoe UI', sans-serif` |
| `--font-mono` | Theme JSON | Coordinates, IDs, shader info, and telemetry readouts | `ui-monospace, 'Cascadia Code', Consolas, monospace` |
| `--ui-scale` | Runtime CSS | Global HUD multiplier controlled from Settings (`0.8` – `1.6`) | `1` |
| `--browser-zoom` | Runtime CSS | Browser DPR normalization multiplier | `1` |
| `--ui-anim-duration` | Runtime CSS | Transition duration for HUD fade, slide, and pie menus | `160ms` |

#### Custom Theme Schema (`.json`)
Custom themes use a declarative **JSON** schema so external palettes can be validated safely without executing arbitrary JavaScript. Register themes at runtime via `themeManager.install(json)` or place `.json` files in `src/ui/themes/`:
```json
{
  "id": "custom-theme-id",
  "name": "Custom Theme Name",
  "tokens": {
    "--bg-viewport": "#1d1d1d",
    "--bg-panel": "#2b2b2b",
    "--bg-panel-header": "#232323",
    "--bg-input": "#383838",
    "--bg-hover": "#474747",
    "--bg-overlay": "#0000008c",
    "--bg-modal-backdrop": "#000000ad",
    "--border-subtle": "#181818",
    "--border-widget": "#444444",
    "--text-primary": "#e6e6e6",
    "--text-secondary": "#a6a6a6",
    "--text-muted": "#737373",
    "--text-on-accent": "#ffffff",
    "--accent-primary": "#4772b3",
    "--accent-primary-hover": "#5680c2",
    "--status-warning": "#d9822b",
    "--status-danger": "#e04f5f",
    "--axis-x": "#ff0000",
    "--axis-y": "#00ff00",
    "--axis-z": "#0000ff",
    "--viewport-grid-minor": "#525252cc",
    "--viewport-grid-major": "#7a7a7acc",
    "--viewport-axis-x": "#ff0000cc",
    "--viewport-axis-y": "#00ff00cc",
    "--viewport-axis-z": "#0000ffcc",
    "--cb-cat-folder": "#d99b26",
    "--cb-cat-scene": "#f97316",
    "--cb-cat-prefab": "#ec4899",
    "--cb-cat-exr": "#a855f7",
    "--cb-cat-hdr": "#10b981",
    "--cb-cat-glb": "#3b82f6",
    "--cb-cat-gltf": "#06b6d4",
    "--cb-cat-binary": "#64748b",
    "--cb-cat-texture": "#ef4444",
    "--scrollbar-track": "#232323",
    "--scrollbar-thumb": "#4a4a4a",
    "--scrollbar-thumb-hover": "#606060",
    "--check-bg": "#383838",
    "--check-border": "#5a5a5a",
    "--check-active-bg": "#4772b3",
    "--check-mark": "#ffffff",
    "--toggle-track": "#474747",
    "--toggle-track-active": "#4772b3",
    "--toggle-thumb": "#e6e6e6",
    "--selection-outline": "#ff8000",
    "--selection-outline-width": "3.0",
    "--radius-sm": "3px",
    "--radius-md": "4px",
    "--font-ui": "system-ui, -apple-system, 'Segoe UI', sans-serif",
    "--font-mono": "ui-monospace, 'Cascadia Code', Consolas, monospace"
  }
}
```

### 4. How It Works (From `src/app/` to a Running Program)
Each step below is one sentence, in the order it happens:

1. **Start the server:** `npm run dev` launches Vite (`vite.config.js`), which treats `src/app/` as the web root, serves `public/` as static content, and maps the `@/` import alias to `src/`.
2. **Load the page:** the browser opens `src/app/index.html`, which sets the tab icon, loads `style.css`, and contains only an empty `<canvas id="viewport">` and an empty `<div id="hud-root">`.
3. **Run the entry script:** `index.html` loads `main.js`, whose only job is to call `bootstrapApp()` from `bootstrap.js`.
4. **Create the core:** `bootstrapApp()` finds the canvas and HUD root, then creates the `EventBus` (the message hub every system talks through) and the `Engine` (frame loop, canvas sizing, game clock).
5. **Load settings:** the engine's `ConfigStore` merges the defaults in `src/config/*.json` with the user's saved changes (dev endpoint, linked folder, or `localStorage`) and announces the result as `config:loaded`.
6. **Apply the theme:** `ThemeManager` writes the chosen theme's CSS tokens first, so the 3D backdrop, grid and HUD already use the right colors when they are built.
7. **Register the base systems:** `InputManager` (keys, mouse, pointer lock, rebindable actions), `ResourceTracker` (GPU cleanup) and `AssetResolver` (finds and loads `public/` content) are added to the engine.
8. **Build the world:** `SceneManager` creates the Three.js scene, `BatchPoolManager` prepares draw-call batching, `SpatialIndex` prepares raycasts and mesh-based walking collision, and `SceneSerializer` prepares saving and loading `.scene.json` files.
9. **Create the camera and controllers:** `PawnManager` owns the camera, and the Surveyor, Drone and Walk controllers are registered with it (starting in Surveyor mode).
10. **Add lighting and guides:** `LightingRig`, `TimeOfDaySystem` and `ViewportGuides` (grid and axes) are added to the scene.
11. **Start rendering:** `RenderPipeline` creates the WebGL renderer on the canvas and activates the `PRStyle` (photorealistic) render style.
12. **Build the interface:** `UIManager` fills `#hud-root` with the toolbar, Hierarchy, Content Browser, Inspector, stats and settings panels, then `ViewModeController` is added for the view modes.
13. **Add the authoring tools:** `SelectionTool`, `PlacementTool` and `TransformTool` (gizmo) handle clicking, drag-to-place and moving objects, while `ContentActivationRouter` and `SceneActionController` react to double-clicks and New / Load / Save scene actions.
14. **Wire the events:** `bootstrap.js` connects cross-system events (camera switch, window resize, config changes such as new keybinds) so the systems stay in sync.
15. **Discover content:** `AssetResolver` asks the Vite server for the `public/` manifest (and keeps listening for live changes), which fills the Content Browser with models, prefabs, environments and scenes.
16. **Start the loop:** `engine.start()` begins `requestAnimationFrame`, so the program is now running.
17. **Every frame:** the engine computes `dt`, calls `update(dt)` on each registered system in ascending priority order (input, assets, world, camera, lighting, render, UI, tools), then clears the per-frame input.
18. **Draw:** `RenderPipeline.update()` renders the scene with the active style and view mode, then draws the selection outline, and the HUD panels update from the same frame.
19. **Respond to the user:** input becomes actions (such as `camera.moveForward` or `gizmo.translate`), controllers and tools handle them, and changes are broadcast through the `EventBus`.
20. **Shut down:** on page unload the engine is disposed and every system releases its listeners and GPU resources (a confirmation prompt appears before leaving so scene work is not lost).

### 5. Application Source Code (`src/`)

#### Application Bootstrap (`src/app/`)
```text
src/app/
├── bootstrap.js                # Wires ThemeManager (first), Engine, GameClock, World, Pawn, Rendering, ViewModeController, TimeOfDaySystem, Tools, and UIManager.
├── contentActivationRouter.js  # Routes double-clicked Content Browser assets (models, prefabs, scenes, environments).
├── index.html                  # HTML shell hosting the viewport canvas container and UI overlay mount points.
├── main.js                     # Thin Vite entry calling bootstrapApp().
├── sceneActionController.js    # Coordinates scene new/load/save actions and camera-mode switching shortcuts.
└── style.css                   # Ordered entry stylesheet importing modular styles from src/ui/styles/.
```

#### Configuration (`src/config/`)
```text
src/config/
├── cameraSettings.json   # Camera lens defaults, smooth FOV easing (`fovSmoothSpeed`), frustum bounds, and per-controller tuning (Surveyor, Drone attitude spring, Walk head-bob).
├── engineSettings.json   # Main-loop delta clamp, DPR cap, config storage/sync endpoints, asset cache & SSE retry rules.
├── guideSettings.json    # Viewport infinite grid, world axes, and transform gizmo geometry/interaction tunables.
├── hudSettings.json      # Panel dock fallback metrics, GPU timer limits, toolbar/gizmo/pie-menu constants and labels.
├── keybinds.json         # Default action-to-input mappings loaded by InputManager and resettable in Settings.
├── lightingSettings.json # Ambient/sun/moon defaults, shadow map configuration, and prepared day-night sky palette.
├── presetSettings.json   # Default intensities, colors, dimensions, and geometry parameters for preset lights and shapes, plus `clickSpawnPosition` for menu-click spawns.
├── previewSettings.json  # Offscreen thumbnail camera/lighting settings and Content Browser sorting/UI rules.
├── renderSettings.json   # WebGLRenderer, shadow map, ACES Filmic exposure, and selection outline pass settings.
├── timeSettings.json     # GameClock timeScale/pause/calendar configuration and disabled-by-default dayNight schedule.
├── toolSettings.json     # Selection/Placement/Transform tool thresholds and Editor/Hierarchy/Inspector parameters.
├── uiSettings.json       # User-facing UI state (scale, animations, pie menus, editor dock, gizmo defaults, Content Browser).
├── viewModes.json        # Viewport shading/diagnostic view mode metadata (Lit, Unlit, Wireframe, Lighting, Reflection).
└── worldSettings.json    # Scene graph container names, fallback scene titles, and SpatialIndex BVH collision tolerances.
```

#### Core Engine (`src/engine/`)
Core runtime systems decoupled from rendering styles, scene state, and UI components:
```text
src/engine/
├── assetResolver.js    # Live-watches engineContent/ and userContent/ manifests via SSE, caches loaded assets, and routes extensions to loaders.
├── configStore.js      # Loads, persists, resets, and FS-syncs runtime JSON configuration overlays via localStorage and /__config.
├── engine.js           # Runs the main frame loop, steps GameClock, clamps delta time, handles viewport resizing, and registers subsystems.
├── eventBus.js         # Typed publish/subscribe hub for decoupled cross-module events.
├── fileHandleStore.js  # IndexedDB helper persisting File System Access directory handles across sessions.
├── gameClock.js        # Prepared engine game-time clock supporting pause, configurable timeScale multiplier, 24h cycle wrap, and time:* events.
├── inputManager.js     # Captures keyboard, pointer, wheel, and gesture input, blocks browser zoom, and resolves chorded action bindings.
└── resourceTracker.js  # Tracks allocated GPU resources (geometries, materials, textures) in named buckets for clean disposal.
```

#### Camera & Movement (`src/pawn/`)
```text
src/pawn/
├── controllers/                # Swappable camera navigation modes driven by cameraSettings.json
│   ├── baseController.js       # Shared controller lifecycle, FOV zoom keys (move a FOV *target*), and runtime settings:cameraChanged patch handler.
│   ├── droneController.js      # Quadcopter physics with 3D aim-aligned thrust, motor spool-up lag, eased Shift/Alt throttle, soft speed caps, and a damped-spring attitude (tilts toward thrust/acceleration, not a velocity ratio).
│   ├── surveyorController.js   # RMB-hold Fly mode and RMB-up Alt-modified Orbit/Pan/Zoom with selection framing.
│   └── walkController.js       # First-person gravity movement against the mesh triangles (complex collision), with stride-synced head bob, sway, strafe lean, idle breathing, and takeoff/landing spring.
└── pawnManager.js              # Owns Perspective & Orthographic cameras (Reversed-Z infinite far), switches controllers, eases the lens toward the FOV target every frame (`requestFov` smooth / `setFov` instant), and updates active navigation.
```

#### Rendering Pipeline (`src/rendering/`)
Owns WebGL rendering, batching, lighting, time-of-day prep, view-mode routing, render passes, styles, and viewport guides:
```text
src/rendering/
├── batching/                          # Geometry baking & Three.js BatchedMesh draw-call consolidation
│   ├── batchGeometryCompiler.js       # Validates batchable meshes, bakes static geometry attributes/materials, and builds proxy transforms.
│   └── batchPoolManager.js            # Pools identical static GLB/GLTF geometries/materials into BatchedMesh buckets with BVH support.
├── lighting/                          # Scene lighting rig & prepared solar/lunar time-of-day driver
│   ├── lightingRig.js                 # Manages scene Lighting container group, optional Sun/Moon helpers, and ambient fill.
│   └── timeOfDaySystem.js             # Prepared Day-Night controller driven by GameClock time:tick & timeSettings.json (disabled by default).
├── passes/                            # Modular render and post-processing passes
│   └── selectionOutlinePass.js        # Screen-space object selection silhouette outline shader pass driven by theme tokens.
├── styles/                            # Swappable rendering styles
│   ├── baseRenderStyle.js             # Shared style lifecycle (activate, deactivate, update, render).
│   └── prStyle.js                     # PBR rendering with IBL, shadow maps, and ACES Filmic tone mapping.
├── viewModes/                         # Prepared viewport debug view-mode router (Lit, Unlit, Wireframe, Lighting, Reflection)
│   ├── baseViewMode.js                # Strategy base contract (activate, deactivate, beforeRender, afterRender).
│   ├── index.js                       # Public barrel exporting BaseViewMode, ViewModeRegistry, ViewModeController.
│   ├── viewModeController.js          # Connects keybinds/toolbar view:setMode events to registered strategies and ViewModeRegistry.
│   └── viewModeRegistry.js            # Maps view mode IDs/actions from viewModes.json to pluggable diagnostic strategies.
├── gizmoGuides.js                     # Renders screen-space-scaled 3D Translate, Rotate, and Scale gizmo handles with theme-driven axis colors.
├── renderPipeline.js                  # Manages WebGLRenderer (live Reversed-Z/Standard-Z switching via `depth/depthModeController.js`, EXT_clip_control), active style, selection outline pass, ViewModeController hooks, and telemetry.
└── viewportGuides.js                  # Renders infinite shader floor/ortho grids and world XYZ axes using theme tokens, excluded from scene saves.
```

#### Interactive Viewport Tools (`src/tools/`)
```text
src/tools/
├── placementTool.js    # Spawns dragged models, prefabs, preset lights, and 1m preset shapes with surface & nearest-vertex snapping.
├── selectionTool.js    # Runs BVH/BatchedMesh raycasting on pointer selection (single & Ctrl/Cmd multi-select) and renders selection masks.
└── transformTool.js    # Drives interactive Translate/Rotate/Scale gizmo manipulation, Global/Local space toggling, and Shift+Drag duplication.
```

#### User Interface (`src/ui/`)
DOM overlay panels strictly styled via modular CSS importing theme custom properties from `src/ui/themes/`:
```text
src/ui/
├── assetPreviewRenderer.js                # Offscreen WebGL & 2D thumbnail generator with LRU caching for models, prefabs, HDR/EXR maps, and textures.
├── gpuTimer.js                            # Asynchronous WebGL EXT_disjoint_timer_query frame timer with bounded pending query ring.
├── panels/                                # Modular HUD control panels
│   ├── contentBrowser/                    # Extracted Content Browser helpers (entry filtering, marquee box select, asset drag source)
│   │   ├── browserDragSource.js
│   │   ├── browserEntries.js
│   │   └── browserMarquee.js
│   ├── editorTabs/                        # Auto-discovered EditorPanel tabs (drop in a module exporting `tabId` + `createTab`), listed A-Z
│   │   ├── inspectorPanel.js              # Inspector tab: auto-discovers and renders modular property sections for the active selection.
│   │   ├── renderPanel.js                 # Render tab: hosts collapsible render sections.
│   │   ├── inspectorSections/             # Sections auto-discovered inside InspectorPanel (A-Z)
│   │   │   ├── lightSection.js            # Edits light color, intensity, attenuation range, spotlight cone/penumbra, area dimensions, and shadow casting.
│   │   │   └── transformSection.js        # UE5-style Location/Rotation/Scale rows with axis scrubbers, uniform scale lock (resets to its default on New Scene), light scale lock, and per-row reset. Multi-selection scaling pivots on the selection centroid (the gizmo location), repositioning objects like the viewport Scale gizmo instead of scaling each object around its own origin.
│   │   └── renderSections/                # Sections auto-discovered inside RenderPanel (A-Z)
│   │       ├── depthBufferSection.js      # Toggles Reversed-Z / Standard-Z live (no restart). Defaults to Reversed-Z every launch and new scene unless unsupported.
│   │       └── viewportGuidesSection.js   # Toggles viewport grid and world XYZ axes visibility.
│   ├── settingSections/                   # Modular sub-sections auto-discovered inside SettingsPanel
│   │   ├── appearanceSection.js           # Controls active UI theme and global UI scale (80%–160%).
│   │   ├── contentBrowserSection.js       # Toggles per-format thumbnail previews (GLB, GLTF, Prefabs, HDR, EXR, Textures).
│   │   └── keybindsSection.js             # Displays and captures custom keyboard/mouse shortcut rebindings with reset support.
│   ├── shared/                            # Reusable HUD helpers shared across panels
│   │   ├── domHelpers.js                  # Shared editable-target detection, browser zoom, UI scale, HUD rect conversion, and selection lock helpers.
│   │   └── sectionHost.js                 # Shared `SectionHost`: A-Z section auto-discovery, lifecycle, and collapsible group builder for Inspector/Render/Settings.
│   ├── contentBrowserPanel.js             # Content drawer with hierarchy tree, category filters, relevance search, thumbnails, and drag-to-place. The hierarchy tree auto-compacts: only the root and the ancestors of the current folder stay expanded, and it re-compacts on navigation, content refresh, and page reload.
│   ├── editorPanel.js                     # Docked right-side panel hosting the resizable Hierarchy tree and tabbed Inspector / Render panes.
│   ├── hierarchyPanel.js                  # Scene outliner (manual order, no A-Z sort; Lighting fixed on top, World fixed at the bottom) for Lighting & World entities with multi-selection, inline rename, and drag-to-reorder of the selected entities within their own container.
│   ├── pieMenuPanel.js                    # Config-driven radial pie menus (Tab for panels, ` for camera projection).
│   ├── settingsPanel.js                   # Centered modal managing UI appearance, Content Browser preview formats, and keybinds.
│   ├── statsPanel.js                      # Displays real-time FPS, frame time, GPU time, draw calls, triangles, GPU, and GLSL versions.
│   ├── viewportGizmoPanel.js              # Non-interactive top-right 3D axis orientation indicator using theme tokens.
│   └── viewportToolbarPanel.js            # UE5-adapted top viewport toolbar (File, Gizmos, Space, Camera, Controller, View modes, Presets).
├── styles/                                # Modular CSS stylesheets strictly backed by CSS custom properties
│   ├── animations.css
│   ├── contentBrowser.css
│   ├── controls.css
│   ├── editor.css
│   ├── layout.css
│   ├── pieMenu.css
│   ├── settings.css
│   ├── stats.css
│   ├── tokens.css
│   └── toolbar.css
├── themes/                                # Built-in theme presets and runtime JSON theme manager
│   ├── themePresets/                      # Every JSON here is auto-discovered as a theme
│   │   ├── builtInDark.json               # Built-in dark CSS token preset.
│   │   └── builtInLight.json              # Built-in light CSS token preset.
│   └── themeManager.js                    # Discovers `themePresets/`, switches, installs, and uninstalls JSON themes via CSS variables.
├── uiConfigNormalizer.js                  # Normalizes UI scale, merges pie menus, and resets session-transient HUD state on startup/load.
└── uiManager.js                           # Mounts HUD panels, coordinates panel animations/docking, and bridges UI events.
```

#### Shared Utilities (`src/utils/`)
Stateless helper functions reused across modules:
```text
src/utils/
├── keyLabels.js        # Formats key combos for display (`AltLeft+KeyN` → `Alt+N`) and matches pointer chords.
├── bvhSetup.js         # Installs Three-mesh-BVH accelerated raycast prototype extensions cleanly.
├── disposal.js         # Stateless recursive helpers for disposing Three.js geometries, materials, and textures.
├── math.js             # Pure math helpers (`clamp`, `lerp`, `inverseLerp`, `easeOutCubic`, `roundToPrecision`, `wrap`, angle helpers).
├── numericScrubber.js  # Reusable UE5-style horizontal pointer-lock numeric drag scrubber for inputs and axis tags.
├── object.js           # Plain-object predicates and deep config merge helpers (`isPlainObject`, `deepMerge`).
├── sceneName.js        # Collision-free entity naming (`Name`, `Name.1`, `Name.2`, …) across SceneManager hierarchies.
└── themeColors.js      # Runtime CSS theme variable readers (`readThemeToken`, `readThemeColor`, `readThemeNumber`).
```

#### Scene & Spatial Management (`src/world/`)
```text
src/world/
├── presetLight.js      # Factory constructors for PointLight, SpotLight, DirectionalLight, and RectAreaLight with UE5-style YXZ rotation, configurable per-type `aimLocalDirection` (so all 3 axes steer directional lights), scene-fitted directional shadow frustum (`directionalShadowFit.js`), and locked scale.
├── presetShape.js      # Factory constructors for exact 1m geometric primitives (Cube, Sphere, Cylinder, Plane, Cone, Torus).
├── presetSpawner.js    # Handles `scene:spawnPresetLight` & `scene:spawnPresetShape` toolbar clicks (no drag): spawns at `presetSettings.clickSpawnPosition` (`[0, 0, 0]`, same origin as double-clicked `public/` models) with collision-free naming. Dragging still places by surface snap.
├── sceneManager.js     # Owns the active scene graph (Lighting & World groups), entity lifecycle, duplication, multi-selection, hierarchy reordering (`canReorder` / `reorderEntities`), backdrop sync, and material caching.
├── sceneSerializer.js  # Serializes (in hierarchy order) and restores .scene.json layouts and spawns .glb/.gltf/.prefab.json entities.
├── surfaceSnap.js      # Shared surface/vertex snapping helpers used by PlacementTool and TransformTool.
├── spatialIndex.js     # Exact BVH raycasting for picking/snapping (incl. BatchedMesh) and mesh-triangle (complex) movement collision for Walk/Drone (`resolveSphere`, `collisionRaycast`, `resolveWalk`).
```

### 6. Controls & Rebindable Action Contract (`src/engine/inputManager.js` & `src/config/keybinds.json`)

All camera controllers, viewport tools, and UI panels query **logical action IDs** from `InputManager` rather than hardcoded key literals. Default bindings live in `src/config/keybinds.json` and can be overridden at runtime via `settings:keybindsChanged`. Mouse bindings use **LMB**, **RMB**, and **Alt**-modified gestures (avoiding **MMB** for full laptop touchpad support).

#### Cursor & Controller Behavior Rules

* **Surveyor (`surveyorController.js`):**
  * Hybrid **Orbit** and **Fly** camera with smooth roll recovery (`rollRecoverySpeed`).
  * **Orbit State (`RMB` Released):**
    * Cursor remains free for gizmo interaction.
    * **Unselected (`target === null`):** `Alt + RMB Drag` locks cursor to pan screen plane (`fallbackPanDistance`); `Alt + LMB Drag`, `Alt + Scroll` / pinch, and `F` are inactive.
    * **Selected:** `Alt + LMB Drag` orbits target (`orbitSpeed`); `Alt + RMB Drag` pans camera and target (`panSpeed`); `Alt + Scroll` / pinch dollies (`dollySpeed`, accelerated by `Shift`); `F` frames selection (`defaultFocusDistance`).
  * **Fly State (`RMB` Held without `Alt`):**
    * Captures/hides cursor for free-look (`RMB` + move) with `WASD` planar move, `E`/`Q` vertical move, `Shift` sprint, and `Alt` precision.
    * Releasing `RMB` restores Orbit state and cursor.
* **Drone (`droneController.js`):**
  * Quadcopter flight physics with velocity inertia (`horizontalAccel`, `verticalAccel`, `horizontalDrag`, `verticalDrag`) and angular damping.
  * Sprint/slow (`Shift` / `Alt`) are throttle changes: the multiplier eases (`speedScaleResponse`) and over-speed bleeds off softly (`overspeedDamping`) instead of clipping.
  * Pitch/roll attitude is a damped spring (`tiltResponsiveness`, `tiltDamping`) that leans toward the commanded thrust (`tiltAccelWeight`) and velocity, normalised to fixed sprint-level references, plus yaw-turn banking (`maxTiltDeg`). Sphere collision bounce uses `collisionRadius`, `collisionBounce`.
  * Thrusts along local forward, right, and tilted rotor `up` vector (`E`/`Q`).
  * Requests pointer lock on activation and `LMB` click, or looks while `RMB` is held (`Esc` releases pointer lock).
* **Walk (`walkController.js`):**
  * First-person gravity movement (`WASD`, `Space` jump when grounded via `spatialIndex.resolveWalk`) with roll recovery. Horizontal velocity accelerates/decelerates (`acceleration`, `deceleration`, reduced mid-air by `airControl`) instead of snapping to full speed; reversing against current momentum brakes `turnAroundBoost`× harder so turning back reads as a firm stop instead of a slide. Holding `Space` keeps jumping with a `jumpCooldown` delay after each landing so the landing bob can settle.
  * Crouch (`camera.crouch`, default `CapsLock`) is a **toggle**, not hold: press once to crouch, again to stand. The eye height eases (`crouchSpeed`) between `eyeHeight` and `eyeHeight × crouchEyeHeightRatio` (default 0.6), and movement speed is scaled by `crouchSpeedMultiplier` (default 0.55). Standing up is refused while collision geometry is overhead, so the player stays crouched under low ceilings. Crouch state resets to standing when Walk mode is (re)activated.
  * No virtual `y = 0` floor; free-falls until the mesh collision resolves a surface.
  * Camera feel (`walk.bob`): footfall-synced vertical bounce + lateral sway + roll/pitch, driven by *actual* post-collision speed (no bobbing against walls). Cadence and amplitude come from the `bob.gaits` keyframes (`speedRatio` = speed ÷ `moveSpeed`, `stepsPerSecond`, `amplitude`; defaults ≈ walk/`Alt` 1.9, run 2.7, sprint 3.4 steps/s) interpolated and smoothed (`cadenceSmoothing`), so cadence rises sub-linearly like a real gait: walking is not slowed-down jogging and sprinting is not a fast-forwarded run.
  * Inertia reaction: horizontal acceleration pitches the head forward when pushing off and back when braking or turning around, rolls into lateral acceleration, and lags the head slightly opposite to the push (`inertiaPitchDegPerAccel`, `inertiaRollDegPerAccel`, `inertiaHeadLagMeters`, clamped by `maxInertiaLeanDeg` / `maxHeadLag`, weaker mid-air via `airInertiaScale`).
  * Jump / landing: damped-spring takeoff dip and landing impact scaled by fall speed (`landImpulseScale`, `maxLandImpulse`, `landPitchPerMeter`), plus a hard landing sheds forward speed (`landSpeedLoss`). Also idle breathing and strafe lean. The bob is a visual offset removed before collision each frame; set `bob.enabled = false` to disable.
  * Requests pointer lock on activation and `LMB` click, or looks while `RMB` is held (`Esc` releases pointer lock).
* **FOV Zoom & Recovery (`baseController.js`):**
  * Holding `C` (`camera.zoomIn`) or `Z` (`camera.zoomOut`) moves the FOV *target* (`fovZoomSpeed`, clamped to `minFov`–`maxFov`); `PawnManager` eases the real lens toward it (`camera.fovSmoothSpeed`), so zoom never snaps.
  * `X` (`camera.zoomReset`) eases back to the default FOV, only while flying (Surveyor `RMB` fly), in Drone, or in Walk, like `C`/`Z`. In Surveyor orbit it does nothing, so `X` stays free for the section cut tool. Toolbar FOV slider edits stay instant.

#### Default Action Bindings (`src/config/keybinds.json`)

| Category | Logical Action ID | Default Input(s) | Behavior |
| :--- | :--- | :--- | :--- |
| **Scene File** | `scene.new` | `Alt + N` | Behaves like a page refresh (works from any camera mode, asks for confirmation): clears the scene, resets title, lighting, game clock, camera (mode, projection, FOV, transform), tools, gizmo mode/space, Inspector Uniform scale toggle, view mode, render/depth settings, viewport guides, Content Browser, Hierarchy state, and every HUD panel/layout value (visibility, HUD-hidden, editor width/tab, toolbar, stats, gizmo). Persisted preferences (theme, UI scale, animations, keybinds) are kept. |
| | `scene.load` | `Alt + O` | Opens native file picker to load a `.scene.json` file from disk (**Surveyor** mode). Once a valid file is picked, the viewport is refreshed exactly like **New Scene** (camera, lighting, clock, tools, gizmo, view mode, render settings, HUD layout) before the scene loads; cancelling the picker changes nothing. Double-clicking a `.scene.json` in the Content Browser refreshes the viewport the same way (`scene:resetForLoad`). |
| | `scene.save` | `Alt + S` | Saves the current scene layout to `public/` via `/__scene/save` (**Surveyor** mode). |
| | `scene.delete` | `Delete` | Deletes all currently selected entities inside **Lighting** or **World**. |
| **Mode Switching** | `camera.mode.surveyor` | `1` | Switch active controller to **Surveyor** (Hybrid Orbit/Fly). |
| | `camera.mode.drone` | `2` | Switch active controller to **Drone**. |
| | `camera.mode.walk` | `3` | Switch active controller to **Walk**. |
| **View Modes** | `view.mode.1` | `4` | Switch viewport view mode to **Lit**. |
| | `view.mode.2` | `5` | Switch viewport view mode to **Unlit**. |
| | `view.mode.3` | `6` | Switch viewport view mode to **Wireframe**. |
| | `view.mode.4` | `7` | Switch viewport view mode to **Lighting**. |
| | `view.mode.5` | `8` | Switch viewport view mode to **Reflection**. |
| **Transform Gizmo** | `gizmo.none` | `Q` | Hides transform gizmo handles when `RMB` fly is not held (**Surveyor** mode). |
| | `gizmo.translate` | `W` | Activates Locate gizmo when `RMB` fly is not held (**Surveyor** mode). This is the default gizmo on startup and after New Scene (`gizmo.mode` in `uiSettings.json`). |
| | `gizmo.rotate` | `E` | Activates Rotation gizmo when `RMB` fly is not held (**Surveyor** mode). |
| | `gizmo.scale` | `R` | Activates Scale gizmo when `RMB` fly is not held (**Surveyor** mode). |
| | `gizmo.snapGrid` | `Ctrl` (hold) | While dragging a Locate handle, snaps movement to steps of the **Snap Grid Multiplier** (Settings → Gizmo, default `0.01` m). The centre handle snaps onto other objects' surfaces and vertices only (no ground snapping). |
| | `gizmo.toggleSpace` | `T` | Toggles gizmo coordinate space between **Global** and **Local**. With multiple objects selected, **Local** orients the gizmo (and its drag axes) to the primary object, i.e. the last selected one. |
| | `gizmo.duplicate` | `Shift + LMB Drag` | Clones selected entities in place when dragging a gizmo handle. |
| **Surveyor Orbit** | `camera.orbit.modifier` | `Alt` | Activates Orbit manipulation when `RMB` fly is not active. |
| | `camera.orbit.rotate` | `Alt + LMB Drag` | When an object is selected, hides/locks cursor and orbits around the target; does nothing when unselected. |
| | `camera.orbit.pan` | `Alt + RMB Drag` | Hides/locks cursor; pans camera (using `fallbackPanDistance`) or selected-object pivot across screen plane (`Shift` accelerates). |
| | *(Wheel / Pinch Dolly)* | `Alt + Scroll` / Alt + touchpad Pinch | When an object is selected, dollies camera near/far around target (`Shift` accelerates); does nothing when unselected. Touchpad pinch (reported by browsers as `Ctrl + wheel`) is forwarded to the Surveyor instead of dropped; `zoomOnlyInFly` now only gates the `C`/`Z` FOV keys. |
| | `camera.focus` | `F` | Frames the active selection at `defaultFocusDistance` or current distance (only active when an object/prefab is selected). |
| **Fly / Drone / Walk** | `camera.fly.engage` / `camera.look` | `RMB` / Pointer Lock | Engages Fly mode in **Surveyor** (`RMB` without `Alt`) or rotates camera yaw/pitch while pointer is locked or `RMB` is held (**Drone**/**Walk**). |
| | `camera.moveForward` | `W` | Moves forward. |
| | `camera.moveBackward` | `S` | Moves backward. |
| | `camera.moveLeft` | `A` | Strafes left. |
| | `camera.moveRight` | `D` | Strafes right. |
| | `camera.moveUp` | `E` | Ascends vertically (**Surveyor Fly**) or thrusts along local rotor up-vector (**Drone**). |
| | `camera.moveDown` | `Q` | Descends vertically (**Surveyor Fly**) or thrusts downward along local rotor up-vector (**Drone**). |
| | `camera.zoomIn` | `C` | Zooms in by narrowing camera FOV (`fovZoomSpeed`); recovers to `defaultFov` on release (held while in **Surveyor Fly**). |
| | `camera.projection.toggle` | `Y` | Toggles **Perspective** / **Orthographic** camera projection. |
| | `camera.zoomOut` | `Z` | Zooms out by widening camera FOV (`fovZoomSpeed`); recovers to `defaultFov` on release (held while in **Surveyor Fly**). |
| | `camera.jump` | `Space` | Jumps when grounded (**Walk** mode only). |
| | `camera.crouch` | `CapsLock` | Toggles crouch on/off (**Walk** mode only); lowers eye height and slows movement. Rebindable in Settings › Keybinds. |
| | `camera.sprint` | `Shift` | Applies per-mode `sprintMultiplier` to movement speed (and Surveyor pan/dolly speed) while held. |
| | `camera.slow` | `Alt` | Applies per-mode `slowMultiplier` to movement speed while held. |
| **Selection** | `selection.additive` | `Ctrl` | Modifier for additive (toggle) selection in the viewport and Hierarchy. |
| | `selection.range` | `Shift + LMB` | Hierarchy: selects every row between the last clicked row and the clicked row. |
| **Viewport Tools** | `tool.select` | `LMB` | Raycasts and selects mesh via `selectionTool.js` in **Surveyor** (`Ctrl/Cmd + LMB` for multi-select), or re-locks cursor in **Drone**/**Walk**. |
| | `tool.measure` | `M` | Toggles two-point surface distance tool (`measurementTool.js`). |
| | `tool.sectionCut` | `X` | Toggles interactive clipping plane (`sectionCutTool.js`, **Surveyor** mode only). |
| | `tool.cancel` | `Esc` | Releases cursor lock in **Drone**/**Walk**, cancels active drag, or clears selection/target in **Surveyor**. |
| **UI & Panels** | `ui.pie.panels` | `Tab` | Opens radial pie menu to toggle **Statistics**, **Gizmo**, **Editor Panel**, **Viewport Toolbar**, and **Settings**. |
| | `ui.pie.camera` | `` ` `` | Opens radial pie menu to switch camera projection (**Perspective** / **Orthographic**). |
| | `ui.toggleHud` | `H` | Toggles Game Mode (hides/shows all HUD panels and viewport guides). |
| | `ui.toggleContentBrowser` | `Ctrl + Space` | Toggles Content Browser drawer (forces Surveyor mode on open; closes on viewport LMB/RMB click). |

#### Inspector Scale Behavior (`transformSection.js` + `transformTool.js`)
* Viewport Scale gizmo and Inspector scale fields share the same pivot: the selection centroid. With a single object this is its own origin; with multiple objects, offsets from the centroid are scaled too, so the group scales toward the gizmo location.
* Multi-selection scrubbing derives from the drag-start snapshot each tick, so repeated updates never accumulate drift.
* The **Uniform** toggle is synced to the Scale gizmo (`inspector:uniformScaleChanged`) and returns to its configured default on `scene:new`, same as a page refresh.

#### Gizmo Space Behavior (`transformTool.js`)
* **Global** uses world axes for any selection size.
* **Local** with one object uses that object's world orientation. With several objects it uses the **primary** object (the last one selected) for the gizmo orientation, drag plane, and axis constraints.
* Multi-selection pivots stay on the selection centroid; Rotate spins the group around the chosen local axis, and Scale stretches offsets along the local axes so the group scales in the same frame the gizmo shows.

#### Hierarchy Ordering Rules (`hierarchyPanel.js` + `sceneManager.js`)
* Rows are shown in real container order (no A-Z sorting). New entities and lights always append at the **bottom** of their container.
* The two top-level containers have a **fixed display position**: **Lighting** is always on top and **World** always at the bottom (display-only; the scene graph order and saved scenes are unaffected).
* **Lighting** and **World** are separate containers. Drag the selected entities to reorder them; the drop line shows before/after the target row, and dropping on empty space below sends them to the bottom.
* Reordering is only allowed when every dragged entity lives in the same container. A mixed selection (e.g. one light + one world object) cannot be dragged, and entities cannot be dropped across containers.
* Order is saved and restored with `.scene.json` (entities are written in hierarchy order).

#### Collision Architecture (`src/world/spatialIndex.js`)
* **Complex collision only:** Walk and Drone collide against the **render mesh triangles themselves** (UE5 "Use Complex Collision As Simple"). There is no separate collision asset, no auto-generated hulls and no collision config file, so the collision always matches exactly what is drawn.
* **Sources:** every mesh under the World group (presets, plain meshes) via its `MeshBVH`, plus every batched GLB/GLTF instance through `BatchPoolManager.forEachActiveCollider` (shared per-geometry BVH + the instance `matrixWorld`). The collider list is rebuilt lazily after `scene:changed`; each collider caches its inverse matrix and world AABB and refreshes them only when its `matrixWorld` changes, so gizmo drags and Inspector edits are picked up automatically.
* **Sphere push-out (`resolveSphere`):** the query sphere is tested against the BVH with `shapecast`. Bounds are culled in world space (local node box transformed by `matrixWorld`), then each candidate triangle is transformed to world space, the closest point on the triangle is found, and the sphere is pushed out along (centre − closest point) so it slides along walls and slopes. Up to `spatialIndex.collisionIterations` passes resolve several overlapping triangles. World-space triangles make uniform, non-uniform and mirrored scale exact with no extra handling.
* **Ray casts (`collisionRaycast`):** the ray is moved into each collider's local space and cast with `raycastFirst` using `DoubleSide`, so back faces collide too (Walk ground snap and crouch headroom probes). Expects a unit-length direction. `SpatialIndex.raycast` is the separate picking/snapping path.
* **Walk:** `resolveWalk` pushes a waist-height sphere out of walls, then snaps the feet to the surface found by a downward `collisionRaycast`.
* **Opt-out:** set `object.userData.collisionProfile = 'none'` to exclude an object; hidden objects (`visible = false`) are skipped.
* **Trade-offs:** collision cost follows triangle count near the player (BVH-culled), meshes are treated as double-sided surfaces rather than solid volumes (a sphere that ends up fully inside a closed mesh is pushed to the nearest surface), and a very fast-moving sphere can tunnel through thin geometry.

## Development Progress

### Application Source Code (`src/`)
**Implemented Modules (Refactored Architecture):** `101 / 101` active files (`TimeOfDaySystem` & `ViewModeController` ship as ready-to-extend scaffolds)

| Module | Active Files | Role |
| :--- | :---: | :--- |
| `src/app/` | 6 | Bootstrap wiring, scene/content action controllers, shell HTML & CSS entry |
| `src/config/` | 14 | Externalized user & engine configuration schemas (`*.json`) |
| `src/engine/` | 8 | Frame loop, `GameClock` (`timeScale`/pause), `ConfigStore`, `InputManager`, `AssetResolver`, GPU tracking |
| `src/pawn/` | 5 | Camera rig (`PawnManager`) & Surveyor / Drone / Walk navigation controllers |
| `src/rendering/` | 13 | `RenderPipeline`, batching compiler/pool, `LightingRig`, prepared `TimeOfDaySystem`, prepared `ViewModeController`, `SelectionOutlinePass`, `GizmoGuides`, `ViewportGuides` |
| `src/tools/` | 3 | `SelectionTool`, `PlacementTool`, `TransformTool` |
| `src/ui/` | 38 | HUD panels, `gpuTimer`, `uiConfigNormalizer`, shared panel helpers, modular CSS, and JSON theme engine |
| `src/utils/` | 7 | Pure math, object merge, theme readers, BVH setup, disposal, naming, numeric scrubber |
| `src/world/` | 6 | `SceneManager`, `SceneSerializer`, `SpatialIndex`, `PresetLight`, `PresetShape`, `PresetSpawner` |

### Engine Content (`public/engineContent/`)
**Overall Progress:** `0 / 4` (**0.00%**)

| Directory | Assigned NRP | Status |
| :--- | :---: | :---: |
| `public/engineContent/starterPack/environments/` | `TBD` | Pending |
| `public/engineContent/starterPack/models/` | `TBD` | Pending |
| `public/engineContent/starterPack/prefabs/` | `TBD` | Pending |
| `public/engineContent/starterPack/scenes/` | `TBD` | Pending |
