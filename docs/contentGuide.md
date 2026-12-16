# Content Guide

How to add scenes, models and other assets to a content pack.

This page is part of the LingPusSST Scene Viewer documentation. Start at the [README](../README.md).

## Add Content

- Drop the file into the right folder of a pack: `content/<source>/<pack>/<folder>/`.
- New pack: create the folder + `pack.json` (`id`, `name`, `version`, `defaultScene`, `thumbnail`). `defaultScene` and `thumbnail` are paths inside the pack.
- Scene file `*.scene.json`: `{ version, name, environment?, entities: [{ id, name, category, asset?: { type, ... }, transform: { position, rotation?, scale? }, metadata }] }`.
  - `version` must equal `schemaVersion` (world setting).
  - Entity with `category` = `playerStart` (setting `spawnCategory`) marks the spawn point.
  - `asset.type` = name of an `world/entity` plugin (`box`, `shape`, `light`, `model`, `prefab`).
- Scene needs a new asset type -> add the `world/entity` plugin first (and a `collider` if the default is not right).
- Scene id = `<pack id>:<scene name>`. Neither may contain `:`.

---

Previous: [Plugin Reference](pluginReference.md) | [Documentation index](../README.md#documentation)
