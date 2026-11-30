import hudSettings from '@/config/hudSettings.json';

/**
 * Tracks WebGL GPU frame duration asynchronously using `EXT_disjoint_timer_query_webgl2`
 * (or the WebGL1 equivalent) without stalling the render loop.
 */
export class GpuTimer {
  constructor(gl, maxPending = hudSettings.statsPanel.maxPendingGpuQueries) {
    this.gl = gl;
    this.ext = null;
    this.lastGpuMs = null;
    this._activeQuery = null;
    this._pending = [];
    this._maxPending = maxPending;

    if (!gl) return;

    this.ext =
      gl.getExtension('EXT_disjoint_timer_query_webgl2') ||
      gl.getExtension('EXT_disjoint_timer_query') ||
      null;
  }

  _deleteQuery(entry) {
    if (!this.ext || !entry?.query) return;
    if (entry.kind === 'webgl2') this.gl.deleteQuery(entry.query);
    else this.ext.deleteQueryEXT(entry.query);
  }

  beginFrame() {
    if (!this.ext || this._activeQuery) return;
    if (this._pending.length >= this._maxPending) return;

    const gl = this.gl;
    const ext = this.ext;

    if (typeof gl.createQuery === 'function' && ext.TIME_ELAPSED_EXT) {
      const query = gl.createQuery();
      if (!query) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      this._activeQuery = { kind: 'webgl2', query };
    } else if (typeof ext.createQueryEXT === 'function' && ext.TIME_ELAPSED_EXT) {
      const query = ext.createQueryEXT();
      if (!query) return;
      ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, query);
      this._activeQuery = { kind: 'webgl1', query };
    }
  }

  endFrame() {
    if (!this.ext || !this._activeQuery) return;

    const gl = this.gl;
    const ext = this.ext;
    const entry = this._activeQuery;
    this._activeQuery = null;

    if (entry.kind === 'webgl2') {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
    } else {
      ext.endQueryEXT(ext.TIME_ELAPSED_EXT);
    }

    this._pending.push(entry);
    this.poll();
  }

  poll() {
    if (!this.ext || this._pending.length === 0) return;

    const gl = this.gl;
    const ext = this.ext;

    while (this._pending.length > 0) {
      const item = this._pending[0];
      const available =
        item.kind === 'webgl2'
          ? gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)
          : ext.getQueryObjectEXT(item.query, ext.QUERY_RESULT_AVAILABLE_EXT);

      if (!available) break;

      const ns =
        item.kind === 'webgl2'
          ? gl.getQueryParameter(item.query, gl.QUERY_RESULT)
          : ext.getQueryObjectEXT(item.query, ext.QUERY_RESULT_EXT);

      this._deleteQuery(item);
      this._pending.shift();

      if (typeof ns === 'number' && ns >= 0) {
        this.lastGpuMs = ns / 1e6;
      }
    }
  }

  dispose() {
    if (this._activeQuery) {
      this._deleteQuery(this._activeQuery);
      this._activeQuery = null;
    }
    for (const item of this._pending) {
      this._deleteQuery(item);
    }
    this._pending.length = 0;
  }
}
