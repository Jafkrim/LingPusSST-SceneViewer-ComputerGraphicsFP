import { directoryScan }       from './lib/directoryScan.js';
import { fileEmit }            from './lib/fileEmit.js';
import { fileMatch }           from './lib/fileMatch.js';
import { fileServe }           from './lib/fileServe.js';
import { fileWatch }           from './lib/fileWatch.js';
import { hiddenCheck }         from './lib/hiddenCheck.js';
import { gitAttributesRead }   from './lib/gitAttributesRead.js';
import { pathContain }         from './lib/pathContain.js';
import { virtualModuleCreate } from './lib/virtualModuleCreate.js';
import fs                      from 'node:fs';
import path                    from 'node:path';
import settingsResolve         from './settingsResolve.js';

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

// content/<source>/<pack>/<folder>/...  levels names these three depths, in this order
function scanContent({ contentRoot, urlPrefix, levels, hiddenPrefix, folders, packFile, packRefs, attrExts, tag, warn }) {
  const [sourceKey, packKey, folderKey] = levels;
  const folderDepth = levels.indexOf(folderKey);
  const accepts = fileMatch(folders, attrExts);

  const records = directoryScan(contentRoot, {
    levels,
    accept: (r) => {
      if (hiddenCheck(r.name, hiddenPrefix) || r.dirs.some((d) => hiddenCheck(d, hiddenPrefix))) return false;
      if (!r[folderKey]) return Boolean(r[packKey]) && r.name === packFile;

      const ok = accepts(r[folderKey], r.name);
      if (!ok && folders[r[folderKey]]) {
        warn(`${tag} ignored ${r.rel}: not an allowed file for "${r[folderKey]}"`);
      }
      return ok;
    },
  });

  const packs        = new Map();
  const files        = new Set();
  const packFileSeen = new Set();

  for (const r of records) {
    const key = `${r[sourceKey]}/${r[packKey]}`;
    if (!packs.has(key)) {
      packs.set(key, {
        id     : r[packKey],
        source : r[sourceKey],
        url    : `${urlPrefix}${key}/`,
        meta   : null,
        assets : Object.fromEntries(Object.keys(folders).map((f) => [f, []])),
      });
    }
    const pack = packs.get(key);
    files.add(r.file);

    if (r[folderKey]) {
      pack.assets[r[folderKey]].push([...r.dirs.slice(folderDepth), r.name].join('/'));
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

  // a scene id is <pack id>:<scene name>, so a pack id may exist in one source only
  const owners = new Map();
  for (const pack of packs.values()) {
    const first = owners.get(pack.id);
    if (first) throw new Error(`${tag} pack id "${pack.id}" exists in ${first.source}/ and in ${pack.source}/; pack ids must be unique across sources`);
    owners.set(pack.id, pack);
  }

  return { manifest: { packs: [...packs.values()], folders }, files };
}

export default function contentScan(options = {}) {
  const { pluginName, root, contentDir, levels, hiddenPrefix, publicPath, gitAttributes, packFile, packRefs, virtualId, folders, mime, fallbackMime, reloadDelay, reload, live } = settingsResolve('contentScan', options);

  if (!Array.isArray(levels) || levels.length !== 3) throw new Error(`[settings] contentScan.levels must name three levels (source, pack, folder), got: ${JSON.stringify(levels)}`);

  const contentRoot = path.resolve(root, contentDir);
  const attrFile    = path.resolve(root, gitAttributes);

  let viteConfig;
  let index = null;

  const getIndex = () =>
    (index ??= scanContent({
      contentRoot,
      urlPrefix : `${viteConfig.base}${publicPath}/`,
      levels,
      hiddenPrefix,
      folders,
      packFile,
      packRefs,
      attrExts  : gitAttributesRead(attrFile),
      tag       : `[${pluginName}]`,
      warn      : (msg) => viteConfig.logger.warn(msg),
    }));

  // The manifest is one object that keeps its identity: a hot update (live) rewrites its content in place and tells the subscribers,
  // so what the app holds stays current without a page reload. subscribe(fn) returns an unsubscribe function.
  const virtual = virtualModuleCreate(virtualId, () => `
const next = ${JSON.stringify(getIndex().manifest, null, 2)};
let manifest  = next;
let listeners = new Set();

if (import.meta.hot) {
  const data = import.meta.hot.data;
  if (data.manifest) {
    Object.assign(data.manifest, next);
    manifest = data.manifest;
  } else {
    data.manifest = manifest;
    data.listeners = listeners;
  }
  listeners = data.listeners;
  import.meta.hot.accept();
  if (data.updated) for (const fn of [...listeners]) fn(manifest);
  data.updated = true;
}

export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export default manifest;
`);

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
        reload,
        hot          : live,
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
