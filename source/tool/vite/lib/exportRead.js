// Reads `export const <name> = <literal>;` from source text without running the file.
// A literal is data only: strings (' or "), numbers, true / false / null, arrays and objects, with comments and trailing commas.
// Returns { found: false } when there is no such export, { found: true, error } when it is not a literal, else { found: true, value }.
const WHITESPACE = /\s/;
const NUMBER     = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const WORD       = /^[A-Za-z_$][\w$]*/;
const CONSTANTS  = { true: true, false: false, null: null };

class LiteralError extends Error {}

function parser(text, start) {
  let i = start;

  const fail = (what) => { throw new LiteralError(what); };

  function skip() {
    while (i < text.length) {
      if (WHITESPACE.test(text[i])) i++;
      else if (text.startsWith('//', i)) i = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i);
      else if (text.startsWith('/*', i)) i = text.indexOf('*/', i) < 0 ? text.length : text.indexOf('*/', i) + 2;
      else break;
    }
  }

  function string() {
    const quote = text[i++];
    let out = '';
    while (i < text.length && text[i] !== quote) {
      if (text[i] === '\n') fail('unterminated string');
      if (text[i] === '\\') {
        const next = text[++i];
        out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', 0: '\0' }[next] ?? next;
      } else {
        out += text[i];
      }
      i++;
    }
    if (text[i] !== quote) fail('unterminated string');
    i++;
    return out;
  }

  function list(close, item) {
    i++;
    for (;;) {
      skip();
      if (text[i] === close) { i++; return; }
      item();
      skip();
      if (text[i] === ',') i++;
      else if (text[i] !== close) fail(`expected "," or "${close}"`);
    }
  }

  function value() {
    skip();
    const c = text[i];

    if (c === '"' || c === "'") return string();

    if (c === '[') {
      const out = [];
      list(']', () => out.push(value()));
      return out;
    }

    if (c === '{') {
      const out = {};
      list('}', () => {
        skip();
        let key;
        if (text[i] === '"' || text[i] === "'") {
          key = string();
        } else {
          key = text.slice(i).match(WORD)?.[0] ?? fail('expected a property name');
          i += key.length;
        }
        skip();
        if (text[i] !== ':') fail('expected ":"');
        i++;
        out[key] = value();
      });
      return out;
    }

    const number = text.slice(i).match(NUMBER)?.[0];
    if (number) { i += number.length; return Number(number); }

    const word = text.slice(i).match(WORD)?.[0];
    if (word && Object.hasOwn(CONSTANTS, word)) { i += word.length; return CONSTANTS[word]; }

    return fail('it must be a plain literal (no variables, calls or expressions)');
  }

  // the literal must end the statement: `1 + 2` or `a.b` after it is an expression, not data
  function end() {
    while (text[i] === ' ' || text[i] === '\t') i++;
    if (i < text.length && !';\r\n'.includes(text[i]) && !text.startsWith('//', i) && !text.startsWith('/*', i)) {
      fail('it must be a plain literal (no variables, calls or expressions)');
    }
  }

  return { value, end };
}

export function exportRead(source, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match   = new RegExp(`^[ \\t]*export[ \\t]+const[ \\t]+${escaped}[ \\t]*=`, 'm').exec(source);
  if (!match) return { found: false };

  try {
    const read  = parser(source, match.index + match[0].length);
    const value = read.value();
    read.end();
    return { found: true, value };
  } catch (error) {
    if (error instanceof LiteralError) return { found: true, error: error.message };
    throw error;
  }
}
