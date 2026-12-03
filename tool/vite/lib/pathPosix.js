import path from 'node:path';

export const pathPosix = (p) => p.split(path.sep).join('/');
