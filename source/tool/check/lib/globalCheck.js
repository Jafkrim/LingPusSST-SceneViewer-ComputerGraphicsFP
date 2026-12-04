import { codeStrip, lineOf } from './codeStrip.js';

// Bare use of a browser global, for example `document.body` or `typeof window`. `env.window`, `{ window: [] }` and words in
// strings or comments do not count: the layers that must stay free of the DOM receive the browser through a parameter.
export function globalCheck(source, names) {
  const shape   = codeStrip(source, { blankStrings: true });
  const pattern = new RegExp(`(?<![.\\w$])(${names.join('|')})(?![\\w$]|\\s*:)`, 'g');

  return [...shape.matchAll(pattern)].map((match) => ({ name: match[1], line: lineOf(shape, match.index) }));
}
