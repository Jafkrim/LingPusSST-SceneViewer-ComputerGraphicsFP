/**
 * Base contract for diagnostic viewport view-mode strategies (Lit, Unlit, Wireframe, Lighting, Reflection, Collision).
 */
export class BaseViewMode {
  constructor({ id, label = id } = {}) {
    this.id = id;
    this.label = label;
    this.active = false;
  }

  activate(_ctx) {
    this.active = true;
  }

  deactivate(_ctx) {
    this.active = false;
  }

  beforeRender(_ctx) {}

  afterRender(_ctx) {}

  dispose() {
    this.active = false;
  }
}
