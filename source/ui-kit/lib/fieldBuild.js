// The row every field widget shares: a label and one control. `control` is the element the user works with; `extra` is an optional
// element after it (the value of a slider). Returns the row.
export function fieldBuild({ label, control, extra = null }) {
  const row = document.createElement('label');
  row.className = 'lp-field';

  const text = document.createElement('span');
  text.className   = 'lp-field__label';
  text.textContent = label;

  const holder = document.createElement('span');
  holder.className = 'lp-field__control';
  holder.append(control, ...(extra ? [extra] : []));

  row.append(text, holder);
  return row;
}
