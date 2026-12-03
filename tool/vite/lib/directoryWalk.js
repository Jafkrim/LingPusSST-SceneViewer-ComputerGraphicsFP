import fs   from 'node:fs';
import path from 'node:path';

export function directoryWalk(dir) {
  if (!fs.existsSync(dir)) return [];

  const out   = [];
  const stack = [dir];

  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else out.push(full);
    }
  }
  return out;
}
