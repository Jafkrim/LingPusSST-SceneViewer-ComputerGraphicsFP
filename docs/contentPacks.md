# Content Packs

How scenes and assets are organized, accepted, identified, and written.

## Layout

Path rule: `content/<source>/<pack>/<folder>/...`

| Source | Tracked in git | App access |
| :--- | :--- | :--- |
| `engineContent` | Yes | Writable in the dev server (`writable` in its source settings). The dev team saves shared scenes here and commits them. Set `writable` to `false` for a release. |
| `userContent` | No (git-ignored) | Writable. Scenes saved from the editor land here. |

A pack contains these folders:

| Folder | Accepted files |
| :--- | :--- |
| `audio/` | `.m4a` `.mp3` `.ogg` `.wav` |
| `environments/` | `.exr` `.hdr` |
| `models/` | Any extension listed in `.gitattributes` (`glb`, `gltf`, `bin`, ...) |
| `prefabs/` | `*.prefab.json` |
| `scenes/` | `*.scene.json` |
| `thumbnails/` | `.jpg` `.jpeg` `.png` `.webp` (scene card picture) |

The full directory tree is in [Project Structure](projectStructure.md#content).

## Acceptance Rule

A file is accepted when its folder allows its suffix, or when its extension is allowed for the folder **and** listed in `.gitattributes`.

`.gitattributes` extension list: `m4a mp3 ogg wav exr hdr jpg jpeg png webp bin glb gltf`.

To support a new asset file type, add the extension to `.gitattributes` and to `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`).

## Add a Pack

1. Create the folder `content/<source>/<pack>/`.
2. Add `pack.json` with the keys below.
3. Add content into the pack folders.

| `pack.json` key | Meaning |
| :--- | :--- |
| `id` | Pack id. Must not contain `:`. |
| `name` | Display name |
| `version` | Pack version |
| `defaultScene` | Path inside the pack |
| `thumbnail` | Path inside the pack |

A scene written by the editor to a missing pack creates the pack automatically. See [Vite Tooling](viteTooling.md#guards).

## Scene File

File name: `*.scene.json`.

```text
{ version, name, environment?, entities: [{ id, name, category, asset?: { type, ... }, transform: { position, rotation?, scale? }, metadata }] }
```

| Field | Rule |
| :--- | :--- |
| `version` | Must equal `schemaVersion` (world setting) |
| `entities[].category` | The category `playerStart` (setting `spawnCategory`) marks the spawn point |
| `entities[].asset.type` | Name of a `world/entity` plugin (`light`, `model`, `prefab`) |

If a scene needs a new asset type, add the `world/entity` plugin first, and a `collider` plugin if the default is not right. See [Extending the Engine](extendingEngine.md).

## Scene Identity

- Scene id: `<pack id>:<scene name>`. Example: `lingPusITS:lingpus-2026`.
- Neither the pack id nor the scene name may contain `:`.

## Writing From the Editor

The Save dialog lists every pack of a writable source (the source `label` and `notice` are shown). Save writes the open scene in place, Save As asks for pack and name and confirms an overwrite. A scene name allows letters, digits, `_` and `-`, with `/` for folders. Editor saves go through `PUT /content-write/<source>/<pack>/<scene name>.scene.json` in the dev server. Name and size limits are in [Vite Tooling](viteTooling.md#guards).
