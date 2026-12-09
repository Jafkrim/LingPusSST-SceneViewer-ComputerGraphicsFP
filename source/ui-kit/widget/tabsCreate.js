import '../style/widget.css';

// Tabbed panel switcher with header tab strip and content pane.
export function tabsCreate({ tabs = [], activeId = null, onChange = null } = {}) {
  const root = document.createElement('div');
  root.className = 'lp-tabs';

  const header = document.createElement('div');
  header.className = 'lp-tabs__bar';
  const body   = document.createElement('div');
  body.className   = 'lp-tabs__body';
  root.append(header, body);

  let currentId = activeId ?? tabs[0]?.id ?? null;
  const buttons = new Map();
  const panes   = new Map();

  function setActive(id) {
    if (!panes.has(id)) return;
    currentId = id;
    for (const [key, btn] of buttons) btn.classList.toggle('is-active', key === id);
    for (const [key, pane] of panes)  pane.style.display = key === id ? 'flex' : 'none';
    onChange?.(id);
  }

  for (const tab of tabs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lp-tabs__btn';
    btn.textContent = tab.label;
    btn.addEventListener('click', () => setActive(tab.id));
    header.append(btn);
    buttons.set(tab.id, btn);

    const pane = document.createElement('div');
    pane.className = 'lp-tabs__pane';
    if (tab.content) pane.append(tab.content);
    body.append(pane);
    panes.set(tab.id, pane);
  }

  if (currentId) setActive(currentId);

  return {
    root,
    header,
    body,
    getActive : () => currentId,
    setActive,
    setPane(id, el) {
      const pane = panes.get(id);
      if (pane) pane.replaceChildren(el);
    },
  };
}
