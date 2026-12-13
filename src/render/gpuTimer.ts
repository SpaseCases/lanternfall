// GPU time per frame from EXT_disjoint_timer_query_webgl2, averaged over the last
// results. The PC's frame rate is capped by its screen, so frame time hides GPU cost;
// this measures it. Returns -1 when the browser doesn't offer the extension.

export interface GpuTimer {
  begin(): void;
  end(): void;
  /** Average GPU ms over recent frames, or -1 if unsupported. */
  ms(): number;
}

export function createGpuTimer(gl: WebGL2RenderingContext): GpuTimer {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  if (!ext) return { begin() {}, end() {}, ms: () => -1 };
  const pending: WebGLQuery[] = [];
  const recent: number[] = [];
  let active: WebGLQuery | null = null;
  return {
    begin() {
      // Collect finished queries first (results arrive a few frames late).
      while (pending.length) {
        const q = pending[0]!;
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        pending.shift();
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          recent.push(ns / 1e6);
          if (recent.length > 120) recent.shift();
        }
        gl.deleteQuery(q);
      }
      if (pending.length > 8) return;
      active = gl.createQuery();
      if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
    },
    end() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    ms: () => (recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0),
  };
}
