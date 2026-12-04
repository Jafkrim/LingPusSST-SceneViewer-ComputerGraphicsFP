// npm run check: guard rails for the structure (import rules, plugin wiring). No dependencies. Node only.
//   errors   break a rule of the layers (see layers in source/config/checkSettings.js) and fail the run
//   warnings are wiring that works but does nothing: a plugin that never runs, a plugin folder no host reads, a settings file without a module
// node source/tool/check/check.js [--strict]   --strict: warnings fail the run too
import fs                    from 'node:fs';
import path                  from 'node:path';
import { fileURLToPath }     from 'node:url';
import settings              from '../../config/checkSettings.js';
import { directoryWalk }     from '../vite/lib/directoryWalk.js';
import { hiddenCheck }       from '../vite/lib/hiddenCheck.js';
import { pathNormalize }     from '../vite/lib/pathNormalize.js';
import { projectRootFind }   from '../vite/lib/projectRootFind.js';
import { globalCheck }       from './lib/globalCheck.js';
import { importCheck }       from './lib/importCheck.js';
import { importRead }        from './lib/importRead.js';
import { layerFind }         from './lib/layerFind.js';
import { reportPrint }       from './lib/reportPrint.js';
import { structureCheck }    from './lib/structureCheck.js';
import { treeRead }          from './lib/treeRead.js';

const { userSettings, layers, extensions, hiddenPrefix, domGlobals, structure, strictFlag, failedExit } = settings;

const root   = userSettings.root ?? projectRootFind(path.dirname(fileURLToPath(import.meta.url)), userSettings.rootMarker);
const rel    = (file) => pathNormalize(path.relative(root, file));
const issues = [];

// 1. imports and browser globals of every code file
for (const layer of Object.values(layers)) {
  for (const file of directoryWalk(path.resolve(root, layer.dir))) {
    const parts = rel(file).split('/');
    if (parts.some((part) => hiddenCheck(part, hiddenPrefix)) || !extensions.some((ext) => file.endsWith(ext))) continue;

    const from   = layerFind(layers, root, file);
    const source = fs.readFileSync(file, 'utf8');

    for (const { spec, line } of importRead(source)) {
      const message = importCheck({ spec, file, from, layers, root });
      if (message) issues.push({ level: 'error', file: rel(file), line, rule: 'import', message });
    }
    if (!from.layer.dom) {
      for (const { name, line } of globalCheck(source, domGlobals)) {
        issues.push({ level: 'error', file: rel(file), line, rule: 'dom', message: `${from.name} must not use the browser global "${name}" (receive it as a parameter)` });
      }
    }
  }
}

// 2. plugin wiring and settings
const tree = await treeRead({
  root,
  structure,
  hiddenPrefix,
  warn: (message) => issues.push({ level: 'warn', file: '(scan)', rule: 'scan', message }),
});
issues.push(...structureCheck({ tree, structure, rel }));

const { errors, warnings } = reportPrint(issues, { write: (line) => console.log(line) });
console.log(`${issues.length ? '\n' : ''}check: ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`);

const strict = process.argv.includes(strictFlag);
process.exitCode = errors > 0 || (strict && warnings > 0) ? failedExit : 0;
