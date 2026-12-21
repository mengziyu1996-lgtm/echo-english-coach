import test from 'node:test';
import assert from 'node:assert/strict';
import { StudyLog, localDay, moveDay } from '../public/days.js';
import { keys, readSnapshot, applySnapshot, mergeProgress } from '../public/progress-merge.js';
import { wordBank } from '../public/word-bank.js';
import { nextReview } from '../public/vocab-engine.js';

const [a, b, c] = wordBank.basic.slice(0, 3).map(([word]) => word);
const today = localDay();
const yesterday = moveDay(today, -1);
const initial = { ...nextReview(null, 'good', yesterday, 1), updatedAt: 10 };
const blank = () => ({
  version: 1,
  vocabulary: { sequence: 0, records: [] },
  plan: { review: 60, learn: 30, updatedAt: 0 },
  log: { goal: 10, days: {}, seen: {} },
  reading: { results: {}, updated: {} },
});
function cards(...words) {
  return {
    ...blank(),
    vocabulary: { sequence: words.length, records: words.map((word) => [word, { ...initial }]) },
  };
}
function storage(initial = {}) {
  const data = new Map(Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}
function diary(...words) {
  const log = new StudyLog();
  for (const word of words) log.record('word', word);
  return log;
}

test('independent vocabulary edits merge deterministically without changing either source', () => {
  const left = cards(c, b),
    right = cards(a, b);
  right.vocabulary.sequence = 9;
  const original = structuredClone([left, right]);
  const merged = mergeProgress(left, right);
  assert.deepEqual(
    merged.vocabulary.records.map(([word]) => word),
    [a, b, c].sort(),
  );
  assert.equal(merged.vocabulary.sequence, 9);
  assert.deepEqual([left, right], original);
  for (const [x, y] of [
    [right, left],
    [merged, null],
    [merged, merged],
    [merged, left],
    [right, merged],
  ])
    assert.equal(JSON.stringify(mergeProgress(x, y)), JSON.stringify(merged));
});

test('a later review sets the schedule while the first learning date and distinct attempts survive', () => {
  const left = cards(a),
    right = cards(a);
  left.vocabulary.sequence = 3;
  const past = moveDay(today, -3),
    prior = moveDay(today, -2);
  left.vocabulary.records[0][1] = {
    ...initial,
    learned: past,
    history: [
      [prior, 'good'],
      [yesterday, 'hard'],
    ],
    updatedAt: 99,
  };
  const latest = { ...nextReview(initial, 'again', today, 1), updatedAt: 12 };
  right.vocabulary.records[0][1] = latest;
  const merged = mergeProgress(left, right);
  assert.deepEqual(merged.vocabulary.records[0][1], {
    ...latest,
    learned: past,
    history: [
      [prior, 'good'],
      [yesterday, 'hard'],
      [today, 'again'],
    ],
  });
  assert.deepEqual(mergeProgress(right, left), merged);
  assert.deepEqual(mergeProgress(merged, right), merged);
});

test('same-day conflicts count once and use the more recent rating regardless of sync direction', () => {
  const left = cards(a),
    right = cards(a);
  left.vocabulary.records[0][1] = { ...nextReview(initial, 'good', today, 1), updatedAt: 25 };
  const latest = { ...nextReview(initial, 'hard', today, 1), updatedAt: 26 };
  right.vocabulary.records[0][1] = latest;
  assert.deepEqual(mergeProgress(left, right).vocabulary.records, [[a, latest]]);
  assert.deepEqual(mergeProgress(right, left).vocabulary.records, [[a, latest]]);
});

test('daily plan, check-in goal and each built-in reading follow their own timestamps including resets', () => {
  const left = blank(),
    right = blank();
  left.plan = { review: 70, learn: 20, updatedAt: 9 };
  right.plan = { review: 35, learn: 12, updatedAt: 8 };
  Object.assign(left.log, { goal: 20, goalUpdatedAt: 4 });
  Object.assign(right.log, { goal: 6, goalUpdatedAt: 8 });
  left.reading = { results: { A1: [0, 1], B2: [1, 1], C1: [0, 0] }, updated: { A1: 3, B2: 5, C1: 3 } };
  right.reading = { results: { A1: [2, 2], B2: [0, 2] }, updated: { A1: 4, B2: 1, C1: 4 } };
  const merged = mergeProgress(left, right);
  assert.deepEqual(merged.plan, left.plan);
  assert.deepEqual(merged.log, right.log);
  assert.deepEqual(merged.reading, {
    results: { A1: [2, 2], B2: [1, 1] },
    updated: { A1: 4, B2: 5, C1: 4 },
  });
  assert.deepEqual(mergeProgress(right, left), merged);
  assert.deepEqual(mergeProgress(merged, left), merged);
});

test('overlapping check-ins count each word or listening exercise once and preserve manual check-ins', () => {
  const first = diary(a, b),
    second = diary(b, c);
  first.record('listening', 'same exercise');
  second.record('listening', 'same exercise');
  first.setGoal(3);
  const left = { ...blank(), log: first.toJSON() },
    right = { ...blank(), log: second.toJSON() };
  left.log.days[yesterday] = { done: true, counts: { reading: 1 } };
  right.log.days[yesterday] = { done: false, counts: { reading: 2 } };
  assert.equal(first.summary().done, false);
  const merged = mergeProgress(left, right);
  assert.deepEqual(merged.log.days[today], { done: true, counts: { word: 3, listening: 1 } });
  assert.deepEqual(merged.log.days[yesterday], { done: true, counts: { reading: 2 } });
  assert.equal(merged.log.seen[today].length, 4);
  assert.equal(new StudyLog(merged.log).record('word', b), false);
  assert.equal(JSON.stringify(mergeProgress(merged, right)), JSON.stringify(merged));
  assert.equal(JSON.stringify(mergeProgress(right, left)), JSON.stringify(merged));
});

test('device without old activity IDs does not inflate totals when those IDs return', () => {
  const left = { ...blank(), log: diary(a, b).toJSON() };
  const right = structuredClone(left);
  right.log.seen = {};
  const result = mergeProgress(left, right);
  assert.equal(result.log.days[today].counts.word, 2);
  assert.deepEqual(mergeProgress(right, result), result);
});

test('an older device keeps its prior schedule, customized goals and untimed reading results', () => {
  const old = { stage: 1, last: yesterday, due: today, retry: 0, weak: false };
  const previous = readSnapshot(
    storage({
      [keys.vocabulary]: { sequence: 1, records: [[a, old]] },
      [keys.plan]: { review: 15, learn: 5 },
      [keys.log]: { goal: 4, days: {}, seen: {} },
      [keys.reading]: { results: { A2: [0, 1] } },
    }),
  );
  const merged = mergeProgress(blank(), previous);
  assert.deepEqual(merged.vocabulary.records, [[a, { ...old, history: [] }]]);
  assert.deepEqual(merged.reading.results, { A2: [0, 1] });
  assert.equal(merged.log.goal, 4);
  assert.equal(merged.plan.review, 15);
  assert.equal(merged.plan.learn, 5);
});

test('upgrading in the middle of a day does not count an old unprefixed fingerprint twice', () => {
  const old = diary(a).toJSON();
  old.seen[today] = old.seen[today].map((token) => token.split('.')[1]);
  const current = diary(a, b);
  current.setGoal(3);
  const left = { ...blank(), log: old },
    right = { ...blank(), log: current.toJSON() };
  const merged = mergeProgress(left, right);
  assert.deepEqual(merged.log.days[today], { done: false, counts: { word: 2 } });
  assert.deepEqual(mergeProgress(merged, left), merged);
});

test('two old devices studying distinct words add both words during upgrade', () => {
  const legacy = (word) => {
    const log = diary(word).toJSON();
    log.seen[today] = log.seen[today].map((id) => id.split('.')[1]);
    return { ...blank(), log };
  };
  const merged = mergeProgress(legacy(a), legacy(b));
  assert.equal(merged.log.days[today].counts.word, 2);
  assert.deepEqual(mergeProgress(merged, legacy(a)), merged);
});

test('private device settings, drafts, generated exercises and unknown nested fields never cross devices', () => {
  const local = storage({
    [keys.vocabulary]: { sequence: 1, deck: 'secret', records: [[a, { ...initial, note: 'secret' }]] },
    [keys.reading]: {
      current: 3,
      results: { A1: [0, 1], [today]: [1] },
      updated: { [today]: 45 },
      draft: 'secret',
    },
    [keys.plan]: { review: 60, learn: 30, provider: 'secret' },
    [keys.log]: { goal: 10, days: {}, seen: {}, recording: 'secret' },
    'echo.models': 'secret',
    'echo.draft': 'secret',
  });
  const display = readSnapshot(local);
  const expected = cards(a);
  expected.reading.results.A1 = [0, 1];
  assert.deepEqual(display, expected);
  const wire = { ...display, token: 'secret', vocabulary: { ...display.vocabulary, deck: 'secret' } };
  assert.deepEqual(mergeProgress(wire, null), expected);
  assert.deepEqual(mergeProgress(blank(), wire), expected);
});

test('invalid structure, invented cards, dates, IDs, goals, grades and answers fail closed', () => {
  const valid = cards(a);
  const invalid = [
    { version: 2 },
    { log: null },
    { reading: [] },
    { plan: { ...valid.plan, review: 0 } },
    { plan: { ...valid.plan, updatedAt: -1 } },
    { vocabulary: { sequence: 1, records: [['not a real word', initial]] } },
    {
      vocabulary: {
        sequence: 1,
        records: [
          [a, initial],
          [a, initial],
        ],
      },
    },
    { vocabulary: { sequence: 1, records: [[a, { ...initial, history: [[yesterday, 'unknown']] }]] } },
    { vocabulary: { sequence: 1, records: [[a, { ...initial, due: '2026-02-30' }]] } },
    { reading: { results: { B1: [2, 3] }, updated: {} } },
    { reading: { results: { [today]: [1, 2] }, updated: {} } },
    {
      log: {
        ...valid.log,
        days: { [today]: { done: false, counts: { word: 1 } } },
        seen: { [today]: ['plain text'] },
      },
    },
  ];
  for (const patch of invalid) {
    const bad = { ...valid, ...patch };
    assert.throws(() => mergeProgress(valid, bad), TypeError);
    assert.throws(() => mergeProgress(bad, null), TypeError);
  }
  const broken = storage();
  broken.setItem(keys.log, '{');
  assert.throws(() => applySnapshot(broken, valid));
  assert.equal(broken.getItem(keys.log), '{');
});

test('edits during a request survive applying the reply and require one more upload', () => {
  const local = storage({
    [keys.reading]: { current: 4, results: { [today]: [1] }, updated: { [today]: 6 } },
    [keys.vocabulary]: { deck: 'toefl', ...cards(a).vocabulary },
  });
  const sent = readSnapshot(local);
  const remote = cards(b);
  remote.reading.results.C1 = [2, 1];
  const reply = mergeProgress(sent, remote);
  local.setItem(keys.vocabulary, JSON.stringify({ deck: 'toefl', ...cards(a, c).vocabulary }));
  assert.deepEqual(applySnapshot(local, reply), { changed: true, dirty: true });
  const after = readSnapshot(local);
  assert.deepEqual(
    after.vocabulary.records.map(([word]) => word),
    [a, b, c].sort(),
  );
  assert.equal(JSON.parse(local.getItem(keys.vocabulary)).deck, 'toefl');
  assert.deepEqual(JSON.parse(local.getItem(keys.reading)), {
    current: 4,
    results: { [today]: [1], C1: [2, 1] },
    updated: { [today]: 6 },
  });
  local.setItem = () => assert.fail('unchanged snapshots must not write');
  assert.deepEqual(applySnapshot(local, after), { changed: false, dirty: false });
});

test('reordering object properties in WebView2 does not trigger repeated uploads', () => {
  const local = storage({ [keys.vocabulary]: cards(a, b).vocabulary, [keys.log]: diary(a, b).toJSON() });
  const outgoing = readSnapshot(local);
  const reordered = JSON.parse(JSON.stringify(outgoing), (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  );
  assert.notEqual(JSON.stringify(reordered), JSON.stringify(outgoing));
  assert.deepEqual(applySnapshot(local, reordered), { changed: false, dirty: false });
});

test('a storage failure restores replaced keys and removes any new keys already written', () => {
  const local = storage({ [keys.vocabulary]: { deck: 'basic', ...cards(a).vocabulary } });
  const original = new Map(local.data);
  const incoming = cards(b);
  incoming.plan = { review: 42, learn: 22, updatedAt: 32 };
  incoming.log = diary(b).toJSON();
  const write = local.setItem;
  let writes = 0;
  local.setItem = (key, value) => {
    if (++writes === 3) throw new Error('quota');
    write(key, value);
  };
  assert.throws(() => applySnapshot(local, incoming), /quota/);
  assert.deepEqual(local.data, original);
});
