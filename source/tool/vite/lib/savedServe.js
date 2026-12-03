import { fileWrite }       from './fileWrite.js';
import { pathContain }     from './pathContain.js';
import { requestBodyRead } from './requestBodyRead.js';
import fs                  from 'node:fs';
import path                from 'node:path';

function jsonSend(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type',  'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// /<folder>/<name> only; folder from the allow-list, name from the pattern, result inside rootDir
function targetResolve(url, { rootDir, folders, namePattern }) {
  let segments;
  try {
    segments = (url || '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments.length !== 2) return null;

  const [folder, name] = segments;
  if (!folders.includes(folder) || !namePattern.test(name)) return null;

  const file = path.join(rootDir, folder, name);
  return pathContain(rootDir, file) ? { folder, name, file } : null;
}

function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

export function savedServe(server, { mount, rootDir, folders, namePattern, protect = [], maxBytes }) {
  server.middlewares.use(mount, async (req, res, next) => {
    if (!['GET', 'HEAD', 'PUT'].includes(req.method)) return next();

    if (!sameOrigin(req)) return jsonSend(res, 403, { error: 'cross-origin request refused' });

    const target = targetResolve(req.url, { rootDir, folders, namePattern });
    if (!target)                       return jsonSend(res, 404, { error: 'not a saved file' });
    if (protect.includes(target.name)) return jsonSend(res, 403, { error: `${target.name} is not available here` });

    if (req.method === 'PUT') {
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
        return jsonSend(res, 415, { error: 'content-type must be application/json' });
      }

      let text;
      try {
        text = (await requestBodyRead(req, maxBytes)).toString('utf8');
        JSON.parse(text);
      } catch (err) {
        return jsonSend(res, err.code === 'TOO_LARGE' ? 413 : 400, { error: err.code === 'TOO_LARGE' ? 'body too large' : 'body is not valid JSON' });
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
