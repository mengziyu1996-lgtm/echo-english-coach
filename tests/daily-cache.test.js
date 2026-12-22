import test from 'node:test';
import assert from 'node:assert/strict';
import { createDaily, queueCoach, sceneFor } from '../public/daily.js';
import { bank } from '../public/listening-bank.js';

function fixture() {
  const items = new Map();
  const store = () => ({
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
  });
  const env = { day: '2028-02-28', route: 'codex', calls: [] };
  const ask = async (req) => {
    env.calls.push(req);
    const row = bank[req.scene][2];
    return {
      ...row,
      model: 'selected',
      provider: req.route === 'auto' ? 'claude' : req.route,
      reading: { ...bank.friend[2], title: 'One More Day' },
      writing: { title: '一天', task: '说说你的一天。' },
      conversation: { text: 'What do you do?', hint: 'I am a writer.' },
    };
  };
  const open = (extra) =>
    createDaily({
      store,
      ask,
      enabledByDefault: true,
      getRoute: () => env.route,
      today: () => env.day,
      ...extra,
    });
  return { env, open, items };
}
test('Next daily lesson uses current listening focus without regenerating an existing set', async () => {
  const { env, open } = fixture();
  let focus = [];
  const page = open({ getFocus: () => focus });
  await page.refresh();
  assert.equal('focus' in env.calls[0], false);
  focus = ['numbers', 'logic'];
  await page.refresh();
  assert.equal(env.calls.length, 1);
  env.day = '2028-02-29';
  await page.refresh();
  assert.deepEqual(env.calls[1].focus, focus);
  assert.equal(page.get().status, 'ready');
});

test('Daily pack survives restarts and changes model and difficulty only for a new day', async () => {
  const { env, open } = fixture();
  const first = open();
  first.configure(true, 'B1', 'everyday');
  await Promise.all([first.refresh(), first.refresh(), first.refresh(true)]);
  assert.equal(first.get().status, 'ready');
  first.configure(true, 'C1');
  env.route = 'ollama';
  const second = open();
  await second.refresh();
  await second.refresh(true);
  assert.equal(env.calls.length, 1);
  assert.deepEqual(second.get().pack, first.get().pack);
  env.day = '2028-02-29';
  await second.refresh();
  assert.equal(env.calls.length, 2);
  const [a, b] = env.calls;
  assert.deepEqual([a.mode, a.route, a.level], ['daily', 'codex', 'B1']);
  assert.deepEqual([b.mode, b.route, b.level], ['daily', 'ollama', 'C1']);
  assert.notEqual(a.scene, b.scene);
  assert.deepEqual(b.avoid, [first.get().pack.lines[0][0]]);
  assert.equal(second.get().pack.day, env.day);
  assert.equal(second.get().pack.provider, 'ollama');
  env.day = '2028-02-28';
  await second.refresh();
  assert.equal(env.calls.length, 2);
});
test('A failed or interrupted update is not retried on every launch', async () => {
  const { env, open } = fixture();
  const first = open({
    ask: async () => {
      throw Object.assign(Error(), { publicMessage: 'offline' });
    },
  });
  await first.refresh();
  assert.equal(first.get().error, 'offline');
  const next = open();
  await next.refresh();
  assert.equal(next.get().status, 'failed');
  assert.equal(env.calls.length, 0);
  await next.refresh(true);
  assert.equal(next.get().status, 'ready');
  next.configure(false);
  env.day = '2028-02-29';
  const disabled = open();
  await disabled.refresh();
  assert.equal(disabled.get().status, 'off');
  assert.equal(env.calls.length, 1);
  disabled.configure(true, 'A1');
  await disabled.refresh(true);
  assert.equal(env.calls[1].level, 'A1');
});
test('Do not spend quota automatically without a writable cache or accept incomplete exercises', async () => {
  const { env, open } = fixture();
  const noStore = open({
    store() {
      throw Error('blocked');
    },
  });
  await noStore.refresh();
  assert.equal(env.calls.length, 0);
  await noStore.refresh(true);
  assert.equal(noStore.get().volatile, true);
  const partial = open({ ask: async () => ({ reading: {}, ...bank.hotel[2] }) });
  await partial.refresh();
  assert.equal(partial.get().status, 'failed');
  assert.equal(partial.get().pack, null);
});
test('Midnight cancels stale generation and prevents late results replacing today', async () => {
  const { env, open } = fixture();
  const signal = Promise.withResolvers(),
    pending = Promise.withResolvers();
  const app = open({
    ask: async (req, abort) => {
      signal.resolve(abort);
      return pending.promise;
    },
  });
  const old = app.refresh();
  const abort = await signal.promise;
  env.day = '2028-02-29';
  const next = app.refresh();
  assert.equal(abort.aborted, true);
  pending.resolve({});
  await Promise.all([old, next]);
  assert.equal(app.get().day, env.day);
  assert.equal(app.get().status, 'failed');
});
test('One scene per day and a bounded recent history even across month boundaries', async () => {
  const { open, env, items } = fixture();
  const current = open();
  current.configure(true, 'B1', 'everyday');
  for (let d = 1; d <= 12; d++) {
    env.day = '2028-03-' + String(d).padStart(2, '0');
    await current.refresh();
    assert.equal(current.get().pack.scene, sceneFor(env.day));
  }
  assert.equal(new Set(env.calls.slice(0, 6).map((x) => x.scene)).size, 6);
  assert.equal(JSON.parse(items.get('echo.daily.v1')).packs.length, 7);
  assert.equal(env.calls.at(-1).avoid.length, 5);
});
test('Manual practice and the daily request take turns and skip cancelled jobs', async () => {
  const calls = [],
    deferred = Promise.withResolvers();
  const enqueue = queueCoach(async (mode) => {
    calls.push(mode);
    if (mode === 'daily') return deferred.promise;
    return mode;
  });
  const first = enqueue('daily');
  const controller = new AbortController();
  const second = enqueue('chat', controller.signal);
  const third = enqueue('listen');
  await Promise.resolve();
  assert.deepEqual(calls, ['daily']);
  controller.abort();
  deferred.resolve('done');
  await assert.rejects(second, { name: 'AbortError' });
  assert.deepEqual(await Promise.all([first, third]), ['done', 'listen']);
  assert.deepEqual(calls, ['daily', 'listen']);
});
