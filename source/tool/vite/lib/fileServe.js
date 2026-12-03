import fs   from 'node:fs';
import path from 'node:path';

// null = no range requested, false = not satisfiable, else { start, end } (inclusive)
function rangeParse(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;

  const start = m[1] === '' ? Math.max(size - Number(m[2]), 0) : Number(m[1]);
  const end   = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);

  return start <= end && start < size ? { start, end } : false;
}

export function fileServe(server, { mount, rootDir, isAllowed, mime = {}, fallbackMime = 'application/octet-stream' }) {
  server.middlewares.use(mount, (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    let file;
    try {
      file = path.join(rootDir, decodeURIComponent((req.url || '').split('?')[0]));
    } catch {
      return next();
    }
    if (!isAllowed(file)) return next();

    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) return next();

    const ext  = path.extname(file).slice(1).toLowerCase();
    const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;

    res.setHeader('Content-Type',  mime[ext] ?? fallbackMime);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('ETag',          etag);

    if (req.headers['if-none-match'] === etag) {
      res.statusCode = 304;
      return res.end();
    }

    const range = rangeParse(req.headers.range, stat.size);
    if (range === false) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${stat.size}`);
      return res.end();
    }

    res.statusCode = range ? 206 : 200;
    if (range) res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${stat.size}`);
    res.setHeader('Content-Length', range ? range.end - range.start + 1 : stat.size);

    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, range || undefined).on('error', next).pipe(res);
  });
}
