// The descriptor a content source plugin returns is { root, writable }. Returns the problem as text, or null when it is usable.
export function sourceCheck(value) {
  if (value === null || typeof value !== 'object') return 'must return an object { root, writable }';
  if (typeof value.root !== 'string' || value.root === '') return '"root" must be a non-empty string (a folder name under content/)';
  if (typeof value.writable !== 'boolean') return '"writable" must be true or false';
  return null;
}
