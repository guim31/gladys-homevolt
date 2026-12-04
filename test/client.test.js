// -----------------------------------------------------------------------------
// The client of the local web server, against the fake Homevolt (loopback):
// Basic auth, and one kind of error per cause, each with its own message.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, ERROR_KINDS } from '../src/homevolt/client.js';
import { baseUrlOf } from '../src/config.js';
import { startFakeHomevolt } from './helpers/fakeHomevolt.js';
import { singleUnit } from './fixtures/homevolt.js';

async function withServer(options, fn) {
  const server = await startFakeHomevolt({ answer: singleUnit(), ...options });
  try {
    await fn(server);
  } finally {
    await server.close();
  }
}

const kindOf = async (promise) => {
  try {
    await promise;
  } catch (err) {
    return err.kind;
  }
  return 'resolved';
};

test('reads /ems.json without authentication when no password is set', async () => {
  await withServer({}, async (server) => {
    const ems = await createClient({ baseUrl: server.baseUrl }).getEms();
    assert.equal(ems.ems[0].ecu_id, singleUnit().ems[0].ecu_id);
    assert.deepEqual(server.requests, [{ url: '/ems.json', authorization: null }]);
  });
});

test('sends the password as HTTP Basic, user admin', async () => {
  await withServer({ password: 'not-a-real-one' }, async (server) => {
    await createClient({ baseUrl: server.baseUrl, password: 'not-a-real-one' }).getEms();
    assert.equal(
      server.requests[0].authorization,
      `Basic ${Buffer.from('admin:not-a-real-one').toString('base64')}`,
    );
    assert.equal(
      await kindOf(createClient({ baseUrl: server.baseUrl, password: 'wrong' }).getEms()),
      ERROR_KINDS.AUTH,
    );
    assert.equal(
      await kindOf(createClient({ baseUrl: server.baseUrl }).getEms()),
      ERROR_KINDS.AUTH,
    );
  });
});

test('a 500, a non-JSON page, a timeout and a closed port are told apart', async () => {
  await withServer({}, async (server) => {
    const client = createClient({ baseUrl: server.baseUrl, timeoutMs: 300 });
    server.failure = 500;
    assert.equal(await kindOf(client.getEms()), ERROR_KINDS.HTTP);
    server.failure = 'html';
    assert.equal(await kindOf(client.getEms()), ERROR_KINDS.DATA);
    server.failure = 'hang';
    assert.equal(await kindOf(client.getEms()), ERROR_KINDS.UNREACHABLE);
  });
  const closed = await startFakeHomevolt({ answer: singleUnit() });
  await closed.close();
  assert.equal(
    await kindOf(createClient({ baseUrl: closed.baseUrl }).getEms()),
    ERROR_KINDS.UNREACHABLE,
  );
});

test('the address is accepted with or without scheme and port', () => {
  assert.equal(baseUrlOf('192.0.2.10'), 'http://192.0.2.10');
  assert.equal(baseUrlOf(' 192.0.2.10:8080 '), 'http://192.0.2.10:8080');
  assert.equal(baseUrlOf('http://192.0.2.10/'), 'http://192.0.2.10');
  assert.equal(baseUrlOf('homevolt-02a1b2c3d4e5.local'), 'http://homevolt-02a1b2c3d4e5.local');
  assert.equal(baseUrlOf(''), null);
  assert.equal(baseUrlOf('ftp://192.0.2.10'), null);
  assert.equal(baseUrlOf('http://'), null);
});
