import '../style/widget.css';

// The size variants of a panel; each is a width token in token.css (all are capped by the page width minus the margins). A name not listed falls back to the first.
export const panelSizes = ['normal', 'narrow', 'wide'];

// A titled box in three parts: the title (fixed), the children (the body, the only part that scrolls) and the footer (fixed: the actions
// that must always be reachable, like Back). The width follows `size`, never the content.
export function panelCreate({ title, children = [], footer = [], size = panelSizes[0] }) {
  const panel = document.createElement('section');
  const kind  = panelSizes.includes(size) ? size : panelSizes[0];
  panel.className = kind === panelSizes[0] ? 'lp-panel' : `lp-panel lp-panel--${kind}`;
  // a panel with only a title (no children, no footer) is a message: the title is centred and no empty space is left under it
  if (!children.length && !footer.length) panel.classList.add('lp-panel--message');

  const heading = document.createElement('h1');
  heading.className   = 'lp-panel__title';
  heading.textContent = title;

  const body = document.createElement('div');
  body.className = 'lp-panel__body';
  body.append(...children);

  const bottom = document.createElement('div');
  bottom.className = 'lp-panel__footer';
  bottom.append(...footer);

  panel.append(heading, body, bottom);
  return panel;
}
