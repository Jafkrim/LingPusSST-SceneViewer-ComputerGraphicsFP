// A name nobody in `taken` has. A free name stays as it is ('Crate'); a taken one gets the smallest free number ('Crate.1', 'Crate.2', ...).
// A number the name already ends with is replaced, not stacked: 'Crate.1' taken gives 'Crate.2', never 'Crate.1.1'.
//
//   name       non-empty text (the caller decides what an empty name becomes)
//   taken      Set, Array or any iterable of the names in use, or a function (name) => boolean
//   separator  text between the name and the number (default '.')
export function nameUnique(name, taken, { separator = '.' } = {}) {
  if (typeof name !== 'string' || name === '') throw new TypeError('nameUnique: the name must be a non-empty string');

  const used = typeof taken === 'function' ? taken : ((set) => (candidate) => set.has(candidate))(new Set(taken));
  if (!used(name)) return name;

  const tail = new RegExp(`${separator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\d+$`);
  const stem = name.replace(tail, '') || name;

  for (let number = 1; ; number++) {
    const candidate = `${stem}${separator}${number}`;
    if (!used(candidate)) return candidate;
  }
}
