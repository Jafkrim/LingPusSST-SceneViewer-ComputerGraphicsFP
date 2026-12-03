// reads a request body up to maxBytes. Rejects with code 'TOO_LARGE' (the rest is drained, so a reply can still be sent).
export function requestBodyRead(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let over = false;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) over = true;
      else chunks.push(chunk);
    });
    req.on('end', () => {
      if (over) reject(Object.assign(new Error('body too large'), { code: 'TOO_LARGE' }));
      else resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}
