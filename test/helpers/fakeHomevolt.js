// -----------------------------------------------------------------------------
// A fake Homevolt local web server on the loopback interface, modelled on the
// behaviour of the device as the local API doc and the `homevolt` Python
// library describe it: GET /ems.json, HTTP Basic auth (user `admin`) when a
// password is set, 401 on a wrong one, 404 on any other path.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';

/**
 * @param {object} options
 * @param {object} options.answer the /ems.json body (mutable afterwards: server.answer)
 * @param {string} [options.password]
 */
export async function startFakeHomevolt({ answer, password = '' }) {
  const server = createServer((req, res) => {
    fake.requests.push({ url: req.url, authorization: req.headers.authorization ?? null });
    if (fake.failure === 'hang') {
      return; // never answers: the client times out
    }
    if (fake.failure === 'html') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html>captive portal</html>');
      return;
    }
    if (fake.failure === 500) {
      res.writeHead(500).end();
      return;
    }
    if (fake.password) {
      const expected = `Basic ${Buffer.from(`admin:${fake.password}`).toString('base64')}`;
      if (req.headers.authorization !== expected) {
        res.writeHead(401, { 'www-authenticate': 'Basic realm="ECU"' }).end();
        return;
      }
    }
    if (req.method !== 'GET' || req.url !== '/ems.json') {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(fake.answer));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const fake = {
    answer,
    password,
    failure: null,
    requests: [],
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    host: `127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
  return fake;
}
