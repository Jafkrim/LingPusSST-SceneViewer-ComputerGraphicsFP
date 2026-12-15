# Adding Content

[← Back to README](../README.md)

## Add a file to a pack

Drop it into the right folder: `content/<source>/<pack>/<folder>/`. Allowed folders and extensions are listed in [Project Structure](projectStructure.md#content).

## Create a new pack

Create the folder and a `pack.json`:

| Key | Meaning |
| :--- | :--- |
| `id` | Pack id (example `lingPusITS`) |
| `name` | Display name |
| `version` | Pack version |
| `defaultScene` | Path inside the pack |
| `thumbnail` | Path inside the pack |

## Scene file

`*.scene.json`, real example from the shipped pack:

```json
{
  "version": 1,
  "name": "Sandbox",
  "entities": [
    { "id": "start", "name": "PlayerStart", "category": "playerStart",
      "transform": { "position": [0, 0, 6], "rotation": [0, 0, 0] }, "metadata": {} },
    { "id": "crate1", "name": "Crate", "category": "prop",
      "asset": { "type": "box", "size": [1, 1, 1], "color": "#b5651d" },
      "transform": { "position": [0, 0.5, 0] }, "metadata": {} }
  ]
}
```

Shape: `{ version, name, entities: [{ id, name, category, asset?: { type, size?, color?, collision? }, transform: { position, rotation? }, metadata }] }`.

Rules:

- `version` must equal `schemaVersion` (world setting).
- An entity with `category` = `playerStart` (setting `spawnCategory`) marks the spawn point.
- `asset.type` is the name of a `world/entity` plugin.
- A scene that needs a new asset type needs the `world/entity` plugin first (and a `collider` if the default is not right).

## Scene id

`<pack id>:<scene name>`. Neither part may contain `:`. Example: `lingPusITS:lingpus-2026`.

## New asset file type

Add the extension to `.gitattributes` and to `source/config/viteSettings.js` (`contentScan.folders`, optional `mime`). One line each.
