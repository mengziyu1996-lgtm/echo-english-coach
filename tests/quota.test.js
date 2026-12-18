import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { readQuotas } from '../src/quota.js';

const files = { codex: 'mock codex.exe', agy: 'mock agy.exe', claude: 'mock claude.exe' };

function mockCodex(t, response) {
  const proc = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 123,
    exitCode: null,
    signalCode: null,
    kill: t.mock.fn(),
  });
  const messages = [];
  proc.stdin.on('data', (chunk) => {
    const message = JSON.parse(chunk);
    messages.push(message.method);
    queueMicrotask(() => {
      if (message.id === 0) {
        proc.stdout.write('{"id":0,');
        proc.stdout.write('"result":{}}\r\n{"method":"account/updated"}\n');
      }
      if (message.id === 1 && response) {
        proc.stdout.write(JSON.stringify({ id: 1, ...response }) + '\n');
      }
    });
  });
  proc.stdin.on('finish', () => proc.emit('close', 0));
  const spawn = t.mock.method(childProcess, 'spawn', () => proc);
  return { proc, messages, spawn };
}

function mockCLIs(t, agy, claude = { loggedIn: true }, agyError = null, stderr = '') {
  return t.mock.method(childProcess, 'execFile', (file, args, opts, callback) => {
    if (file === files.claude) {
      const err = claude.loggedIn === false ? Object.assign(Error('exit 1'), { code: 1 }) : null;
      queueMicrotask(() => callback(err, JSON.stringify(claude), ''));
    } else {
      queueMicrotask(() => callback(agyError, JSON.stringify(agy), stderr));
    }
    return { stdin: new PassThrough() };
  });
}

test('Codex windows, Gemini-only agy usage and independent Claude Code login', async (t) => {
  const keys = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'ECHO_LIVE_KEY', 'ANTHROPIC_API_KEY'];
  for (const key of keys) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = 'test-only';
  }
  const { messages, spawn } = mockCodex(t, {
    result: {
      rateLimits: { primary: { usedPercent: 99 } },
      rateLimitsByLimitId: {
        codex: {
          primary: { usedPercent: 55, windowDurationMins: 300, resetsAt: 1000 },
          secondary: { usedPercent: 0, windowDurationMins: 10080 },
        },
      },
    },
  });
  const exec = mockCLIs(
    t,
    {
      status: 'SUCCESS',
      command: {
        data: {
          groups: [
            {
              buckets: [
                { id: '3p-weekly', remaining_fraction: 1 },
                { id: '3p-5h', remaining_fraction: 0, reset_time: '1970-01-01T00:01:00Z' },
              ],
            },
            {
              buckets: [
                { id: 'gemini-5h', remaining_fraction: 0.43 },
                { id: 'gemini-weekly', remaining_fraction: 0.6 },
                { id: 'extra-weekly', remaining_fraction: 0.1 },
              ],
            },
          ],
        },
      },
    },
    { loggedIn: true, email: 'private@example.org' },
  );
  const quotas = await readQuotas(files);
  assert.deepEqual(messages, ['initialize', 'initialized', 'account/rateLimits/read']);
  assert.deepEqual(spawn.mock.calls[0].arguments.slice(0, 2), [files.codex, ['app-server', '--stdio']]);
  assert.deepEqual(
    exec.mock.calls.map((call) => call.arguments.slice(0, 2)),
    [
      [files.agy, ['usage', '--json']],
      [files.claude, ['auth', 'status']],
    ],
  );
  for (const call of [...spawn.mock.calls, ...exec.mock.calls]) {
    const options = call.arguments[2];
    assert.equal(options.shell, false);
    assert.equal(options.windowsHide, true);
    for (const key of keys) {
      const own = call.arguments[0] === files.claude && key === 'ANTHROPIC_API_KEY';
      assert.equal(options.env[key], own ? 'test-only' : undefined);
    }
  }
  assert.deepEqual(quotas, {
    codex: {
      status: 'ok',
      windows: [
        { label: '5h', remaining: 0.45, resetAt: 1000000 },
        { label: 'weekly', remaining: 1, resetAt: null },
      ],
    },
    gemini: {
      status: 'ok',
      windows: [
        { label: '5h', remaining: 0.43, resetAt: null },
        { label: 'weekly', remaining: 0.6, resetAt: null },
      ],
    },
    claude: { status: 'ready', windows: [] },
  });
});

test('Missing executables are reported as missing, not as empty quotas', async () => {
  for (const paths of [
    {},
    { codex: 'no-such-echo-codex', agy: 'no-such-echo-agy', claude: 'no-such-echo-claude' },
  ]) {
    const result = await readQuotas(paths);
    for (const entry of Object.values(result))
      assert.deepEqual(entry, { status: 'missing', windows: [] });
  }
});

test('Sign-in errors are classified without disclosing the CLI output', async (t) => {
  mockCodex(t, { error: { message: 'ChatGPT authentication required (sensitive)' } });
  mockCLIs(
    t,
    null,
    { loggedIn: false },
    new Error('exit code 1'),
    'Please sign in to view account usage. sensitive',
  );
  const result = await readQuotas(files);
  for (const entry of Object.values(result)) assert.deepEqual(entry, { status: 'auth', windows: [] });
});

test('Fallback Codex response and invalid agy data do not interfere', async (t) => {
  mockCodex(t, { result: { rateLimits: { primary: { usedPercent: 101, windowDurationMins: 15 } } } });
  mockCLIs(
    t,
    {
      command: {
        data: {
          groups: [
            {
              buckets: [
                { id: '3p-weekly', remaining_fraction: null },
                { id: 'gemini-5h', remaining_fraction: 0.2, reset_time: 'invalid' },
              ],
            },
          ],
        },
      },
    },
    { loggedIn: 'true' },
  );
  const result = await readQuotas(files);
  assert.deepEqual(result.codex.windows, [{ label: '15m', remaining: 0, resetAt: null }]);
  assert.deepEqual(result.gemini.windows, [{ label: '5h', remaining: 0.2, resetAt: null }]);
  assert.deepEqual(result.claude, { status: 'unknown', windows: [] });
});

test('An explicitly supplied legacy Gemini CLI never queries agy', async (t) => {
  const exec = mockCLIs(t, {});
  const result = await readQuotas({ gemini: 'mock gemini.exe', agy: files.agy });
  assert.equal(exec.mock.callCount(), 0);
  assert.deepEqual(result.gemini, { status: 'ready', windows: [] });
  assert.equal(result.claude.status, 'missing');
});

test('Timeout stops a stalled app server and preserves Gemini and Claude results', async (t) => {
  const { proc } = mockCodex(t, null);
  const exec = mockCLIs(t, {
    command: {
      data: {
        groups: [
          {
            buckets: [
              { id: '3p-5h', remaining_fraction: 0.8 },
              { id: 'gemini-5h', remaining_fraction: 0.2 },
            ],
          },
        ],
      },
    },
  });
  const result = await readQuotas(files, { timeout: 25 });
  assert.equal(exec.mock.calls[0].arguments[2].timeout, 25);
  assert.equal(proc.kill.mock.callCount(), 1);
  assert.deepEqual(result.codex, { status: 'unknown', windows: [] });
  assert.equal(result.gemini.status, 'ok');
  assert.equal(result.claude.status, 'ready');
});
