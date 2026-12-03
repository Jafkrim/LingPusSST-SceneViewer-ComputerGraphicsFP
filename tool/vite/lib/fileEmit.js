import { pathPosix } from './pathPosix.js';
import fs            from 'node:fs';
import path          from 'node:path';

export function fileEmit(ctx, { files, rootDir, outDir }) {
  for (const file of files) {
    ctx.emitFile({
      type     : 'asset',
      fileName : `${outDir}/${pathPosix(path.relative(rootDir, file))}`,
      source   : fs.readFileSync(file),
    });
  }
}
