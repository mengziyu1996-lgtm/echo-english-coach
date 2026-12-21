import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { setImmediate as tick } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { startDesktop } from '../src/desktop.js';

function session(t, options) {
  const input = new PassThrough(),
    output = new PassThrough(),
    messages = [];
  output.setEncoding('utf8').on('data', (line) => messages.push(JSON.parse(line)));
  const { close } = startDesktop({
    input,
    output,
    env: {},
    coach: {},
    request: async () => {
      throw Error('unexpected network call');
    },
    ...options,
  });
  t.after(close);
  assert.deepEqual(messages.shift(), { ready: true });
  const send = (id, path, data = {}) => input.write(JSON.stringify({ id, path, data }) + '\n');
  return { input, output, messages, send };
}

test('Desktop executable writes only NDJSON, starting with ready and one-shot boot', () => {
  const child = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../src/desktop.js', import.meta.url))],
    {
      input: '\uFEFF{"id":1,"path":"boot","data":{}}\r\n{"id":2,"path":"boot"}\r\n',
      env: {
        ...process.env,
        ECHO_START_LIVE: '1',
        ECHO_LIVE_MODEL: 'demo',
        ECHO_LIVE_KEY: 'secret',
      },
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000,
    },
  );
  assert.equal(child.status, 0);
  assert.deepEqual(
    child.stdout
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line)),
    [
      { ready: true },
      { id: 1, ok: true, result: { configured: true, model: 'demo', initial: { live: true } } },
      { id: 2, ok: true, result: { configured: true, model: 'demo', initial: {} } },
    ],
  );
});

test('Desktop binds sync once, passes large snapshots only to sync and handles cancellation', async (t) => {
  let seen;
  const syncer = {
    account: async () => ({ owner: 'student' }),
    sync: async (snapshot, { owner, create, signal }) => {
      seen = { snapshot, owner, create, signal };
      return new Promise((resolve) => signal.addEventListener('abort', resolve));
    },
  };
  const { send, messages } = session(t, { env: { ECHO_CONNECT_OWNER: 'student' }, syncer });
  send(1, 'boot');
  send(2, 'boot');
  send(3, 'syncAccount');
  const snapshot = { records: 'x'.repeat(200000) };
  send(4, 'sync', { snapshot, owner: 'student', create: true });
  await tick();
  assert.equal(messages[0].result.initial.syncOwner, 'student');
  assert.deepEqual(messages[1].result.initial, {});
  assert.deepEqual(messages[2].result, { owner: 'student' });
  assert.deepEqual(seen.snapshot, snapshot);
  assert.equal(seen.owner, 'student');
  assert.equal(seen.create, true);
  send(4, 'cancel');
  await tick();
  assert.ok(seen.signal.aborted);
  assert.equal(messages.length, 4);
  assert.equal(messages[3].ok, false);
});

test('Desktop rejects malformed or oversized frames and resumes at the next newline', async (t) => {
  const { input, messages, send } = session(t, { coach: { ask: async ({ text }) => ({ text }) } });
  input.write('{bad\n');
  send(-2, 'boot');
  send(3, 'constructor');
  send(4, 'ask', []);
  input.write('{"id":5,"path":"ask","data":{"text":"');
  input.write('界'.repeat(54000));
  input.write('"}}\n');
  const line = Buffer.from('{"id":6,"path":"ask","data":{"text":"中文"}}\r\n');
  for (const byte of line) input.write(Buffer.from([byte]));
  await tick();
  assert.deepEqual(
    messages.map((m) => m.id),
    [0, 0, 3, 4, 0, 6],
  );
  assert.ok(messages.slice(0, 5).every((m) => !m.ok && m.error.length < 50));
  assert.deepEqual(messages[5], { id: 6, ok: true, result: { text: '中文' } });
});

