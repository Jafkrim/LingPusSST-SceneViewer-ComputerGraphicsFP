import path from 'node:path';

export const pathContain = (root, file) => file === root || file.startsWith(root + path.sep);
