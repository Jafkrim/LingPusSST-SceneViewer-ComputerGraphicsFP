import fs                    from 'node:fs';
import path                  from 'node:path';
import { pathToFileURL }     from 'node:url';
import { directoryWalk }     from '../../vite/lib/directoryWalk.js';
import { hiddenCheck }       from '../../vite/lib/hiddenCheck.js';
import { pathNormalize }     from '../../vite/lib/pathNormalize.js';

// Reads the host / plugin / settings layout from disk, the same way the two scanners do (hidden files and folders are skipped).
// Returns { hosts, plugins, settings }:
//   hosts     [{ id, dir, meta, hasEntry, sources }]  sources = text of module.js and of every file in its lib folders
//   plugins   [{ id, host, kind, file, path }]
//   settings  [{ rel, dirs, base, path, values }]     values = the default export of the settings file
export async function treeRead({ root, structure, hiddenPrefix, warn }) {
  const { moduleDir, configDir, levels, pluginLevels, libFolders, pluginExt, moduleFile, entryFile, settingsSuffix, idSeparator } = structure;

  const moduleRoot = path.resolve(root, moduleDir);
  const configRoot = path.resolve(root, configDir);
  const hostDepth  = levels.length;
  const pluginDepth = hostDepth + pluginLevels.length;
  const extension  = pluginExt.map((ext) => `.${ext}`);
  const visible    = (parts) => !parts.some((part) => hiddenCheck(part, hiddenPrefix));

  const files = directoryWalk(moduleRoot).map((file) => ({ file, parts: pathNormalize(path.relative(moduleRoot, file)).split('/') }));

  const hosts = new Map();
  for (const { file, parts } of files) {
    if (!visible(parts) || parts.length !== hostDepth + 1 || parts.at(-1) !== moduleFile) continue;

    const id = parts[hostDepth - 1];
    let meta = null;
    try {
      meta = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      warn(`${pathNormalize(path.relative(root, file))} is not valid JSON: ${error.message}`);
    }
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
      hosts.set(id, { id, dir: path.dirname(file), meta, hasEntry: false, sources: [] });
    }
  }

  const plugins = [];
  for (const { file, parts } of files) {
    const host = hosts.get(parts[hostDepth - 1]);
    if (!host || !visible(parts)) continue;

    const rest = parts.slice(hostDepth);
    if (rest.length === 1 && rest[0] === entryFile) host.hasEntry = true;
    if (!extension.some((ext) => file.endsWith(ext))) continue;

    // text a host reads its plugin kinds from: its entry and its private helpers
    if ((rest.length === 1 && rest[0] === entryFile) || libFolders.includes(rest[0])) {
      host.sources.push(fs.readFileSync(file, 'utf8'));
      continue;
    }

    if (rest.length !== pluginLevels.length + 1) continue;
    const ext  = extension.find((e) => file.endsWith(e));
    const name = rest.at(-1).slice(0, -ext.length);
    plugins.push({ id: `${host.id}${idSeparator}${name}`, host: host.id, kind: rest[0], file: name, path: file });
  }

  const settings = [];
  for (const file of directoryWalk(configRoot)) {
    const parts = pathNormalize(path.relative(configRoot, file)).split('/');
    if (!visible(parts) || !parts.at(-1).endsWith(settingsSuffix)) continue;

    let values = null;
    try {
      values = (await import(pathToFileURL(file).href)).default ?? null;
    } catch (error) {
      warn(`${pathNormalize(path.relative(root, file))} cannot be loaded: ${error.message}`);
    }
    settings.push({ path: file, dirs: parts.slice(0, -1), base: parts.at(-1).slice(0, -settingsSuffix.length), values });
  }

  return { hosts: [...hosts.values()], plugins, settings };
}
