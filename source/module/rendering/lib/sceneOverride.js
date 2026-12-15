// Shared non-guide mesh material swap helper for viewport view modes and rendering styles.
// Never disposes caller-owned or cached materials on restore() unless disposeOnRestore is explicitly true.
export function isSceneGuide(obj) {
  for (let n = obj; n; n = n.parent) {
    if (n.userData?.isViewportGuide || n.userData?.isGizmo || n.userData?.isSky) return true;
  }
  return Boolean(obj.material?.isShaderMaterial);
}

export function materialSwapCreate() {
  const saved = [];

  return {
    apply(scene, makeMaterial, { disposeOnRestore = false } = {}) {
      saved.length = 0;
      if (!scene) return;
      scene.traverse((obj) => {
        if ((!obj.isMesh && !obj.isBatchedMesh) || !obj.visible || isSceneGuide(obj)) return;
        const original = obj.material;
        const next     = makeMaterial(obj, original);
        if (!next || next === original) return;
        saved.push({ obj, original, created: disposeOnRestore ? next : null });
        obj.material = next;
      });
    },
    restore() {
      for (let i = saved.length - 1; i >= 0; i -= 1) {
        const { obj, original, created } = saved[i];
        obj.material = original;
        if (created) {
          if (Array.isArray(created)) created.forEach((m) => m?.dispose?.());
          else created.dispose?.();
        }
      }
      saved.length = 0;
    },
  };
}
