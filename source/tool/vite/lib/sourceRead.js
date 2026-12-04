import { hiddenCheck }  from './hiddenCheck.js';
import { pathToFileURL } from 'node:url';
import fs               from 'node:fs';
import path             from 'node:path';

// A content source is a settings file <dir>/<id><suffix> whose default export is { root, writable } (the same file the browser plugin
// content/source/<id>.js reads). Read from the DEFAULT settings only, never from saved/config: savedSync lets the page write there,
// and a read-only source that the page could make writable would not be guarded at all.
// A file that cannot be used is skipped with warn(text). Two sources on one folder are both read-only (they disagree on who may write).
// Read on every call, so a change of a settings file counts at once (the file URL carries its modification time to defeat the import cache).
export async function sourceRead({ dir, suffix, hiddenPrefix, warn }) {
  let names;
  try {
    names = fs.readdirSync(dir).sort();
  } catch {
    return [];
  }

  const found = [];
  for (const name of names) {
    if (!name.endsWith(suffix) || hiddenCheck(name, hiddenPrefix)) continue;

    const id   = name.slice(0, -suffix.length);
    const file = path.join(dir, name);
    let value;
    try {
      value = (await import(`${pathToFileURL(file).href}?v=${fs.statSync(file).mtimeMs}`)).default;
    } catch (err) {
      warn(`source "${id}": ${name} cannot be read (${err.message}), left out`);
      continue;
    }

    const folderOk = typeof value?.root === 'string' && /^[^/\\]+$/.test(value.root) && value.root !== '.' && value.root !== '..' && !hiddenCheck(value.root, hiddenPrefix);
    if (!folderOk || typeof value.writable !== 'boolean') {
      warn(`source "${id}": ${name} must export { root: <one folder name>, writable: true | false }, left out`);
      continue;
    }
    found.push({ id, root: value.root, writable: value.writable });
  }

  return found.map((item) => {
    const shared = found.filter((other) => other.root === item.root);
    if (item.writable && shared.some((other) => !other.writable)) {
      warn(`source "${item.id}" shares the folder "${item.root}" with a read-only source, so it is treated as read-only`);
      return { ...item, writable: false };
    }
    return item;
  });
}
