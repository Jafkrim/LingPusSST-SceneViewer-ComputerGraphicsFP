import path from 'node:path';

// forward slashes on every OS, so paths compare and serve the same everywhere
export const pathNormalize = (p) => p.split(path.sep).join('/');