test('Only one exercise runs, status is independent, cancellation settles its original ID once', async (t) => {
  const pending = Promise.withResolvers();
  let signal,
    count = 0;
  const { messages, send } = session(t, {
    coach: {
      ask(data, opts) {
        signal = opts.signal;
        return ++count === 1 ? pending.promise : { text: 'OK' };
      },
      status(refresh) {
        return { refresh };
      },
    },
  });
  send(1, 'ask');
  send(2, 'ask');
  send(3, 'status', { refresh: true });
  send(1, 'cancel');
  assert.ok(signal.aborted);
  pending.resolve({ text: 'discarded' });
  await tick();
  assert.deepEqual(
    messages.map((m) => [m.id, m.ok]),
    [
      [2, false],
      [1, false],
      [3, true],
    ],
  );
  assert.equal(messages[2].result.refresh, true);
  send(4, 'ask');
  await tick();
  assert.equal(count, 2);
  assert.deepEqual(messages.at(-1), { id: 4, ok: true, result: { text: 'OK' } });
});

test('Live exposes only short-lived tokens and errors never contain arbitrary diagnostics', async (t) => {
  const keys = [];
  const { send, messages } = session(t, {
    env: { GEMINI_API_KEY: 'secret-default' },
    request: async (_, opts) => {
      keys.push(opts.headers['x-goog-api-key']);
      return Response.json({ name: 'auth_tokens/demo', private: 'secret' });
    },
    coach: {
      status: () => {
        throw Object.assign(Error('secret'), { publicMessage: 'secret' });
      },
    },
  });
  send(1, 'token', { key: ' secret-once ' });
  await tick();
  send(2, 'token');
  await tick();
  send(3, 'token', { key: ' ' });
  send(4, 'status');
  await tick();
  assert.deepEqual(keys, ['secret-once', 'secret-default']);
  assert.deepEqual(
    messages.map((m) => m.ok),
    [true, true, false, false],
  );
  assert.equal(messages[0].result.token, 'auth_tokens/demo');
  assert.doesNotMatch(JSON.stringify(messages), /secret/);
});

test('Desktop routes model choices to the right service and never returns the Live key', async (t) => {
  const { send, messages } = session(t, {
    catalog: async (refresh) => ({ codex: refresh ? ['gpt-fresh'] : [] }),
    request: async (url, opts) => {
      assert.equal(opts.headers['x-goog-api-key'], 'test-private');
      if (opts.method === 'GET')
        return Response.json({
          models: [
            { name: 'models/gemini-voice-test', supportedGenerationMethods: ['bidiGenerateContent'] },
          ],
        });
      return Response.json({ name: 'auth_tokens/fake' });
    },
  });
  send(1, 'models', { refresh: true });
  await tick();
  send(2, 'liveModels', { key: 'test-private' });
  await tick();
  send(3, 'token', { key: 'test-private', model: 'gemini-voice-test' });
  await tick();
  send(4, 'token', { key: 'test-private', model: '--bad' });
  await tick();
  assert.deepEqual(messages[0].result, { codex: ['gpt-fresh'] });
  assert.deepEqual(messages[1].result, { live: ['gemini-voice-test'] });
  assert.deepEqual(messages[2].result, { token: 'auth_tokens/fake', model: 'gemini-voice-test' });
  assert.equal(messages[3].ok, false);
  assert.doesNotMatch(JSON.stringify(messages), /test-private/);
});

test('Host disconnect aborts both a CLI request and a Live token request', async (t) => {
  const signals = [];
  const hold = (_, { signal }) =>
    new Promise((resolve, reject) => {
      signals.push(signal);
      signal.addEventListener('abort', () => reject(Error('closed')), { once: true });
    });
  const { input, messages, send } = session(t, {
    coach: { ask: hold },
    request: hold,
    env: { ECHO_LIVE_KEY: 'fake' },
  });
  send(1, 'ask');
  send(2, 'token');
  input.end();
  await tick();
  assert.equal(signals.length, 2);
  assert.ok(signals.every((s) => s.aborted));
  assert.deepEqual(messages, []);
});
