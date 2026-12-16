# Project Overview

What the project is, what it ships with, and the rules its code follows.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## What It Is

- Loads a scene file (`*.scene.json`) from a content pack (`engineContent` or writable `userContent`).
- Player walks the scene in first person with hybrid capsule collision + gait/inertia/landing camera feel.
- Full Editor mode: docked workspace (`toolbar`, `sidebar` with Hierarchy/Inspector/Render/Scene tabs, `contentBrowser` with live asset previews & click/drag placement, `stats` FPS/CPU/GPU/draw telemetry, `viewportGizmo` axis cube), transform gizmos (`select`, `translate`, `rotate`, `scale`), multi-camera editing (`surveyor` orbit/pan/zoom, `drone` free-fly, hybrid `walk`) with Perspective/Orthographic toggle (`Y`), 6 viewport view modes (`lit`, `unlit`, `wireframe`, `lighting`, `reflection`, `collision`) + live Reversed-Z toggle, and scene saving directly to `content/userContent/` packs (`content-write`) or local `.scene.json` download.
- Everything visible or tunable is a **module** or **plugin**, found by folder scanning.
- Every default value is a settings file. The engine has no hardcoded content.
- Stack: Three.js (`three`), `three-mesh-bvh` (collision queries), Vite (dev server + build-time scanning). Plain JavaScript modules, no framework.

## Design Rules

| Rule | How the code does it |
| :--- | :--- |
| Manageable | One purpose per file. File name says what/where + what it does. |
| Modular | Feature = folder. Plugin = file. Nothing is registered by hand: scanners find them. |
| Scalable | Add a file, not an edit. No host, list or manifest changes when adding a plugin. |
| Configurable | Every number, name, color, key, selector is in a `*Settings.js`. User changes saved as a diff in `saved/config/`. Settings screen is generated from `ui` descriptions. |
| No hardcode | `ctx.settings.get(name)` only. Reading an unknown name throws. |
| Strict separation of concern | Layers with import rules, enforced by `npm run check`. Features talk only through services, bus and parts. |

---

Previous: [README](../README.md) | Next: [Engine Runtime](engineRuntime.md) | [Documentation index](../README.md#documentation)
