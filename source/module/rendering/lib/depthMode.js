// Switches a live WebGLRenderer between Reversed-Z and Standard-Z without recreating the WebGL context.
export function depthModeCreate(renderer) {
  const supported = Boolean(renderer.extensions?.has?.('EXT_clip_control'));
  let liveBroken = false;
  const shadowCamMemo = new WeakMap();

  const canSwitchLive = () =>
    supported &&
    !liveBroken &&
    typeof renderer.state?.buffers?.depth?.setReversed === 'function' &&
    renderer.capabilities != null;

  const current = () => Boolean(renderer.capabilities?.reversedDepthBuffer);

  function syncCamera(camera, enabled = current()) {
    if (!camera || camera.reversedDepth === enabled) return;
    camera._reversedDepth = enabled;
    camera.updateProjectionMatrix?.();
  }

  function invalidateMaterials(scene) {
    scene?.traverse?.((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) if (m) m.needsUpdate = true;
    });
    if (scene && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
  }

  function refreshShadows(scene, enabled) {
    scene?.traverse?.((obj) => {
      const shadow = obj.isLight ? obj.shadow : null;
      if (!shadow) return;
      const cam = shadow.camera;
      if (cam) {
        if (!shadowCamMemo.has(cam)) shadowCamMemo.set(cam, cam.reversedDepth === true);
        syncCamera(cam, enabled ? shadowCamMemo.get(cam) : false);
      }
      shadow.map?.dispose?.();
      shadow.map = null;
      shadow.mapPass?.dispose?.();
      shadow.mapPass = null;
    });
  }

  function apply(enabled, { cameras = [], scene = null } = {}) {
    const target = Boolean(enabled) && supported;
    if (target === current()) return current();
    if (!canSwitchLive()) return current();
    try {
      renderer.capabilities.reversedDepthBuffer = target;
    } catch {
      return current();
    }
    renderer.state.buffers.depth.setReversed(target);
    for (const cam of cameras) syncCamera(cam, target);
    invalidateMaterials(scene);
    refreshShadows(scene, target);
    if (renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
    return target;
  }

  function verifyAfterRender(camera, expected, scene) {
    if (liveBroken || !camera || camera.reversedDepth === expected) return false;
    liveBroken = true;
    renderer.capabilities.reversedDepthBuffer = true;
    renderer.state.buffers.depth.setReversed(true);
    syncCamera(camera, true);
    invalidateMaterials(scene);
    return true;
  }

  return {
    get supported()     { return supported; },
    get canSwitchLive() { return canSwitchLive(); },
    get current()       { return current(); },
    apply,
    syncCamera,
    verifyAfterRender,
  };
}
