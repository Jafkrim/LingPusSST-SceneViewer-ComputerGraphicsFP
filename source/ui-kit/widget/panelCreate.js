import '../style/widget.css';

export function panelCreate({ title, children = [] }) {
  const panel = document.createElement('section');
  panel.className = 'lp-panel';

  const heading = document.createElement('h1');
  heading.className   = 'lp-panel__title';
  heading.textContent = title;

  const body = document.createElement('div');
  body.className = 'lp-panel__body';
  body.append(...children);

  panel.append(heading, body);
  return panel;
}
