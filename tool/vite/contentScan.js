import { directoryScan }       from './lib/directoryScan.js';
import { fileEmit }            from './lib/fileEmit.js';
import { fileMatch }           from './lib/fileMatch.js';
import { fileServe }           from './lib/fileServe.js';
import { fileWatch }           from './lib/fileWatch.js';
import { gitAttributesRead }   from './lib/gitAttributesRead.js';
import { pathContain }         from './lib/pathContain.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

// content/<source>/<pack>/<folder>/...
const levels      = ['source', 'pack', 'folder'];
const folderDepth = levels.indexOf('folder');

function packCheck(pack, { contentRoot, files, packRefs, hasPackFile, packFile, tag, warn }) {
  const label = `${tag} ${pack.source}/${pack.id}`;

  if (!hasPackFile) return warn(`${label} has no ${packFile}`);
  if (!pack.meta)   return;

  if (pack.meta.id !== pack.id) warn(`${label}/${packFile}: id "${pack.meta.id}" does not match folder name`);

  for (const ref of packRefs) {
    if (!pack.meta[ref]) continue;
    const target = path.join(contentRoot, pack.source, pack.id, pack.meta[ref]);
    if (!files.has(target)) warn(`${label}/${packFile}: "${ref}" points to missing file ${pack.meta[ref]}`);
  }
}

function scanContent({ contentRoot, urlPrefix, folders, packFile, packRefs, attrExts, tag, warn }) {
  const accepts = fileMatch(folders, attrExts);

  const records = directoryScan(contentRoot, {
    levels,
    accept: (r) => {
      if (!r.folder) return Boolean(r.pack) && r.name === packFile;

      const ok = accepts(r.folder, r.name);
      if (!ok && folders[r.folder] && !r.name.startsWith('.')) {
        warn(`${tag} ignored ${r.rel}: not an allowed file for "${r.folder}"`);
      }
      return ok;
    },
  });

  const packs        = new Map();
  const files        = new Set();
  const packFileSeen = new Set();

  for (const r of records) {
    const key = `${r.source}/${r.pack}`;
    if (!packs.has(key)) {
      packs.set(key, {
        id     : r.pack,
        source : r.source,
        url    : `${urlPrefix}${key}/`,
        meta   : null,
        assets : Object.fromEntries(Object.keys(folders).map((f) => [f, []])),
      });
    }
    const pack = packs.get(key);
    files.add(r.file);

    if (r.folder) {
      pack.assets[r.folder].push([...r.dirs.slice(folderDepth), r.name].join('/'));
      continue;
    }

    packFileSeen.add(key);
    try {
      pack.meta = JSON.parse(fs.readFileSync(r.file, 'utf8'));
    } catch (err) {
      warn(`${tag} ${key}/${packFile} is not valid JSON: ${err.message}`);
    }
  }

  for (const [key, pack] of packs) {
    packCheck(pack, { contentRoot, files, packRefs, hasPackFile: packFileSeen.has(key), packFile, tag, warn });
  }

  return { manifest: { packs: [...packs.values()] }, files };
}

export default function contentScan(options = {}) {
  const { pluginName, root, contentDir, publicPath, gitAttributes, packFile, packRefs, virtualId, folders, mime, fallbackMime, reloadDelay } = settingsResolve('contentScan', options);

  const contentRoot = path.resolve(root, contentDir);
  const attrFile    = path.resolve(root, gitAttributes);

  let viteConfig;
  let index = null;

  const getIndex = () =>
    (index ??= scanContent({
      contentRoot,
      urlPrefix : `${viteConfig.base}${publicPath}/`,
      folders,
      packFile,
      packRefs,
      attrExts  : gitAttributesRead(attrFile),
      tag       : `[${pluginName}]`,
      warn      : (msg) => viteConfig.logger.warn(msg),
    }));

  const virtual = virtualModuleCreate(virtualId, () =>
    `export default ${JSON.stringify(getIndex().manifest, null, 2)};`);

  return {
    name: pluginName,

    configResolved(config) {
      viteConfig = config;
    },

    resolveId: virtual.resolveId,
    load     : virtual.load,

    buildStart() {
      index = null;
    },

    configureServer(server) {
      fileServe(server, {
        mount     : `/${publicPath}`,
        rootDir   : contentRoot,
        isAllowed : (file) => getIndex().files.has(file),
        mime,
        fallbackMime,
      });

      fileWatch(server, {
        paths        : [contentRoot, attrFile],
        delay        : reloadDelay,
        virtualIds   : [virtual.resolvedId],
        onInvalidate : () => { index = null; },
        shouldReload : (file, event) =>
          file === attrFile || (pathContain(contentRoot, file) && (event !== 'change' || path.basename(file) === packFile)),
      });
    },

    generateBundle() {
      fileEmit(this, { files: getIndex().files, rootDir: contentRoot, outDir: publicPath });
    },
  };
}
