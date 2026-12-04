import { codeStrip, lineOf } from './codeStrip.js';

// import x from 'a' | import 'a' | export ... from 'a' | import('a')   (a dynamic import of a variable cannot be read)
const patterns = [
  /\bimport\s+(?:[^'"`;]*?\bfrom\s*)?(['"])( *)\1/dg,
  /\bexport\s+[^'"`;]*?\bfrom\s*(['"])( *)\1/dg,
  /\bimport\s*\(\s*(['"])( *)\1\s*\)/dg,
];

// Returns [{ spec, line }]. The statements are found where strings are blanked (so text inside a string never matches)
// and the specifier is read from the original at the same position.
export function importRead(source) {
  const shape = codeStrip(source, { blankStrings: true });
  const found = [];

  for (const pattern of patterns) {
    for (const match of shape.matchAll(pattern)) {
      const [from, to] = match.indices[2];
      found.push({ spec: source.slice(from, to), line: lineOf(shape, match.index) });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}
