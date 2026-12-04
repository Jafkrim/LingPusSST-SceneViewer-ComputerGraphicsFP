import { pathContain } from './pathContain.js';
import fs              from 'node:fs';
import path            from 'node:path';

// the real path (symbolic links followed) of the nearest folder of `target` that exists
function realExisting(target) {
  let current = target;
  for (;;) {
    try {
      return fs.realpathSync(current);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return current;
      current = parent;
    }
  }
}

// pathContain for the disk as it is: a symbolic link inside `root` that leads outside it makes `file` not contained.
// `root` and `file` may not exist yet; the nearest existing folder of each is compared.
export const pathRealContain = (root, file) => pathContain(realExisting(root), realExisting(file));
