import '../style/widget.css';

// A group that opens and closes. Not a field: it holds fields (children) under a title.
export function sectionCreate({ title, children = [], open = false, onToggle }) {
  const section = document.createElement('details');
  section.className = 'lp-section';
  section.open      = open;

  const summary = document.createElement('summary');
  summary.className   = 'lp-section__title';
  summary.textContent = title;

  const body = document.createElement('div');
  body.className = 'lp-section__body';
  body.append(...children);

  section.append(summary, body);
  section.addEventListener('toggle', () => onToggle?.(section.open));
  return section;
}
