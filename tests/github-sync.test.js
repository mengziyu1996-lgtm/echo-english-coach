import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createGitHubSync } from '../src/github-sync.js';
import { CoachError } from '../src/providers.js';

const owner = 'Learner';
const base = 'repos/Learner/echo-english-progress';
const name = 'progress.json.gz';
const contentPath = base + '/contents/' + name;
const head = 'a'.repeat(40);
const repo = {
  owner: { login: owner },
  name: 'echo-english-progress',
  private: true,
  visibility: 'private',
  id: 57,
  default_branch: 'main',
  fork: false,
};
const local = { days: [2], credential: 'never upload' };
const merge = (snapshot, remote) => {
  if (remote !== null && !Array.isArray(remote.days)) throw new Error('secret invalid payload');
  return { days: [...new Set([...(remote?.days || []), ...snapshot.days])] };
};
function fileFor(snapshot, sha = 'b'.repeat(40)) {
  const bytes = gzipSync(JSON.stringify(snapshot));
  return {
    name,
    path: name,
    type: 'file',
    sha,
    size: bytes.length,
    encoding: 'base64',
    content: bytes
      .toString('base64')
      .match(/.{1,60}/g)
      .join('\n'),
  };
}
const ok = (data) => ({ status: 200, data });
function fixture({ repository = repo, file = fileFor({ days: [1] }), intercept } = {}) {
  const calls = [];
  const state = { repository, file };
  const run = async (req) => {
    const { method, path } = req;
    calls.push(req);
    const result = intercept?.(req, state, calls);
    if (result) return result;
    if (method === 'GET') {
      if (path === 'user') return ok({ login: owner });
      if (path === base) return state.repository ? ok(state.repository) : { status: 404 };
      if (path === base + '/branches?per_page=2')
        return ok(state.file ? [{ name: 'main', commit: { sha: head } }] : []);
      if (path === base + '/contents?ref=' + head) return ok([state.file]);
      if (path === contentPath + '?ref=' + head) return ok(state.file);
    }
    if (method === 'POST' && path === 'user/repos') {
      state.repository = repo;
      return { status: 201, data: repo };
    }
    if (method === 'PUT' && path === contentPath) return { status: state.file ? 200 : 201 };
    throw new Error('unknown call: ' + path);
  };
  return {
    ...createGitHubSync({ run, merge }),
    calls,
    writes: () => calls.filter((c) => c.method !== 'GET'),
  };
}
const rejected = async (promise) =>
  assert.rejects(promise, (error) => {
    assert.ok(error instanceof CoachError);
    assert.equal(error.code, 'sync');
    assert.doesNotMatch(error.message, /secret|never upload/);
    return true;
  });
const unpack = (body) => JSON.parse(gunzipSync(Buffer.from(body.content, 'base64')).toString());

test('account reads only the current user and never guesses the owner', async () => {
  const gh = fixture();
  assert.deepEqual(await gh.account(), { owner });
  assert.deepEqual(
    gh.calls.map((c) => [c.method, c.path]),
    [['GET', 'user']],
  );
  await rejected(gh.sync(local, { owner: 'Elsewhere', create: true }));
  await rejected(gh.sync(local));
  assert.ok(gh.calls.every((c) => c.path === 'user'));
  await rejected(fixture({ intercept: () => ok({ login: 'bad/name' }) }).account());
});

test('a missing repository requires explicit creation with private=true and an empty initial tree', async () => {
  for (const create of [false, undefined, 'true']) {
    const gh = fixture({ repository: null, file: null });
    await rejected(gh.sync(local, { owner, create }));
    assert.deepEqual(gh.writes(), []);
  }
  const gh = fixture({ repository: null, file: null });
  assert.deepEqual(await gh.sync(local, { owner, create: true }), { owner, snapshot: { days: [2] } });
  const [create, put] = gh.writes();
  assert.equal(create.path, 'user/repos');
  assert.deepEqual(create.body, { name: repo.name, private: true, auto_init: false });
  assert.ok(gh.calls.some((c) => c.path === base + '/branches?per_page=2'));
  assert.equal(put.path, contentPath);
  assert.equal(put.body.sha, undefined);
  assert.deepEqual(unpack(put.body), { days: [2] });
  assert.doesNotMatch(JSON.stringify(gh.calls), /never upload/);
});

