// Maps a ui type to its widget. A field widget is a file in widget/ named <type>Create.js that exports
//   fieldType = '<type>'   and   <type>Create(options) -> element      (options: label, value, onChange and the ui entry: min, max, step, options ...)
// so a new field type is one file here and no edit anywhere else. Files without fieldType (panel, section, button) are layout, not fields.
// A widget can also export fieldNeeds = ['min', ...]: options its ui entry must have (a missing one is a problem, see fieldProblem).
const files    = import.meta.glob('./widget/*Create.js', { eager: true });
const creators = new Map();
const needs    = new Map();

for (const module of Object.values(files)) {
  const type = module.fieldType;
  if (typeof type !== 'string' || typeof module[`${type}Create`] !== 'function') continue;
  creators.set(type, module[`${type}Create`]);
  needs.set(type, module.fieldNeeds ?? []);
}

export const fieldTypes = () => [...creators.keys()];

// why a ui entry cannot be shown, or null: unknown type, or a needed option is missing
export function fieldProblem(entry) {
  if (!creators.has(entry.type)) return `unknown ui type "${entry.type}" (known: ${fieldTypes().join(', ')})`;
  const missing = needs.get(entry.type).filter((option) => entry[option] === undefined);
  return missing.length ? `ui type "${entry.type}" needs ${missing.join(', ')}` : null;
}

// null when the type has no widget
export function fieldCreate({ type, ...options }) {
  const create = creators.get(type);
  return create ? create(options) : null;
}
