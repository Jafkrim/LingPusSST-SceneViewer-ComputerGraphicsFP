import fs   from 'node:fs';
import path from 'node:path';

// writes through a temp file, so a crash never leaves a half-written file
export function fileWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, data);
  fs.renameSync(temp, file);
}
