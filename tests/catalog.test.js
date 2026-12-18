import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { readCatalog as catalog } from '../src/catalog.js';

const readCatalog = (tools, options = {}) =>
  catalog(tools, { ...options, local: { inspect: async () => ({ models: ['example:3b'] }) } });

const tools = { codex: 'mock-codex', agy: 'mock-agy' };
function mockModels(t, pages, agy, agyError = null) {
  const proc = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 123,
    exitCode: null,
    signalCode: null,
    kill: t.mock.fn(),
  });
  const sent = [];
  proc.stdin.on('finish', () => proc.emit('close', 0));
  proc.stdin.on('data', (chunk) => {
    const msg = JSON.parse(chunk);
    sent.push(msg);
    queueMicrotask(() => {
      if (msg.id === 0) {
        proc.stdout.write('{"id":0,"res');
        proc.stdout.write('ult":{}}\r\n{"method":"update","id":1}\n');
      } else if (pages[msg.id - 1]) {
        proc.stdout.write(JSON.stringify({ id: msg.id, ...pages[msg.id - 1] }) + '\n');
      }
    });
  });
  const spawn = t.mock.method(childProcess, 'spawn', () => proc);
  const exec = t.mock.method(childProcess, 'execFile', (file, args, opts, cb) => {
    queueMicrotask(() => cb(agyError, agy, 'private diagnostic'));
    return { stdin: new PassThrough() };
  });
  return { proc, sent, spawn, exec };
}

test('Catalog reads visible model IDs only, paginates Codex and restricts agy to Gemini', async (t) => {
  const old = process.env.ECHO_LIVE_KEY;
  process.env.ECHO_LIVE_KEY = 'test-only';
  t.after(() => {
    if (old === undefined) delete process.env.ECHO_LIVE_KEY;
    else process.env.ECHO_LIVE_KEY = old;
  });
  const { sent, spawn, exec } = mockModels(
    t,
    [
      {
        result: {
          data: [
            { id: 'model-id', model: 'gpt-alpha' },
            { model: 'gpt-hidden', hidden: true },
            { model: '--flag' },
            null,
          ],
          nextCursor: 'more',
        },
      },
      {
        result: { data: [{ model: 'gpt-alpha' }, { id: 'gpt-beta.1' }, { id: 'private@example.org' }] },
      },
    ],
    'gemini-one\tGemini 1\r\nclaude-pro\tClaude\r\nWarning: gemini-ignored\ngemini-one\ngemini-two\tGemini 2',
  );
  assert.deepEqual(await readCatalog(tools), {
    codex: ['gpt-alpha', 'gpt-beta.1'],
    claude: ['sonnet', 'opus', 'haiku'],
    gemini: ['gemini-one', 'gemini-two'],
    ollama: ['example:3b'],
  });
  assert.deepEqual(
    sent.map((m) => m.method),
    ['initialize', 'initialized', 'model/list', 'model/list'],
  );
  assert.equal(sent.at(-1).params.cursor, 'more');
  assert.deepEqual(spawn.mock.calls[0].arguments.slice(0, 2), [tools.codex, ['app-server', '--stdio']]);
  assert.deepEqual(exec.mock.calls[0].arguments.slice(0, 2), [tools.agy, ['models']]);
  for (const call of [...exec.mock.calls, ...spawn.mock.calls]) {
    const opts = call.arguments[2];
    assert.equal(opts.env.ECHO_LIVE_KEY, undefined);
    assert.equal(opts.shell, false);
    assert.equal(opts.windowsHide, true);
  }
});
test('Non-catalog diagnostics and failed model lists never reach the caller', async (t) => {
  mockModels(t, [{ error: { message: 'private diagnostic' } }], 'gemini-ignored', new Error('failed'));
  assert.deepEqual(await readCatalog(tools), {
    codex: [],
    claude: ['sonnet', 'opus', 'haiku'],
    gemini: [],
    ollama: ['example:3b'],
  });
});
test('Stalled Codex model requests are bounded and leave the other choices usable', async (t) => {
  const { proc, exec } = mockModels(t, [], 'gemini-test\tTest');
  const result = await readCatalog(tools, { timeout: 20 });
  assert.equal(proc.kill.mock.callCount(), 1);
  assert.equal(exec.mock.calls[0].arguments[2].timeout, 20);
  assert.deepEqual(result.codex, []);
  assert.deepEqual(result.gemini, ['gemini-test']);
});
test('An explicitly supplied legacy Gemini CLI never enumerates agy models', async (t) => {
  const { spawn, exec } = mockModels(t, [], '');
  const result = await readCatalog({ gemini: 'mock-gemini', agy: tools.agy });
  assert.equal(spawn.mock.callCount() + exec.mock.callCount(), 0);
  assert.deepEqual(result.gemini, []);
});
