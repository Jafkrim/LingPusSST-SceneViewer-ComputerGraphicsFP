// Serializes the live world state back into a .scene.json payload, preserving container child order.
import { serializeLightProps } from '../lib/lightSync.js';
import { transformRead }       from '../lib/transformKeep.js';

export const activate = (ctx, { store }) => ({
  serialize() {
    const decimals = ctx.settings.get('decimals');

    // Preserve hierarchy child order inside LightingRig & WorldEntities so user reordering survives save/load.
    const orderedIds = [];
    const seen       = new Set();
    for (const root of [store.roots?.lighting, store.roots?.entities]) {
      for (const child of root?.children ?? []) {
        const id = child.userData?.entityId;
        if (id && store.entities.has(id) && !seen.has(id)) {
          seen.add(id);
          orderedIds.push(id);
        }
      }
    }
    for (const id of store.entities.keys()) {
      if (!seen.has(id)) orderedIds.push(id);
    }

    const entities = orderedIds.map((id) => {
      const { data, object } = store.entities.get(id);
      let asset = data.asset !== undefined ? structuredClone(data.asset) : undefined;
      if (object?.isLight) {
        const lightProps = serializeLightProps(object);
        asset = { ...(asset ?? { type: 'light', lightType: object.userData?.presetType ?? 'point' }), ...lightProps };
      } else if (object?.userData?.isCameraPreset && object.userData.cameraPreset) {
        asset = { type: 'camera', ...structuredClone(object.userData.cameraPreset) };
      }
      return {
        id       : data.id,
        name     : object.name || data.name || data.id,
        category : data.category,
        ...(asset !== undefined && { asset }),
        transform: transformRead(object, decimals),
        metadata : structuredClone(data.metadata ?? {}),
      };
    });

    return {
      version : store.schemaVersion,
      name    : store.info.name ?? '',
      ...(store.info.hdri ? { environment: store.info.hdri } : {}),
      entities,
    };
  },
});
