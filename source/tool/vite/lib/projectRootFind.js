import fs   from 'node:fs';
import path from 'node:path';

// walks up from startDir to the nearest folder that holds the marker file (for example package.json)
export function projectRootFind(startDir, marker) {
  let dir = path.resolve(startDir);

  for (;;) {
    if (fs.existsSync(path.join(dir, marker))) return dir;

    const parent = path.dirname(dir);
    if (parent === dir) throw new Error(`[settings] project root not found: no ${marker} in or above ${startDir}`);
    dir = parent;
  }
}
