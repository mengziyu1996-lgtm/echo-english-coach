import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mintToken, serve, createCatalog } from '../src/server.js';

test('Catalog reads are coalesced, cached, refreshable and independent of Live', async (t) => {
  let counter = 0;
  const catalog = createCatalog(async () => ({ codex: ['gpt-' + ++counter] }));
  await Promise.all([catalog(), catalog(true), catalog()]);
  assert.equal(counter, 1);
  const send = await site(t, {
    catalog,
    key: 'mock-stored',
    liveModels: async (key) => ({ live: [key === 'mock-once' ? 'gemini-once' : 'gemini-stored'] }),
    mint: async (_, model) => ({ token: 'mock-once-token', model }),
  });
  const post = async (path, body) => JSON.parse((await send('/api/' + path, body)).text);
  assert.deepEqual(await post('models'), { codex: ['gpt-1'] });
  assert.deepEqual(await post('models', { refresh: true }), { codex: ['gpt-2'] });
  assert.deepEqual(await post('liveModels', { key: 'mock-once' }), { live: ['gemini-once'] });
  assert.deepEqual(await post('liveModels'), { live: ['gemini-stored'] });
  assert.equal((await post('token', { model: 'gemini-voice-test' })).model, 'gemini-voice-test');
  assert.equal((await post('token')).model, 'mock-live');
  assert.equal((await send('/api/token', { model: '--bad' })).status, 400);
});

// Use the real loopback listener and stub every upstream dependency.
async function site(t, options = {}) {
  const { server, url, close } = await serve({
    port: 0,
    coach: {},
    key: '',
    model: 'mock-live',
    mint: async () => {
      throw Error('unexpected mint');
    },
    ...options,
  });
  t.after(() => {
    close();
    server.closeAllConnections();
  });
  assert.equal(server.address().address, '127.0.0.1');
  // http.request keeps a deliberately mismatched Host and raw path for negative tests.
  return (path, body = {}, overrides = {}) =>
    new Promise((resolve, reject) => {
      const get = body === null;
      const headers = get ? {} : { origin: url, 'content-type': 'application/json', 'x-echo': '1' };
      const req = request(
        url,
        { method: get ? 'GET' : 'POST', path, headers: { ...headers, ...overrides } },
        (res) => {
          let text = '';
          res.setEncoding('utf8').on('data', (part) => {
            text += part;
          });
          res.on('error', reject);
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        },
      );
      req.on('error', reject);
      req.end(get ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
    });
}

test('Only exact loopback host and same-origin JSON posts reach the service', async (t) => {
  const send = await site(t);
  for (const header of [
    { host: 'foreign.example' },
    { origin: 'https://foreign.example' },
    { origin: '' },
    { 'x-echo': '0' },
    { 'content-type': 'text/plain' },
  ]) {
    assert.equal((await send('/api/boot', {}, header)).status, 403);
  }
  assert.equal((await send('/lessons.js', null, { host: 'foreign.example' })).status, 403);
  assert.equal((await send('/api/boot', '{bad')).status, 400);
  assert.equal((await send('/api/ask', { text: 'x'.repeat(160001) })).status, 400);
  assert.equal((await send('/api/unknown')).status, 404);
});

test('Public asset allowlist excludes credentials, sources and traversal paths', async (t) => {
  const send = await site(t);
  const ok = await send('/lessons.js?v=1', null);
  assert.equal(ok.status, 200);
  assert.match(ok.headers['content-type'], /javascript/);
  assert.match(ok.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(ok.headers['cache-control'], 'no-store');
  for (const path of ['/.env', '/src/index.js', '/../.env', '/%2e%2e%2f.env', '/api/boot']) {
    assert.equal((await send(path, null)).status, 404);
  }
});

test('One-shot boot data and temporary API key never replace stored configuration', async (t) => {
  const seen = [];
  const send = await site(t, {
    boot: { scene: 'cafe' },
    key: 'mock-stored',
    mint: async (key, model) => {
      seen.push(key);
      return { token: 'ephemeral', model };
    },
  });
  const initial = await send('/api/boot');
  assert.deepEqual(JSON.parse(initial.text), {
    configured: true,
    initial: { scene: 'cafe' },
    model: 'mock-live',
  });
  assert.deepEqual(JSON.parse((await send('/api/boot')).text).initial, {});
  const temp = await send('/api/token', { key: '  mock-once  ' });
  assert.deepEqual(JSON.parse(temp.text), { token: 'ephemeral', model: 'mock-live' });
  for (const key of ['', '   ', 'x'.repeat(600), 42]) {
    assert.equal((await send('/api/token', { key })).status, 400);
  }
  await send('/api/token');
  assert.deepEqual(seen, ['mock-once', 'mock-stored']);
});

test('Token creation requests one use and a short lifetime without exposing the long-term key', async () => {
  let call;
  const start = Date.now();
  const result = await mintToken('mock-key', 'mock-live', async (url, options) => {
    call = { url, ...options };
    return Response.json({ name: 'auth_tokens/one', debug: 'mock-key' });
  });
  assert.equal(call.url, 'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
  assert.equal(call.method, 'POST');
  assert.equal(call.redirect, 'error');
  assert.equal(call.headers['x-goog-api-key'], 'mock-key');
  const body = JSON.parse(call.body);
  assert.equal(body.uses, 1);
  assert.ok(
    Date.parse(body.newSessionExpireTime) >= start &&
      Date.parse(body.newSessionExpireTime) <= Date.now() + 60000,
  );
  assert.ok(Date.parse(body.expireTime) > Date.parse(body.newSessionExpireTime));
  assert.ok(Date.parse(body.expireTime) <= Date.now() + 1800000);
  assert.deepEqual(result, { token: 'auth_tokens/one', model: 'mock-live' });
});

test('Google and local service failures return safe public errors only', async (t) => {
  for (const [upstream, code] of [
    [
      async () => {
        throw Error('private');
      },
      'live',
    ],
    [async () => new Response('private', { status: 429 }), 'quota'],
    [async () => new Response('private', { status: 403 }), 'live'],
    [async () => Response.json({ name: 'private' }), 'live'],
  ]) {
    await assert.rejects(
      mintToken('private', 'mock-live', upstream),
      (err) => err.code === code && !err.publicMessage.includes('private'),
    );
  }
  const fail = async () => {
    throw Error('private');
  };
  const send = await site(t, { coach: { ask: fail, status: fail }, mint: fail });
  for (const endpoint of ['token', 'status', 'ask', 'ask']) {
    const res = await send('/api/' + endpoint);
    assert.equal(res.status, 502);
    assert.doesNotMatch(res.text, /private/);
  }
});

test(
  'Duplicate submissions do not spend two turns and the lock is released after success',
  { timeout: 5000 },
  async (t) => {
    const started = Promise.withResolvers(),
      reply = Promise.withResolvers();
    const send = await site(t, {
      coach: {
        ask() {
          started.resolve();
          return reply.promise;
        },
      },
    });
    const first = send('/api/ask');
    await started.promise;
    const second = await send('/api/ask');
    reply.resolve({ text: 'For here?' });
    assert.equal((await first).status, 200);
    assert.equal(second.status, 409);
    assert.equal((await send('/api/ask')).status, 200);
  },
);
