/**
 * Switches a live WebGLRenderer between Reversed-Z and Standard-Z without recreating it.
 * Owns every depth-mode side effect so RenderPipeline only asks "which mode?":
 * clip-control + depth func/clear (renderer state), shader defines (capabilities + material
 * recompile), per-camera projection matrices and shadow-map refresh.
 */
export class DepthModeController {
  constructor(renderer) {
    this.renderer = renderer;
    this.supported = Boolean(renderer.extensions?.has?.('EXT_clip_control'));
    this.liveBroken = false;
    this._shadowCamMemo = new WeakMap();
  }

  /** True when this three build exposes the hooks needed to flip depth mode on a running renderer. */
  get canSwitchLive() {
    return (
      this.supported &&
      !this.liveBroken &&
      typeof this.renderer.state?.buffers?.depth?.setReversed === 'function' &&
      this.renderer.capabilities != null
    );
  }

  get current() {
    return Boolean(this.renderer.capabilities?.reversedDepthBuffer);
  }

  /** @returns {boolean} the mode actually in effect afterwards. */
  apply(enabled, { cameras = [], scene = null } = {}) {
    const target = Boolean(enabled) && this.supported;
    if (target === this.current) return this.current;
    if (!this.canSwitchLive) return this.current;

    try {
      this.renderer.capabilities.reversedDepthBuffer = target;
    } catch {
      return this.current;
    }
    this.renderer.state.buffers.depth.setReversed(target);

    for (const camera of cameras) this.syncCamera(camera, target);
    this._invalidateMaterials(scene);
    this._refreshShadows(scene, target);
    this.renderer.shadowMap.needsUpdate = true;
    return target;
  }

  /**
   * Call after a frame is rendered. If three re-forced the camera into a mode that differs from the one we
   * applied, live switching is unreliable on this build: restore Reversed-Z and stop switching live.
   * @returns {boolean} true when it had to fall back.
   */
  verifyAfterRender(camera, expected, ctx) {
    if (this.liveBroken || !camera || camera.reversedDepth === expected) return false;
    this.liveBroken = true;
    this.renderer.capabilities.reversedDepthBuffer = true;
    this.renderer.state.buffers.depth.setReversed(true);
    this.syncCamera(camera, true);
    this._invalidateMaterials(ctx?.scene);
    return true;
  }

  /** three only reads `reversedDepth` from the camera; keep every camera on the live mode. */
  syncCamera(camera, enabled = this.current) {
    if (!camera || camera.reversedDepth === enabled) return;
    camera._reversedDepth = enabled;
    camera.updateProjectionMatrix?.();
  }

  /**
   * Shadow cameras are owned by three and only ever flipped on; pin them to the live mode (remembering
   * the original so Reversed-Z restores exactly what three had) and rebuild shadow maps in the new mode.
   */
  _refreshShadows(scene, enabled) {
    scene?.traverse?.((obj) => {
      const shadow = obj.isLight ? obj.shadow : null;
      if (!shadow) return;
      const cam = shadow.camera;
      if (cam) {
        if (!this._shadowCamMemo.has(cam)) this._shadowCamMemo.set(cam, cam.reversedDepth === true);
        this.syncCamera(cam, enabled ? this._shadowCamMemo.get(cam) : false);
      }
      shadow.map?.dispose?.();
      shadow.map = null;
      shadow.mapPass?.dispose?.();
      shadow.mapPass = null;
    });
  }

  _invalidateMaterials(scene) {
    scene?.traverse?.((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) if (m) m.needsUpdate = true;
    });
    if (scene) this.renderer.shadowMap.needsUpdate = true;
  }
}
