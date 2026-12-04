import { fileWrite }        from './fileWrite.js';
import { hiddenCheck }      from './hiddenCheck.js';
import { jsonSend }         from './jsonSend.js';
import { packFind }         from './packFind.js';
import { pathRealContain }  from './pathRealContain.js';
import { requestBodyRead }  from './requestBodyRead.js';
import { sameOrigin }       from './sameOrigin.js';
import { writeResolve }     from './writeResolve.js';
import fs                   from 'node:fs';
import path                 from 'node:path';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// PUT /<source>/<pack>/<scene name>.scene.json writes one scene file. Nothing else is reachable here.
// The guard, in the order it answers:
//   405 not a PUT | 403 another origin | 404 not a scene path or an unknown source | 403 the source is read-only |
//   400 a name or ending that is not allowed | 409 the pack id belongs to another source | 404 new pack but createPack is off |
//   415 not JSON | 413 too large | 400 not a JSON object | 403 a symbolic link leads out of the source |
//   412 the file exists and the request said "If-None-Match: *" (create only: Save As without overwriting)
// Answers 201 (created) or 200 (overwritten) with { source, pack, name, created }.
// sourcesGet() answers the current [{ id, root, writable }]; it is called on every request, so the guard never works from a stale list.
export function writeServe(server, { mount, contentRoot, sourcesGet, sceneFolder, suffix, segmentPattern, reserved, hiddenPrefix, maxDepth, maxBytes, createPack, packFile, packMeta, log }) {
  const hidden = (name) => hiddenCheck(name, hiddenPrefix);

  server.middlewares.use(mount, async (req, res) => {
    const deny = (status, error) => {
      log(`refused ${req.method} ${mount}${req.url}: ${error}`);
      return jsonSend(res, status, { error });
    };

    if (req.method !== 'PUT') {
      res.setHeader('Allow', 'PUT');
      return deny(405, 'use PUT');
    }
    if (!sameOrigin(req)) return deny(403, 'cross-origin request refused');

    const target = writeResolve(req.url, { sources: await sourcesGet(), contentRoot, sceneFolder, suffix, segmentPattern, reserved, hiddenPrefix, maxDepth });
    if (!target.ok) return deny(target.status, target.error);

    // a pack id may exist in one source only (the content scan refuses a duplicate and the whole app would not start)
    const owner = packFind(contentRoot, target.pack, hidden);
    if (owner && (owner.source !== target.source.root || owner.name !== target.pack)) {
      return deny(409, `pack "${target.pack}" already exists as ${owner.source}/${owner.name}; pack ids are unique across sources`);
    }
    const newPack = !owner;
    if (newPack && !createPack) return deny(404, `pack "${target.pack}" does not exist`);

    if (!String(req.headers['content-type'] ?? '').includes('application/json')) return deny(415, 'content-type must be application/json');

    let text;
    let body;
    try {
      text = (await requestBodyRead(req, maxBytes)).toString('utf8');
      body = JSON.parse(text);
    } catch (err) {
      return deny(err.code === 'TOO_LARGE' ? 413 : 400, err.code === 'TOO_LARGE' ? 'body too large' : 'body is not valid JSON');
    }
    if (!isObject(body)) return deny(400, 'a scene is a JSON object');

    // the disk as it is: a link inside the source that leads outside it is not a way out
    if (!pathRealContain(target.sourceDir, target.file)) return deny(403, 'the file would be outside the content source');

    const created = !fs.existsSync(target.file);
    if (!created && req.headers['if-none-match'] === '*') return deny(412, 'the scene exists already');

    try {
      // a new pack gets its pack.json first, so the scan that the new files trigger sees a complete pack
      if (newPack) fileWrite(path.join(target.packDir, packFile), `${JSON.stringify({ id: target.pack, name: target.pack, ...packMeta }, null, 2)}\n`);
      fileWrite(target.file, text);
    } catch (err) {
      return deny(500, `could not write the file (${err.code ?? err.message})`);
    }

    return jsonSend(res, created ? 201 : 200, { source: target.source.id, pack: target.pack, name: target.name, created });
  });
}
