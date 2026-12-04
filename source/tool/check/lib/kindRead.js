import { codeStrip } from './codeStrip.js';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// the arguments of the call whose "(" is at `open`, split at the commas of the first level
function argumentsRead(text, open) {
  const args  = [''];
  let depth   = 0;
  let quote   = null;

  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') args[args.length - 1] += text[i++] + (text[i] ?? '');
      else { args[args.length - 1] += c; if (c === quote) quote = null; }
      continue;
    }
    if (c === '\'' || c === '"' || c === '`') { quote = c; args[args.length - 1] += c; continue; }
    if ('([{'.includes(c)) { if (depth++ === 0) continue; }
    if (')]}'.includes(c)) { if (--depth === 0) break; }
    if (c === ',' && depth === 1) { args.push(''); continue; }
    args[args.length - 1] += c;
  }
  return args;
}

// The plugin kinds a host reads: string literals in the kind argument of the calls in kindCalls ({ call: argument index }),
// plus the lists in the host's default settings under the keys in kindSettings. A kind that is not a literal (a variable) is not seen.
export function kindRead({ sources, settings, kindCalls, kindSettings }) {
  const kinds = new Set();

  for (const source of sources) {
    const text = codeStrip(source);
    for (const [call, index] of Object.entries(kindCalls)) {
      for (const match of text.matchAll(new RegExp(`(?<![\\w$])${escape(call)}\\s*\\(`, 'g'))) {
        const arg = (argumentsRead(text, match.index + match[0].length - 1)[index] ?? '').trim();
        if (!/^['"`[]/.test(arg)) continue;
        for (const literal of arg.matchAll(/(['"])([^'"]+)\1/g)) kinds.add(literal[2]);
      }
    }
  }

  for (const key of kindSettings) {
    const value = settings?.[key];
    if (Array.isArray(value)) value.filter((kind) => typeof kind === 'string').forEach((kind) => kinds.add(kind));
  }
  return kinds;
}
