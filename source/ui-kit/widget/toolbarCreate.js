import '../style/widget.css';

// Horizontal editor toolbar with dropdown menus (including optional drag-out preset spawning),
// segmented controls, action buttons, and outside-click dismissal.
export function toolbarCreate() {
  const root = document.createElement('header');
  root.className = 'lp-toolbar';

  const left  = document.createElement('div');
  left.className = 'lp-toolbar__group';
  const right = document.createElement('div');
  right.className = 'lp-toolbar__group lp-toolbar__group--right';
  root.append(left, right);

  const openMenus = new Set();
  const closeAll  = (except = null) => {
    for (const m of openMenus) {
      if (m !== except) m.classList.remove('is-open');
    }
  };

  const onDocDown = (e) => {
    if (!root.contains(e.target)) closeAll();
  };
  document.addEventListener('pointerdown', onDocDown);

  const addButton = ({ label, title = '', className = '', alignRight = false, onClick }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lp-tb-btn ${className}`.trim();
    btn.textContent = label;
    if (title) btn.title = title;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      onClick?.(e);
    });
    (alignRight ? right : left).append(btn);
    return btn;
  };

  const addSegmented = ({ items = [], active = '', alignRight = false, onSelect }) => {
    const seg = document.createElement('div');
    seg.className = 'lp-tb-seg';
    const buttons = new Map();
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lp-tb-btn lp-tb-seg__btn';
      btn.textContent = item.label;
      if (item.title) btn.title = item.title;
      btn.classList.toggle('is-active', item.id === active);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAll();
        onSelect?.(item.id);
      });
      buttons.set(item.id, btn);
      seg.append(btn);
    }
    (alignRight ? right : left).append(seg);
    return {
      el : seg,
      setActive(id) {
        for (const [key, b] of buttons) b.classList.toggle('is-active', key === id);
      },
    };
  };

  const addDropdown = ({ label, title = '', alignRight = false, buildBody = null }) => {
    const wrap = document.createElement('div');
    wrap.className = 'lp-tb-drop';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'lp-tb-btn';
    trigger.textContent = `${label} ▾`;
    if (title) trigger.title = title;

    const menu = document.createElement('div');
    menu.className = `lp-tb-menu${alignRight ? ' is-right' : ''}`;
    openMenus.add(menu);

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains('is-open');
      closeAll(menu);
      if (willOpen && buildBody) {
        menu.replaceChildren(...buildBody(() => closeAll()));
      }
      menu.classList.toggle('is-open', willOpen);
    });

    wrap.append(trigger, menu);
    (alignRight ? right : left).append(wrap);
    return {
      wrap,
      trigger,
      menu,
      setLabel : (text) => { trigger.textContent = `${text} ▾`; },
      close    : () => menu.classList.remove('is-open'),
    };
  };

  const addDivider = (alignRight = false) => {
    const div = document.createElement('span');
    div.className = 'lp-tb-divider';
    (alignRight ? right : left).append(div);
  };

  return {
    root,
    left,
    right,
    addButton,
    addSegmented,
    addDropdown,
    addDivider,
    closeAll,
    dispose() {
      document.removeEventListener('pointerdown', onDocDown);
      openMenus.clear();
      root.remove();
    },
  };
}
