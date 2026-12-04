// Removes a three.js object from its parent and frees what it owns: geometry, materials, their textures, and anything with dispose() (lights).
// Shared resources (a geometry or material used by several meshes) must be disposed by whoever created them, not through here.
export function objectDispose(root) {
  root.removeFromParent();

  root.traverse((node) => {
    node.geometry?.dispose();

    for (const material of [node.material].flat()) {
      if (!material) continue;
      for (const value of Object.values(material)) value?.isTexture && value.dispose();
      material.dispose();
    }
    node.dispose?.();
  });
}
