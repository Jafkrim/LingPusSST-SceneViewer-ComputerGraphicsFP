import '../style/widget.css';

// Compact telemetry overlay rows for GPU/CPU FPS, frame time, draw calls, and GPU adapter name.
export function statListCreate({ title = 'Statistics', rows = [] } = {}) {
  const root = document.createElement('aside');
  root.className = 'lp-stats';
  root.dataset.lpInteractive = 'true';

  const heading = document.createElement('div');
  heading.className   = 'lp-stats__title';
  heading.textContent = title;

  const list = document.createElement('dl');
  list.className = 'lp-stats__list';
  root.append(heading, list);

  const cells = new Map();
  for (const r of rows) {
    const dt = document.createElement('dt');
    dt.className   = 'lp-stats__key';
    dt.textContent = r.label;
    const dd = document.createElement('dd');
    dd.className   = 'lp-stats__val';
    dd.textContent = r.value ?? 'N/A';
    list.append(dt, dd);
    cells.set(r.id, dd);
  }

  return {
    root,
    setValues(map = {}) {
      for (const [id, val] of Object.entries(map)) {
        const el = cells.get(id);
        if (el) el.textContent = val;
      }
    },
    dispose() {
      cells.clear();
      root.remove();
    },
  };
}
