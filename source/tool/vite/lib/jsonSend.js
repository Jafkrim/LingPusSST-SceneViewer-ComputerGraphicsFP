// answers a request with a JSON body and no caching
export function jsonSend(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type',  'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
