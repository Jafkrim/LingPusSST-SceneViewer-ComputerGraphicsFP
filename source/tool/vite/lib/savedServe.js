import { fileWrite }       from './fileWrite.js';
import { jsonSend }        from './jsonSend.js';
import { pathContain }     from './pathContain.js';
import { requestBodyRead } from './requestBodyRead.js';
import { sameOrigin }      from './sameOrigin.js';
import fs                  from 'node:fs';
import path                from 'node:path';

// /<folder>/<segment>[/<segment>...]<extension>: folder from the allow-list, every segment from the pattern, result inside rootDir
function targetResolve(url, { rootDir, folders, segmentPattern, extension, maxDepth }) {
  let segments;
  try {
    segments = (url || '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments.length < 2 || segments.length > 1 + maxDepth) return null;

  const [folder, ...rest] = segments;
  const last = rest.length - 1;
  if (!folders.includes(folder) || !rest[last].endsWith(extension)) return null;

  const parts = rest.map((part, index) => (index === last ? part.slice(0, -extension.length) : part));
  if (!parts.every((part) => segmentPattern.test(part))) return null;

  const file = path.join(rootDir, folder, ...rest);
  return pathContain(rootDir, file) ? { folder, name: rest.join('/'), file } : null;
}

// removes empty folders from the file's folder up to (not including) the folder of the allow-list
function emptyFoldersRemove(file, stop) {
  for (let dir = path.dirname(file); dir !== stop && pathContain(stop, dir); dir = path.dirname(dir)) {
    try {
      fs.rmdirSync(dir);   // throws when not empty
    } catch {
      return;
    }
  }
}

// reads every valid .json file under dir (depth and names as for a single file). A file that is not valid JSON is listed in invalid.
function collectionSend(res, dir, { extension, segmentPattern, maxDepth, maxBytes }) {
  const files   = {};
  const invalid = [];
  let total = 0;
  const walk = (current, prefix, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (depth < maxDepth - 1 && segmentPattern.test(entry.name)) walk(path.join(current, entry.name), `${prefix}${entry.name}/`, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith(extension)) {
        const name = entry.name.slice(0, -extension.length);
        if (!segmentPattern.test(name)) continue;
        try {
          const text = fs.readFileSync(path.join(current, entry.name), 'utf8');
          total += text.length;
          if (total > maxBytes) return;
          files[`${prefix}${name}`] = JSON.parse(text);
        } catch { invalid.push(`${prefix}${name}`); }   // not readable or not JSON: the page reads that one file alone and reports it
      }
    }
  };
  walk(dir, '', 0);
  res.statusCode = 200;
  res.setHeader('Content-Type',  'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ files, invalid }));
}

const isEmptyObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0;

export function savedServe(server, { mount, rootDir, folders, segmentPattern, extension, maxDepth, protect = [], emptyDelete = false, maxBytes }) {
  server.middlewares.use(mount, async (req, res, next) => {
    if (!['GET', 'HEAD', 'PUT'].includes(req.method)) return next();

    if (!sameOrigin(req)) return jsonSend(res, 403, { error: 'cross-origin request refused' });

    // GET /<folder> (no file): every saved file of the folder in one answer { files: { "<path without extension>": data }, invalid: [paths] }, so the page reads all its settings with one request
    if (req.method === 'GET') {
      const only = (req.url || '').split('?')[0].split('/').filter(Boolean).map((part) => { try { return decodeURIComponent(part); } catch { return null; } });
      if (only.length === 1 && folders.includes(only[0])) return collectionSend(res, path.join(rootDir, only[0]), { extension, segmentPattern, maxDepth, maxBytes });
    }

    const target = targetResolve(req.url, { rootDir, folders, segmentPattern, extension, maxDepth });
    if (!target)                       return jsonSend(res, 404, { error: 'not a saved file' });
    if (protect.includes(target.name)) return jsonSend(res, 403, { error: `${target.name} is not available here` });

    if (req.method === 'PUT') {
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
        return jsonSend(res, 415, { error: 'content-type must be application/json' });
      }

      let text;
      let body;
      try {
        text = (await requestBodyRead(req, maxBytes)).toString('utf8');
        body = JSON.parse(text);
      } catch (err) {
        return jsonSend(res, err.code === 'TOO_LARGE' ? 413 : 400, { error: err.code === 'TOO_LARGE' ? 'body too large' : 'body is not valid JSON' });
      }

      // nothing differs from the defaults: no file is better than a file with {}
      if (emptyDelete && isEmptyObject(body)) {
        fs.rmSync(target.file, { force: true });
        emptyFoldersRemove(target.file, path.join(rootDir, target.folder));
        res.statusCode = 204;
        return res.end();
      }

      fileWrite(target.file, text);
      res.statusCode = 204;
      return res.end();
    }

    // a valid saved file that was never written is normal on first run: answer 204 (not 404) so the browser console stays clean
    if (!fs.existsSync(target.file)) {
      res.statusCode = 204;
      res.setHeader('Cache-Control', 'no-store');
      return res.end();
    }

    res.statusCode = 200;
    res.setHeader('Content-Type',  'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target.file).on('error', next).pipe(res);
  });
}
