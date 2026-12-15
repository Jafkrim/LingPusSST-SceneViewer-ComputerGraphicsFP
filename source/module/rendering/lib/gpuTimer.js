// Asynchronous WebGL GPU frame timer via EXT_disjoint_timer_query_webgl2 (or WebGL1 fallback).
export function gpuTimerCreate(gl, maxPending = 8) {
  let ext         = null;
  let lastGpuMs   = null;
  let activeQuery = null;
  const pending   = [];

  if (gl) {
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
      || gl.getExtension('EXT_disjoint_timer_query')
      || null;
  }

  function deleteQuery(entry) {
    if (!ext || !entry?.query) return;
    if (entry.kind === 'webgl2') gl.deleteQuery(entry.query);
    else ext.deleteQueryEXT(entry.query);
  }

  function poll() {
    if (!ext || pending.length === 0) return;
    while (pending.length > 0) {
      const item = pending[0];
      const available = item.kind === 'webgl2'
        ? gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE)
        : ext.getQueryObjectEXT(item.query, ext.QUERY_RESULT_AVAILABLE_EXT);
      if (!available) break;
      const ns = item.kind === 'webgl2'
        ? gl.getQueryParameter(item.query, gl.QUERY_RESULT)
        : ext.getQueryObjectEXT(item.query, ext.QUERY_RESULT_EXT);
      deleteQuery(item);
      pending.shift();
      if (typeof ns === 'number' && ns >= 0) lastGpuMs = ns / 1e6;
    }
  }

  return {
    get lastGpuMs() { return lastGpuMs; },
    beginFrame() {
      if (!ext || activeQuery || pending.length >= maxPending) return;
      if (typeof gl.createQuery === 'function' && ext.TIME_ELAPSED_EXT) {
        const query = gl.createQuery();
        if (!query) return;
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        activeQuery = { kind: 'webgl2', query };
      } else if (typeof ext.createQueryEXT === 'function' && ext.TIME_ELAPSED_EXT) {
        const query = ext.createQueryEXT();
        if (!query) return;
        ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, query);
        activeQuery = { kind: 'webgl1', query };
      }
    },
    endFrame() {
      if (!ext || !activeQuery) return;
      const entry = activeQuery;
      activeQuery = null;
      if (entry.kind === 'webgl2') gl.endQuery(ext.TIME_ELAPSED_EXT);
      else ext.endQueryEXT(ext.TIME_ELAPSED_EXT);
      pending.push(entry);
      poll();
    },
    dispose() {
      if (activeQuery) { deleteQuery(activeQuery); activeQuery = null; }
      for (const item of pending) deleteQuery(item);
      pending.length = 0;
    },
  };
}
