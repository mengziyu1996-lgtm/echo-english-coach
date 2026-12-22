import test from 'node:test';
import { retellSkill } from '../public/listen-skills.js';
import assert from 'node:assert/strict';
import { createSkills, mergeSkills, reportFor, skillKey, quizSkill } from '../public/listen-skills.js';
import { readSnapshot, mergeProgress, applySnapshot } from '../public/progress-merge.js';

function lesson() {
  const data = new Map();
  const store = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  let day = '2028-02-29';
  const training = createSkills({ store: () => store, today: () => day });
  return { store, training, day: (value) => (day = value) };
}

test('the weekly report counts first attempts once and separates reported difficulties', () => {
  const { store, training, day } = lesson();
  assert.deepEqual(training.focus(), []);
  const reply = { skill: 'numbers', id: 'a confidential question', correct: false };
  assert.ok(training.record(reply));
  assert.ok(!training.record({ ...reply, correct: true }));
  assert.ok(training.record({ skill: 'speech', id: reply.id, note: true }));
  assert.ok(training.record({ skill: 'logic', id: 'passage-2', correct: true }));
  const { rows } = training.report();
  assert.deepEqual(training.focus(), ['numbers', 'speech']);
  assert.equal(rows[0].total, 1);
  assert.equal(rows[0].misses, 1);
  assert.equal(rows[1].notes, 1);
  assert.equal(rows[1].total, 0);
  assert.ok(!store.getItem(skillKey).includes('confidential'));
  training.reload();
  assert.equal(training.record(reply), false);
  day('2028-03-01');
  assert.ok(training.record({ ...reply, correct: true }));
  assert.equal(training.report().rows[0].total, 2);
  day('2028-03-07');
  assert.deepEqual(training.focus(), []);
  assert.equal(training.report().rows[0].total, 1);
});

test('focus is limited to two categories and reflects a new day across year boundaries', () => {
  const { training, day } = lesson();
  day('2027-12-30');
  training.record({ id: 'a', skill: 'gist', correct: false });
  day('2028-01-01');
  for (const id of ['b', 'c', 'd']) training.record({ id, skill: 'logic', correct: false });
  for (const id of ['e', 'f']) training.record({ id, skill: 'intent', note: true });
  assert.deepEqual(training.focus(), ['logic', 'intent']);
  assert.equal(training.record({ id: 'g', skill: 'private', correct: true }), false);
  assert.equal(quizSkill('听众想确认哪一点？'), 'intent');
  assert.equal(quizSkill('这个研究的主要结论是什么？'), 'gist');
  assert.equal(quizSkill('他们什么时候见面？'), 'numbers');
  assert.equal(quizSkill('为什么不能推断因果关系？'), 'logic');
});

test('sync merges two skill histories without disclosing text, duplicating retries or downgrading progress', () => {
  const a = lesson(),
    b = lesson();
  const legacy = readSnapshot(a.store);
  assert.equal(legacy.version, 1);
  const entry = { id: 'sensitive answer text', skill: 'logic', correct: false };
  a.training.record(entry);
  b.training.record({ ...entry, correct: true });
  b.training.record({ id: 'additional', skill: 'gist', correct: false });
  const left = readSnapshot(a.store),
    right = readSnapshot(b.store);
  const result = mergeProgress(left, right);
  assert.equal(result.version, 2);
  assert.equal(result.skills.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /sensitive|answer text|additional/);
  assert.deepEqual(mergeProgress(right, left), result);
  assert.deepEqual(mergeProgress(legacy, result), result);
  assert.deepEqual(mergeProgress(result, result), result);
  assert.deepEqual(applySnapshot(a.store, result), { changed: true, dirty: false });
  a.training.reload();
  assert.equal(a.training.report().rows.find((r) => r.id === 'logic').misses, 1);
  assert.deepEqual(readSnapshot(a.store), result);
  const original = a.store.getItem(skillKey);
  for (const row of [
    ['2028-02-30', 'c-c', 'logic', 'miss'],
    ['2028-02-29', 'private draft', 'logic', 'miss'],
    ['2028-02-29', 'c-c', 'private draft', 'miss'],
    ['2028-02-29', 'c-c', 'speech', 'miss', 'private draft'],
    ['2028-02-29', 'c-c', 'speech', 'unrecognized'],
  ])
    assert.throws(() => applySnapshot(a.store, { ...result, skills: [row] }));
  assert.equal(a.store.getItem(skillKey), original);
});

test('discussion cues distinguish omitted questions, contrasts, figures and main points', () => {
  assert.equal(retellSkill('', 'What about the second group?'), 'intent');
  assert.equal(retellSkill('', 'A week later, though, they remembered twice as many words.'), 'logic');
  assert.equal(retellSkill('研究局限', 'We used a very small sample.'), 'logic');
  assert.equal(retellSkill('', 'The group had ten minutes.'), 'numbers');
  assert.equal(retellSkill('', 'The central idea was simple.'), 'gist');
});

test('older attempts age out and a recent correct answer alone cannot create a weakness', () => {
  const history = mergeSkills(
    [['2027-12-31', 'x-y', 'speech', 'note']],
    [['2028-02-01', 'c-a', 'logic', 'hit']],
  );
  assert.equal(history.length, 1);
  assert.deepEqual(reportFor(history, '2028-02-01').focus, []);
});
