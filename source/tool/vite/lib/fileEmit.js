import { pathNormalize } from './pathNormalize.js';
import fs                from 'node:fs';
import path              from 'node:path';

export function fileEmit(ctx, { files, rootDir, outDir }) {
  for (const file of files) {
    ctx.emitFile({
      type     : 'asset',
      fileName : `${outDir}/${pathNormalize(path.relative(rootDir, file))}`,
      source   : fs.readFileSync(file),
    });
  }
}