test('refuses unrelated, public, forked or ambiguous repositories before reading contents', async () => {
  for (const patch of [
    { private: false },
    { private: undefined },
    { fork: true },
    { fork: undefined },
    { visibility: 'public' },
    { owner: { login: 'Someone' } },
    { name: 'other' },
    { archived: true },
  ]) {
    const gh = fixture({ repository: { ...repo, ...patch } });
    await rejected(gh.sync(local, { owner, create: true }));
    assert.deepEqual(
      gh.calls.map((c) => c.path),
      ['user', base],
    );
  }
  const gh = fixture({
    repository: null,
    file: null,
    intercept: (req) => req.method === 'POST' && { status: 201, data: { ...repo, private: false } },
  });
  await rejected(gh.sync(local, { owner, create: true }));
  assert.equal(gh.writes().length, 1);
});

test('stops if the current account, repository or its visibility changes before writing', async () => {
  for (const patch of [{ private: false }, { id: 33 }, { default_branch: 'other' }, null]) {
    const gh = fixture({
      intercept: (req, state, calls) => {
        if (req.path === base && patch && calls.filter((c) => c.path === base).length > 1)
          return ok({ ...repo, ...patch });
        if (req.path === 'user' && !patch && calls.length > 1) return ok({ login: 'Elsewhere' });
      },
    });
    await rejected(gh.sync(local, { owner }));
    assert.deepEqual(gh.writes(), []);
  }
});

test('never initializes over unknown files or a missing previously synced file', async () => {
  for (const intercept of [
    (req) => req.path.includes('/branches') && ok([{ name: 'elsewhere' }]),
    (req) => req.path.includes('/contents?') && ok([{ path: 'README.md' }]),
    (req, state) => req.path.includes('/contents?') && ok([state.file, { path: 'README.md' }]),
    (req) => req.path.includes('/contents?') && { status: 404 },
    (req) => req.path.includes(name) && { status: 404 },
  ]) {
    const gh = fixture({ intercept });
    await rejected(gh.sync(local, { owner, create: true }));
    assert.deepEqual(gh.writes(), []);
  }
  const empty = fixture({ file: null });
  await rejected(empty.sync(local, { owner }));
  assert.deepEqual(empty.writes(), []);
});

test('rejects corrupt, oversized and incompatible content without overwriting it', async () => {
  const file = fileFor({});
  for (const invalid of [
    file,
    fileFor(null),
    fileFor([]),
    { ...file, type: 'symlink' },
    { ...file, encoding: 'none' },
    { ...file, size: 1_000_000 },
    { ...file, sha: 'invalid' },
    { ...file, content: '???' },
    { ...file, content: 'dGVzdA==', size: 4 },
    fileFor({ days: ['x'.repeat(16 * 1024 * 1024)] }),
  ]) {
    const gh = fixture({ file: invalid });
    await rejected(gh.sync(local, { owner, create: true }));
    assert.deepEqual(gh.writes(), []);
  }
});

test('downloads already merged progress without committing and writes changed data with its blob SHA', async () => {
  const unchanged = fixture({ file: fileFor({ days: [1, 2] }) });
  assert.deepEqual(await unchanged.sync(local, { owner }), { owner, snapshot: { days: [1, 2] } });
  assert.deepEqual(unchanged.writes(), []);
  const changed = fixture();
  assert.deepEqual(await changed.sync(local, { owner }), { owner, snapshot: { days: [1, 2] } });
  assert.equal(changed.writes().length, 1);
  const [put] = changed.writes();
  assert.equal(put.body.sha, 'b'.repeat(40));
  assert.equal(put.body.branch, 'main');
  assert.deepEqual(unpack(put.body), { days: [1, 2] });
});

