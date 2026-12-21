import test from 'node:test';
import assert from 'node:assert/strict';
import { logicPoints, focusFor, conferenceBrief, scrambled } from '../public/conference.js';
import { bank } from '../public/listening-bank.js';
import { practiceText } from '../public/gemini-app.js';
import { createDaily } from '../public/daily.js';

test('Conference logic cards match the five graded recordings and always start out of order', () => {
  for (const clip of bank.conference) {
    const points = logicPoints(clip);
    assert.equal(points.length, clip.lines.length);
    assert.equal(
      points.every(([role, point]) => role && point),
      true,
    );
    assert.equal(new Set(points.map((row) => row[1])).size, points.length);
    for (const n of [0, 0.5, 0.9999]) {
      const order = scrambled(points.length, () => n);
      assert.ok(order.some((id, i) => id !== i));
      assert.deepEqual(
        order.sort(),
        points.map((_, i) => i),
      );
    }
  }
});
test('An AI passage never borrows the logic of a different built-in talk', () => {
  const clip = { ...bank.conference[2], provider: 'ollama', outline: [['不完整', '例子']] };
  assert.deepEqual(
    logicPoints(clip).map((x) => x[1]),
    clip.lines.map((x) => x[1]),
  );
  clip.outline = clip.lines.map((_, i) => ['提示', '要点' + i]);
  assert.deepEqual(logicPoints(clip), clip.outline);
});
test('Daily focus rotates through presentations, questions and limitations', async () => {
  const days = Array.from({ length: 8 }, (_, i) => '2027-01-0' + (i + 1));
  assert.equal(new Set(days.map(focusFor)).size, 8);
  for (const day of days) assert.match(conferenceBrief(day, 'B2'), /American English/);
  const prompt = practiceText('conference', 'B1', 'listen');
  assert.match(prompt, /two connected sentences/);
  const seen = [];
  const daily = createDaily({
    ask: async (data) => {
      seen.push(data);
      throw Error('offline');
    },
    enabledByDefault: true,
    getRoute: () => 'auto',
    store: () => ({ getItem: () => null, setItem() {} }),
  });
  await daily.refresh();
  assert.equal(seen[0].scene, 'conference');
  assert.equal(seen[0].route, 'auto');
  assert.equal(seen[0].level, 'B1');
});
