import { directoryWalk } from './directoryWalk.js';
import { pathNormalize } from './pathNormalize.js';
import path              from 'node:path';

const byRel = (a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);

export function directoryScan(dir, { levels = [], accept = () => true } = {}) {
  const records = [];

  for (const file of directoryWalk(dir)) {
    const rel    = pathNormalize(path.relative(dir, file));
    const dirs   = rel.split('/');
    const name   = dirs.pop();
    const record = { file, rel, name, dirs };

    levels.forEach((level, i) => {
      if (i < dirs.length) record[level] = dirs[i];
    });

    if (accept(record)) records.push(record);
  }

  return records.sort(byRel);
}
