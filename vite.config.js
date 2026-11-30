import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function resolveSafeChildPath(rootDir, relPath) {
  const target = path.resolve(rootDir, relPath);
  const inside = target === rootDir || target.startsWith(`${rootDir}${path.sep}`);
  return inside ? target : null;
}

function readJsonSafe(filePath, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function configFilesMiddleware() {
  const configRoot = path.resolve(import.meta.dirname, 'src/config');
  const engineCfg = readJsonSafe(path.join(configRoot, 'engineSettings.json'));
  const devEndpoint = engineCfg.configStore?.devEndpoint ?? '/__config';

  function resolveConfigFile(reqUrl = '') {
    const cleanUrl = reqUrl.split('?')[0];
    const rel = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
    if (!rel) return null;
    const target = resolveSafeChildPath(configRoot, rel);
    if (!target || !target.endsWith('.json')) return null;
    return target;
  }

  return {
    name: 'config-files-middleware',
    configureServer(server) {
      server.middlewares.use(devEndpoint, async (req, res, next) => {
        const filePath = resolveConfigFile(req.url);
        if (!filePath) {
          sendJson(res, 400, { ok: false, error: 'Invalid config file path.' });
          return;
        }

        if (req.method === 'GET') {
          try {
            const content = fs.readFileSync(filePath, 'utf8');
            sendJson(res, 200, content);
          } catch (err) {
            sendJson(res, err.code === 'ENOENT' ? 404 : 500, { ok: false, error: err.message });
          }
          return;
        }

        if (req.method === 'POST') {
          try {
            const raw = await readRequestBody(req);
            const parsed = JSON.parse(raw);
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
            sendJson(res, 200, { ok: true });
          } catch (err) {
            sendJson(res, 400, { ok: false, error: err.message });
          }
          return;
        }

        next();
      });
    },
    handleHotUpdate({ file }) {
      const normalizedFile = path.resolve(file);
      if (
        (normalizedFile === configRoot || normalizedFile.startsWith(`${configRoot}${path.sep}`)) &&
        normalizedFile.endsWith('.json')
      ) {
        return [];
      }
    },
  };
}

function contentManifestPlugin() {
  const publicRoot = path.resolve(import.meta.dirname, 'public');
  const configRoot = path.resolve(import.meta.dirname, 'src/config');
  const engineCfg = readJsonSafe(path.join(configRoot, 'engineSettings.json'));
  const resolverCfg = engineCfg.assetResolver ?? {};

  function getContentRules() {
    const uiCfg = readJsonSafe(path.join(configRoot, 'uiSettings.json'));
    const cbCfg = uiCfg.contentBrowser ?? {};
    const saveCfg = uiCfg.sceneSave ?? {};

    const categories = Array.isArray(cbCfg.categories) ? cbCfg.categories : [];
    const allExts = categories
      .flatMap((c) => (Array.isArray(c.extensions) ? c.extensions : []))
      .map((e) => e.toLowerCase())
      .sort((a, b) => b.length - a.length);

    const folderRules = {};
    for (const [folderName, exts] of Object.entries(cbCfg.folderRules ?? {})) {
      folderRules[folderName.toLowerCase()] = Array.isArray(exts)
        ? exts.map((e) => e.toLowerCase()).sort((a, b) => b.length - a.length)
        : [];
    }

    return {
      allExts,
      folderRules,
      rootLabel: cbCfg.rootLabel ?? resolverCfg.defaultRootName ?? 'public',
      sceneExt: String(saveCfg.extension ?? '.scene.json').toLowerCase(),
      defaultSaveDir: String(saveCfg.defaultDirectory ?? '').replace(/^\/+|\/+$/g, ''),
      defaultSaveName: String(saveCfg.defaultName ?? 'untitled'),
    };
  }

  function matchAllowedExt(filename, folderName, rules) {
    const lower = filename.toLowerCase();
    const scopedExts = rules.folderRules[String(folderName ?? '').toLowerCase()] ?? rules.allExts;
    return scopedExts.find((ext) => lower.endsWith(ext)) ?? null;
  }

  function scanTreeNode(absDir, relLogicalPath, activeFolderRule, rules) {
    const node = {
      name: relLogicalPath ? path.posix.basename(relLogicalPath) : rules.rootLabel,
      logicalPath: relLogicalPath,
      folderRule: activeFolderRule,
      directories: [],
      files: [],
    };

    if (!fs.existsSync(absDir)) return node;

    const entries = fs
      .readdirSync(absDir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(absDir, entry.name);
      const childLogical = relLogicalPath ? `${relLogicalPath}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        const lowerName = entry.name.toLowerCase();
        const nextFolderRule = Object.prototype.hasOwnProperty.call(rules.folderRules, lowerName)
          ? lowerName
          : activeFolderRule;

        node.directories.push(scanTreeNode(fullPath, childLogical, nextFolderRule, rules));
      } else if (entry.isFile()) {
        const ext = matchAllowedExt(entry.name, activeFolderRule, rules);
        if (!ext) continue;

        node.files.push({
          name: entry.name.slice(0, -ext.length),
          fileName: entry.name,
          ext,
          folder: activeFolderRule ?? '',
          logicalPath: childLogical,
          url: `/${childLogical}`,
        });
      }
    }

    return node;
  }

  function scanPublicContent() {
    const rules = getContentRules();
    const tree = scanTreeNode(publicRoot, '', null, rules);
    return {
      generatedAt: Date.now(),
      tree,
    };
  }

  function resolvePublicSaveTarget(rawRelativePath, rules) {
    const fallbackFile = `${rules.defaultSaveName}${rules.sceneExt}`;
    const fallbackRel = rules.defaultSaveDir
      ? `${rules.defaultSaveDir}/${fallbackFile}`
      : fallbackFile;

    let clean = String(rawRelativePath ?? fallbackRel)
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .trim();

    if (!clean) clean = fallbackRel;
    if (!clean.toLowerCase().endsWith(rules.sceneExt)) {
      clean = `${clean}${rules.sceneExt}`;
    }

    const target = resolveSafeChildPath(publicRoot, clean);
    if (!target) return null;

    return {
      absPath: target,
      logicalPath: path.relative(publicRoot, target).split(path.sep).join('/'),
    };
  }

  return {
    name: 'public-content-manifest',
    configureServer(server) {
      const sseClients = new Set();
      let debounceTimer = null;

      const broadcastManifest = () => {
        if (sseClients.size === 0) return;
        const payload = `data: ${JSON.stringify(scanPublicContent())}\n\n`;
        for (const client of sseClients) {
          client.write(payload);
        }
      };

      const scheduleBroadcast = (changedPath = '') => {
        const normalized = path.resolve(changedPath);
        if (!normalized.startsWith(publicRoot) && !normalized.startsWith(configRoot)) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(broadcastManifest, 120);
      };

      server.watcher.add(publicRoot);
      for (const evt of ['add', 'unlink', 'addDir', 'unlinkDir']) {
        server.watcher.on(evt, scheduleBroadcast);
      }
      server.watcher.on('change', (changedPath) => {
        if (path.resolve(changedPath) === path.join(configRoot, 'uiSettings.json')) {
          scheduleBroadcast(changedPath);
        }
      });

      const manifestEndpoint = resolverCfg.manifestDevEndpoint ?? '/__content-manifest';
      const eventsEndpoint = resolverCfg.eventsEndpoint ?? '/__content-events';
      const sceneSaveEndpoint = resolverCfg.sceneSaveEndpoint ?? '/__scene/save';

      server.middlewares.use(manifestEndpoint, (req, res, next) => {
        if (req.method !== 'GET') return next();
        sendJson(res, 200, JSON.stringify(scanPublicContent(), null, 2));
      });

      server.middlewares.use(eventsEndpoint, (req, res, next) => {
        if (req.method !== 'GET') return next();
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify(scanPublicContent())}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
      });

      server.middlewares.use(sceneSaveEndpoint, async (req, res, next) => {
        if (req.method !== 'POST') return next();
        try {
          const raw = await readRequestBody(req);
          const rules = getContentRules();
          const body = JSON.parse(raw);
          const resolved = resolvePublicSaveTarget(body?.logicalPath, rules);
          if (!resolved || !body?.data || typeof body.data !== 'object') {
            sendJson(res, 400, { ok: false, error: 'Invalid scene save payload or path.' });
            return;
          }

          fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
          fs.writeFileSync(resolved.absPath, `${JSON.stringify(body.data, null, 2)}\n`, 'utf8');
          sendJson(res, 200, { ok: true, logicalPath: resolved.logicalPath });
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err.message });
        }
      });
    },
    generateBundle() {
      const prodFile = String(resolverCfg.manifestProdEndpoint ?? 'content-manifest.json').replace(
        /^\/+/,
        ''
      );
      this.emitFile({
        type: 'asset',
        fileName: prodFile,
        source: JSON.stringify(scanPublicContent(), null, 2),
      });
    },
  };
}

export default defineConfig({
  root: 'src/app',
  publicDir: '../../public',
  plugins: [configFilesMiddleware(), contentManifestPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
  },
});
