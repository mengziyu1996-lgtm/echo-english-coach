import assert from 'node:assert/strict';
import test from 'node:test';
import { wordBank } from '../public/word-bank.js';
import {
  earChoices,
  earRating,
  queueListeningWords,
  queueInfo,
  planForDay,
  nextReview,
  reviewSeries,
  readProgress,
} from '../public/vocab-engine.js';
import { mergeProgress, readSnapshot } from '../public/progress-merge.js';

const day = '2028-02-28',
  tomorrow = '2028-02-29';
const bank = { basic: wordBank.basic.slice(0, 4), toefl: wordBank.toefl.slice(0, 4) };
const a = bank.basic[0][0],
  b = bank.basic[1][0],
  c = bank.toefl[0][0],
  d = bank.toefl[1][0];
const plan = (records, goals = {}, today = day, focus = 'auto', seq = 0) =>
  planForDay(bank, 'basic', records, today, seq, goals, focus, true);

test('each of 8,000 words receives four distinct Chinese choices with one answer', () => {
  for (const deck of Object.values(wordBank)) {
    for (const card of deck) {
      const choices = earChoices(card, deck, () => 0.36);
      assert.equal(choices.length, 4);
      assert.equal(choices.filter((choice) => choice.word === card[0]).length, 1);
      assert.equal(new Set(choices.map((choice) => choice.label)).size, 4);
      assert.ok(choices.every(({ label }) => /\p{Script=Han}/u.test(label) && !/[A-Za-z]/.test(label)));
    }
  }
});
test('distractors exclude homophones, shared secondary senses and duplicate definitions', () => {
  const deck = [
    ['see', 'siː', 'v. 看见，观察；v. 明白'],
    ['sea', 'ˈsiː', 'n. 海洋'],
    ['understand', 'ʌndəstænd', 'v. 理解，明白'],
    ['play', 'pleɪ', 'v. 玩'],
    ['trip', 'trɪp', 'v. 绊倒'],
    ['drop', 'drɒp', 'v. 掉落'],
  ];
  const choices = earChoices(deck[0], deck, () => 0);
  assert.deepEqual(choices.map(({ word }) => word).sort(), ['drop', 'play', 'see', 'trip']);
});

test('listening imports are deduplicated and counted as new only after actual study', () => {
  const records = new Map();
  const added = queueListeningWords(bank, records, day, [
    ' ' + c.toUpperCase() + ' ',
    c,
    'not valid',
    {},
    null,
  ]);
  assert.deepEqual(added, { added: [c], matched: [c], deferred: [] });
  assert.deepEqual(queueListeningWords(bank, records, day, [c]), {
    added: [],
    matched: [c],
    deferred: [],
  });
  assert.deepEqual(queueInfo(bank.toefl, records, day), { seen: 0, due: 1, weak: 1 });
  assert.equal(reviewSeries(bank.toefl, records, day).upcoming[0].count, 1);
  assert.equal(plan(records).learned, 0);
  assert.equal(plan(records).reviewed, 0);
  assert.equal(plan(records).deckId, 'toefl');
  assert.equal(plan(records).card[0], c);
  assert.equal(plan(records, {}, day, 'review').card, null);
  assert.equal(planForDay(bank, 'basic', records, day, 0).card[0], a);
  const loaded = readProgress({ records: [...records] }, bank).records;
  assert.equal(loaded.get(c).listening, 'new');
  const grade = nextReview(loaded.get(c), 'good', tomorrow, 1);
  assert.equal(grade.learned, tomorrow);
  assert.equal(grade.listening, undefined);
  assert.deepEqual(grade.history, []);
  loaded.set(c, grade);
  assert.equal(plan(loaded, {}, tomorrow).learned, 1);
  assert.equal(plan(loaded, {}, tomorrow).reviewed, 0);
});

test('cross-book listening priorities respect distinct limits and postpone overflow until tomorrow', () => {
  const records = new Map([
    [a, nextReview(null, 'good', '2028-02-27', 1)],
    [b, nextReview(null, 'good', '2028-02-27', 2)],
  ]);
  const goals = { learn: 1, review: 1 };
  assert.deepEqual(queueListeningWords(bank, records, day, [c, d, b, a], goals).deferred, [d, a]);
  assert.equal(records.get(d).due, tomorrow);
  assert.equal(plan(records, goals).card[0], b);
  records.set(b, nextReview(records.get(b), 'good', day, 3));
  assert.equal(plan(records, goals).card[0], c);
  records.set(c, nextReview(records.get(c), 'good', day, 4));
  const done = plan(records, goals);
  assert.deepEqual([done.reviewed, done.learned, done.card], [1, 1, null]);
  assert.equal(plan(records, goals, tomorrow, 'learn').card[0], d);
  assert.equal(plan(records, goals, tomorrow, 'review').card[0], a);
});

test('known words keep prior scores, repeat without extra credits and do not loop forever', () => {
  const old = nextReview(nextReview(null, 'good', '2028-02-26', 1), 'good', '2028-02-27', 2);
  const records = new Map([[a, old]]);
  queueListeningWords(bank, records, day, [a]);
  const queued = records.get(a);
  assert.equal(queued.stage, 2);
  assert.equal(queued.last, '2028-02-27');
  assert.deepEqual(queued.history, old.history);
  assert.equal(queued.due, day);
  assert.equal(earRating(queued, true, day), 'good');
  const first = nextReview(queued, earRating(queued, false, day), day, 3);
  assert.equal(first.stage, 0);
  assert.equal(first.retry, 6);
  assert.equal(earRating(first, false, day), 'hard');
  records.set(a, nextReview(first, earRating(first, false, day), day, 4));
  assert.equal(plan(records).reviewed, 1);
  assert.equal(records.get(a).due, tomorrow);
  queueListeningWords(bank, records, day, [a]);
  assert.equal(plan(records).kind, 'retry');
  records.set(a, nextReview(records.get(a), 'good', day, 5));
  assert.equal(plan(records).reviewed, 1);
  assert.deepEqual(records.get(a).history.at(-1), [day, 'again']);
  assert.equal(plan(records).card[0], b);
});

test('sync preserves queued words without overwriting an actual grade on another device', () => {
  const snapshot = (records) => ({
    ...readSnapshot({ getItem: () => null }),
    vocabulary: { sequence: 1, records: [...records] },
  });
  const queued = new Map();
  queueListeningWords(bank, queued, day, [c]);
  const seen = new Map([[c, nextReview(null, 'good', '2028-02-27', 1)]]);
  const x = snapshot(queued),
    y = snapshot(seen);
  assert.equal(mergeProgress(x, null).vocabulary.records[0][1].listening, 'new');
  for (const [left, right] of [
    [x, y],
    [y, x],
  ]) {
    assert.deepEqual(mergeProgress(left, right).vocabulary.records, y.vocabulary.records);
  }
});
