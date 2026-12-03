import { modeMatch } from './modeMatch.js';

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// parts: items a module offers under a name it declares. contributes: items added under another module's name.
// An item without its own appModes follows the appModes of its module.
export function partCollect(entries, { anyMode, warn }) {
  const owners = new Map();
  const items  = new Map();

  function add(name, entry, kind, list) {
    if (!Array.isArray(list)) { warn(`module "${entry.id}": ${kind} "${name}" must be a list`); return; }
    if (!items.has(name)) items.set(name, []);

    for (const item of list) {
      if (!isPlain(item)) { warn(`module "${entry.id}": ${kind} "${name}" has an item that is not an object`); continue; }
      items.get(name).push({ item, from: entry.id, appModes: Array.isArray(item.appModes) ? item.appModes : entry.appModes });
    }
  }

  for (const entry of entries) {
    for (const [name, list] of Object.entries(entry.parts)) {
      if (owners.has(name)) warn(`part "${name}" is declared by "${owners.get(name)}" and "${entry.id}"`);
      else owners.set(name, entry.id);
      add(name, entry, 'part', list);
    }
  }
  for (const entry of entries) {
    for (const [name, list] of Object.entries(entry.contributes)) {
      if (!owners.has(name)) warn(`module "${entry.id}" contributes to part "${name}", which no module declares`);
      add(name, entry, 'contribution', list);
    }
  }

  return {
    names: () => [...owners.keys()],

    get: (name, mode, alive = () => true) =>
      (items.get(name) ?? [])
        .filter((record) => alive(record.from) && modeMatch(record.appModes, mode, anyMode))
        .map((record) => ({ ...record.item, from: record.from })),
  };
}
