import '../style/widget.css';
import { fieldBuild } from '../lib/fieldBuild.js';

// Field widget: one of a list. options: [value, ...] or [{ value, label }, ...]; the value keeps its type (string, number, boolean).
// A current value that is not in the list is shown too, so opening the screen never changes a setting.
// ui: { type: 'dropdown', options, label }
export const fieldType  = 'dropdown';
export const fieldNeeds = ['options'];

const normalize = (option) => (option !== null && typeof option === 'object' ? { value: option.value, label: option.label ?? String(option.value) } : { value: option, label: String(option) });

export function dropdownCreate({ label, value, options = [], onChange }) {
  const list = options.map(normalize);
  if (!list.some((item) => item.value === value)) list.unshift({ value, label: String(value) });

  const select = document.createElement('select');
  select.className = 'lp-input';
  list.forEach((item, index) => {
    const option = document.createElement('option');
    option.value       = String(index);
    option.textContent = item.label;
    select.append(option);
  });
  select.value = String(list.findIndex((item) => item.value === value));
  select.addEventListener('change', () => onChange?.(list[Number(select.value)].value));
  return fieldBuild({ label, control: select });
}
