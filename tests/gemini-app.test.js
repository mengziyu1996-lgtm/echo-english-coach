import test from 'node:test';
import assert from 'node:assert/strict';
import { openOfficial, practiceText, appMessage } from '../public/gemini-app.js';
import { lessons, levels } from '../public/lessons.js';

test('Both handoff modes work across all scenes and levels without a transcript', () => {
  for (const [scene, lesson] of Object.entries(lessons))
    for (const level of Object.keys(levels)) {
      const role = practiceText(scene, level, 'talk');
      const listening = practiceText(scene, level, 'listen');
      assert.ok(role.includes(level) && role.includes(lesson.role) && role.includes(lesson.opening));
      assert.ok(
        listening.includes(level) && listening.includes(lesson.name) && listening.includes('listening'),
      );
    }
  assert.throws(() => practiceText('__proto__', 'B1', 'listen'));
  assert.throws(() => practiceText('cafe', 'bad', 'talk'));
});
test('Simple wake never passes the prompt, a URL, a filename or a credential to Windows', async () => {
  const invoked = [];
  const result = await openOfficial({
    text: 'ignored',
    launch: (...args) => {
      invoked.push(args);
      return 'focused';
    },
  });
  assert.deepEqual(invoked, [['open']]);
  assert.deepEqual(result, { result: 'focused', copied: false });
});
test('Copy and open writes just the preview before switching apps; clipboard errors stay in Echo', async () => {
  const events = [];
  const launch = (action) => {
    events.push(action);
    return 'launched';
  };
  const text = practiceText('meeting', 'B2', 'listen');
  assert.deepEqual(
    await openOfficial({
      launch,
      text,
      copy: async (value) => {
        events.push(value);
      },
    }),
    { result: 'launched', copied: true },
  );
  assert.deepEqual(events, [text, 'open']);
  assert.deepEqual(
    await openOfficial({
      launch,
      text,
      copy: () => {
        throw Error('denied');
      },
    }),
    { result: 'copyFailed', copied: false },
  );
  assert.equal(events.length, 2);
  const failure = await openOfficial({
    launch: () => {
      throw Error('private path');
    },
  });
  assert.equal(failure.result, 'failed');
  assert.doesNotMatch(appMessage('failed'), /private path/);
  assert.match(appMessage('untrusted'), /验证/);
});
test('The Windows bridge accepts only two fixed actions, ignores unrelated messages and handles reactivation', async (t) => {
  const sent = [];
  const host = new EventTarget();
  host.postMessage = (msg) => sent.push(msg);
  globalThis.location = { origin: 'https://echo.english.example' };
  globalThis.window = { chrome: { webview: host } };
  t.after(() => {
    delete globalThis.location;
    delete globalThis.window;
  });
  const { bindGeminiWake, geminiApp } = await import('../public/bridge.js');
  let count = 0;
  bindGeminiWake(() => {
    count++;
  });
  assert.equal(await geminiApp('open C:/bad'), 'unavailable');
  const check = geminiApp('check');
  const open = geminiApp('open');
  assert.deepEqual(sent, ['echo:gemini:ready', 'echo:gemini:check', 'echo:gemini:open']);
  for (const data of [
    { offline: true },
    'echo:gemini:open:focused',
    'echo:gemini:check:available',
    'echo:gemini:wake',
  ]) {
    host.dispatchEvent(new MessageEvent('message', { data }));
  }
  assert.equal(await check, 'available');
  assert.equal(await open, 'focused');
  assert.equal(count, 1);
});
test('Regular web pages cannot invoke Windows even if a page fabricates a host', async (t) => {
  globalThis.location = { origin: 'http://127.0.0.1:41731' };
  globalThis.window = { chrome: { webview: { postMessage: () => assert.fail() } } };
  t.after(() => {
    delete globalThis.location;
    delete globalThis.window;
  });
  const { isDesktop, geminiApp } = await import('../public/bridge.js?browser');
  assert.equal(isDesktop, false);
  assert.equal(await geminiApp('open'), 'unavailable');
});
