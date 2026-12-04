const blank = (text) => text.replace(/[^\n]/g, ' ');

// Same text with every comment replaced by spaces; with blankStrings also the inside of every string.
// Length and line breaks stay, so an index or a line number found in the result is valid in the original.
// Limit: a regular expression literal that holds a quote character is read as the start of a string.
export function codeStrip(text, { blankStrings = false } = {}) {
  let out = '';
  let i   = 0;

  while (i < text.length) {
    const c   = text[i];
    const two = text.slice(i, i + 2);

    if (two === '//') {
      const end = text.indexOf('\n', i);
      const to  = end < 0 ? text.length : end;
      out += blank(text.slice(i, to));
      i = to;
    } else if (two === '/*') {
      const close = text.indexOf('*/', i + 2);
      const to    = close < 0 ? text.length : close + 2;
      out += blank(text.slice(i, to));
      i = to;
    } else if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        if (text[j] === '\\') j++;
        else if (c !== '`' && text[j] === '\n') break;
        j++;
      }
      const closed = text[j] === c;
      const to     = closed ? j + 1 : Math.min(j, text.length);
      out += blankStrings ? c + blank(text.slice(i + 1, j)) + (closed ? c : '') : text.slice(i, to);
      i = to;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

export const lineOf = (text, index) => text.slice(0, index).split('\n').length;
