// true when the request has no Origin header (a tool, not a page) or its Origin host is the host it was sent to
export function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}
