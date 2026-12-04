import { hiddenCheck } from './hiddenCheck.js';
import { pathContain } from './pathContain.js';
import path            from 'node:path';

const refuse = (status, error) => ({ ok: false, status, error });

// /<source>/<pack>/<scene name>[/<scene name>...]<suffix>  ->  the scene file to write, or the reason it is refused.
// Pure: it looks at the text and the list of sources only (the caller checks the disk). Every part must match segmentPattern, so no
// part can hold a path separator, "..", a drive or a null byte; the order of the checks is the order of the answers (404, 403, 400).
//   sources    [{ id, root, writable }]            contentRoot  absolute folder of content/
//   sceneFolder, suffix                            folder of a pack that holds scenes, and the file ending (.scene.json)
//   segmentPattern (RegExp), reserved (lower case names), hiddenPrefix, maxDepth (parts of the scene name)
export function writeResolve(url, { sources, contentRoot, sceneFolder, suffix, segmentPattern, reserved = [], hiddenPrefix = '', maxDepth }) {
  let segments;
  try {
    segments = (url || '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return refuse(400, 'the path is not valid text');
  }
  if (segments.length < 3) return refuse(404, 'not a scene path (/<source>/<pack>/<scene name>)');

  const [sourceId, pack, ...rest] = segments;
  const source = sources.find((item) => item.id === sourceId);
  if (!source)          return refuse(404, 'unknown content source');
  if (!source.writable) return refuse(403, `content source "${source.id}" is read-only`);

  if (rest.length > maxDepth)           return refuse(400, `a scene name has at most ${maxDepth} parts`);
  const last = rest.length - 1;
  if (!rest[last].endsWith(suffix))     return refuse(400, `a scene file ends with ${suffix}`);

  const name  = rest.map((part, index) => (index === last ? part.slice(0, -suffix.length) : part));
  const wrong = [pack, ...name].find((part) => !segmentPattern.test(part) || reserved.includes(part.toLowerCase()) || hiddenCheck(part, hiddenPrefix));
  if (wrong !== undefined) return refuse(400, `"${wrong}" is not an allowed name`);

  const sourceDir = path.join(contentRoot, source.root);
  const packDir   = path.join(sourceDir, pack);
  const file      = path.join(packDir, sceneFolder, ...name.slice(0, -1), `${name[name.length - 1]}${suffix}`);
  if (!pathContain(sourceDir, file)) return refuse(400, 'the file would be outside the content source');

  return { ok: true, source, pack, name: name.join('/'), sourceDir, packDir, file };
}