test('re-reads and merges concurrent edits on 409/422, with bounded retries', async () => {
  for (const status of [409, 422]) {
    const gh = fixture({
      intercept: (req, state) => {
        if (req.method === 'PUT' && req.body.sha === 'b'.repeat(40)) {
          state.file = fileFor({ days: [1, 3] }, 'c'.repeat(40));
          return { status };
        }
      },
    });
    assert.deepEqual(await gh.sync(local, { owner }), { owner, snapshot: { days: [1, 3, 2] } });
    const writes = gh.writes();
    assert.equal(writes.length, 2);
    assert.equal(writes[1].body.sha, 'c'.repeat(40));
    assert.deepEqual(unpack(writes[1].body), { days: [1, 3, 2] });
  }
  const busy = fixture({ intercept: (req) => req.method === 'PUT' && { status: 409 } });
  await rejected(busy.sync(local, { owner }));
  assert.equal(busy.writes().length, 3);
});

test('cancellation, auth and CLI failures never leak output or trigger creation', async () => {
  const cancelled = fixture();
  await rejected(cancelled.sync(local, { owner, signal: AbortSignal.abort() }));
  assert.deepEqual(cancelled.calls, []);
  for (const status of [401, 403, 500, null]) {
    const gh = fixture({
      intercept: (req) => {
        if (req.path !== base) return;
        if (status) return { status, data: { message: 'secret' } };
        throw new Error('secret CLI output');
      },
    });
    await rejected(gh.sync(local, { owner, create: true }));
    assert.deepEqual(gh.writes(), []);
  }
});

test('gh runs against github.com without shell, sends JSON only through stdin and handles HTTP status', async () => {
  const calls = [];
  const gh = (args, options) => {
    const [method, path] = [args[4], args[6]];
    const call = { args, method, path, options, input: '' };
    calls.push(call);
    const pending = new Promise((resolve, reject) => {
      if (path === base && calls.length === 2) {
        return reject(
          Object.assign(new Error('secret'), {
            code: 1,
            stdout: 'HTTP/2.0 404 Not Found\r\n\r\n{}',
            stderr: 'secret',
          }),
        );
      }
      const data =
        path === 'user'
          ? { login: owner }
          : path === base || path === 'user/repos'
            ? repo
            : path === base + '/branches?per_page=2'
              ? []
              : {};
      const status = method === 'GET' ? '200 OK' : '201 Created';
      resolve({
        stdout:
          'HTTP/2.0 ' + status + '\r\nContent-Type: application/json\r\n\r\n' + JSON.stringify(data),
      });
    });
    pending.child = {
      stdin: new Writable({
        write(buffer, encoding, done) {
          call.input += buffer.toString();
          done();
        },
      }),
    };
    return pending;
  };
  const service = createGitHubSync({ gh, merge });
  assert.deepEqual(await service.sync(local, { owner, create: true }), {
    owner,
    snapshot: { days: [2] },
  });
  for (const { args, method, path, options, input } of calls) {
    assert.deepEqual(args, [
      'api',
      '--hostname',
      'github.com',
      '--method',
      method,
      '--include',
      path,
      ...(method === 'GET' ? [] : ['--input', '-']),
    ]);
    assert.equal(options.shell, false);
    assert.equal(options.windowsHide, true);
    assert.equal(options.env.GH_PROMPT_DISABLED, '1');
    assert.equal(options.env.GH_HOST, 'github.com');
    assert.ok(!Object.keys(options.env).some((key) => /^(GH_TOKEN|GITHUB_TOKEN)$/i.test(key)));
    if (method === 'GET') assert.equal(input, '');
    if (method === 'POST') assert.equal(JSON.parse(input).private, true);
    if (method === 'PUT') assert.deepEqual(unpack(JSON.parse(input)), { days: [2] });
  }
});
