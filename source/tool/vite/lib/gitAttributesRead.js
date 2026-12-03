import fs from 'node:fs';

export function gitAttributesRead(file) {
  const exts = new Set();
  if (!fs.existsSync(file)) return exts;

  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^\*\.([A-Za-z0-9]+)\s+\S/.exec(line);
    if (m) exts.add(m[1].toLowerCase());
  }
  return exts;
}
