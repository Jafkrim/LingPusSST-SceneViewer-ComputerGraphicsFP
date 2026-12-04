import fs   from 'node:fs';
import path from 'node:path';

const dirsOf = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    return [];
  }
};

// Where does a pack folder with this id already exist? Looks in every source folder of content/ (names compared without case,
// because the scan refuses a pack id that two sources share and a case-insensitive disk would treat Foo and foo as one folder).
// Returns { source, name } (the source folder and the exact folder name), or null.
export function packFind(contentRoot, pack, hiddenCheck) {
  const wanted = pack.toLowerCase();

  for (const source of dirsOf(contentRoot)) {
    if (hiddenCheck(source)) continue;
    const name = dirsOf(path.join(contentRoot, source)).find((dir) => dir.toLowerCase() === wanted);
    if (name) return { source, name };
  }
  return null;
}
