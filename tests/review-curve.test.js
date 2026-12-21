import test from 'node:test';
import assert from 'node:assert/strict';
import { moveDay } from '../public/days.js';
import {
  dueCard,
  nextCard,
  nextReview,
  planForDay,
  queueInfo,
  readProgress,
  reviewSeries,
} from '../public/vocab-engine.js';

const deck = [['alpha'], ['beta'], ['gamma'], ['delta'], ['epsilon'], ['zeta']];
const day = '2028-02-28';
const at = (offset) => moveDay(day, offset);
const learned = (offset) => nextReview(null, 'good', at(offset), 1);

test('Schedule includes today, folds in overdue words and counts each known next date once', () => {
  const records = new Map([
    ['alpha', learned(-3)],
    ['beta', learned(-1)],
    ['gamma', learned(0)],
    ['delta', nextReview({ stage: 2 }, 'good', day, 2)],
    ['epsilon', nextReview({ stage: 4 }, 'good', day, 3)],
    ['another-deck', learned(-8)],
  ]);
  const week = reviewSeries(deck, records, day, 7);
  assert.equal(week.upcoming[0].day, day);
  assert.equal(week.upcoming[1].day, '2028-02-29');
  assert.equal(week.upcoming.at(-1).day, '2028-03-05');
  assert.deepEqual(
    week.upcoming.map((p) => p.count),
    [2, 1, 0, 0, 0, 0, 0],
  );
  assert.equal(week.overdue, 1);
  assert.equal(week.later, 2);
  const month = reviewSeries(deck, records, day, 30);
  assert.equal(month.upcoming[7].count, 1);
  assert.equal(month.later, 1);
  const totals = queueInfo(deck, records, day);
  assert.equal(month.upcoming[0].count, totals.due);
  assert.equal(
    month.upcoming.reduce((sum, r) => sum + r.count, month.later),
    totals.seen,
  );
  assert.ok(month.past.every((p) => p.count === 0 && p.good === 0));
});

test('History records only first recall on due days, even if a forgotten word is relearned', () => {
  const fresh = nextReview(null, 'again', day, 1);
  const learnedToday = nextReview(fresh, 'good', day, 4);
  assert.deepEqual(learnedToday.history, []);
  const forgotten = nextReview(learnedToday, 'again', at(1), 5);
  const retry = nextReview(forgotten, 'good', at(1), 8);
  assert.deepEqual(retry.history, [[at(1), 'again']]);
  const recalled = nextReview(retry, 'good', at(2), 9);
  const early = nextReview(recalled, 'good', at(3), 10);
  assert.deepEqual(early.history, [
    [at(1), 'again'],
    [at(2), 'good'],
  ]);
  assert.deepEqual(retry.history, [[at(1), 'again']]);
  const hard = nextReview(learned(-3), 'hard', at(2), 11);
  const reviews = new Map([
    ['alpha', early],
    ['beta', hard],
  ]);
  const series = reviewSeries(deck, reviews, at(3));
  assert.deepEqual(series.past.slice(-3), [
    { day: at(1), count: 1, good: 0 },
    { day: at(2), count: 2, good: 1 },
    { day: at(3), count: 0, good: 0 },
  ]);
  assert.equal(series.past[0].day, at(-3));
});

test('Old schedules work unchanged, with no simulated recall history', () => {
  const legacy = { stage: 2, due: day, last: at(-3), retry: 0, weak: false };
  const { records } = readProgress({ records: [['beta', legacy]] }, { basic: deck });
  assert.deepEqual(records.get('beta'), { ...legacy, history: [] });
  assert.equal(dueCard(deck, records, day, 0), deck[1]);
  const reviewed = nextReview(records.get('beta'), 'good', day, 1);
  assert.equal(reviewed.due, at(7));
  assert.deepEqual(reviewed.history, [[day, 'good']]);
  assert.equal(Object.hasOwn(reviewed, 'learned'), false);
});

test('Persisted history drops duplicate, malformed, future and expired events, keeping the schedule', () => {
  const history = [
    null,
    [day, 'bad'],
    [day, 'hard'],
    [at(-1), 'good'],
    [day, 'good'],
    [at(1), 'again'],
    [at(-2), 'good', 'extra'],
    ['2028-01-32', 'good'],
    [at(-30), 'good'],
    [at(-29), 'again'],
  ];
  const raw = { deck: 'basic', records: [['alpha', { ...learned(0), history }]] };
  const { records } = readProgress(JSON.parse(JSON.stringify(raw)), { basic: deck });
  assert.equal(records.get('alpha').due, at(1));
  assert.deepEqual(records.get('alpha').history, [
    [at(-29), 'again'],
    [at(-1), 'good'],
    [day, 'hard'],
  ]);
  assert.deepEqual(reviewSeries(deck, records, day, 30).past.at(-1), { day, count: 1, good: 0 });
});

test('Reviews use a rolling 30-day window across years, including days with no activity', () => {
  let r = nextReview(null, 'good', '2026-12-01', 1);
  for (let i = 1; i <= 40; i++) r = nextReview(r, 'hard', r.due, i + 1);
  assert.equal(r.history.length, 30);
  assert.equal(r.history[0][0], '2026-12-12');
  assert.equal(r.history.at(-1)[0], '2027-01-10');
  assert.deepEqual(nextReview(r, 'good', day, 42).history, [[day, 'good']]);
  const { past, upcoming } = reviewSeries(deck, new Map([['alpha', r]]), '2027-01-12', 30);
  assert.equal(past.filter((p) => p.count).length, 28);
  assert.equal(upcoming[0].count, 1);
  assert.throws(() => reviewSeries(deck, new Map(), day, 0), RangeError);
});

test('Due-only practice skips new words, prioritizes overdue and observes the retry queue', () => {
  const records = new Map([['gamma', learned(0)]]);
  assert.equal(dueCard(deck, records, day, 0), null);
  assert.equal(nextCard(deck, records, day, 0), deck[0]);
  records.set('alpha', nextReview(learned(-1), 'again', day, 2));
  records.set('beta', nextReview(learned(-1), 'again', day, 1));
  assert.equal(dueCard(deck, records, day, 2), deck[1]);
  assert.equal(nextCard(deck, records, day, 2), deck[3]);
  records.set('delta', learned(-1));
  records.set('epsilon', learned(-2));
  assert.equal(dueCard(deck, records, day, 3), deck[4]);
  records.delete('epsilon');
  assert.equal(dueCard(deck, records, day, 3), deck[3]);
  assert.equal(dueCard(deck, records, day, 4), deck[1]);
  assert.equal(nextCard(deck, records, day, 4), deck[1]);
  assert.equal(dueCard(deck, records, at(1), 3), deck[0]);
});

test('First study date survives retries, old-word reviews and save/load', () => {
  const first = nextReview(null, 'again', at(-2), 1);
  const retry = nextReview(first, 'good', at(-2), 4);
  const review = nextReview(retry, 'hard', day, 5);
  for (const record of [first, retry, review]) assert.equal(record.learned, at(-2));
  const raw = {
    sequence: 5,
    records: [
      ['alpha', review],
      ['beta', { ...review, learned: at(1) }],
      ['gamma', { ...review, learned: '2028-02-30' }],
    ],
  };
  const { records } = readProgress(JSON.parse(JSON.stringify(raw)), { basic: deck });
  assert.deepEqual(records.get('alpha'), review);
  for (const word of ['beta', 'gamma']) {
    assert.equal(records.get(word).learned, undefined);
    assert.equal(records.get(word).due, at(1));
  }
});

test('Default plan stops at 60 due reviews and 30 new words, even with more cards available', () => {
  const rows = (prefix) => Array.from({ length: 40 }, (_, i) => [prefix + i]);
  const bank = { basic: rows('a'), common: rows('b'), advanced: rows('c'), toefl: rows('d') };
  const records = new Map();
  for (const [word] of [...bank.basic, ...bank.common]) records.set(word, learned(-1));
  for (let i = 0; i < 90; i++) {
    const plan = planForDay(bank, 'toefl', records, day, i);
    assert.equal(plan.kind, i < 60 ? 'review' : 'learn');
    assert.equal(plan.deckId, i < 40 ? 'basic' : i < 60 ? 'common' : 'toefl');
    const [word] = plan.card;
    records.set(word, nextReview(records.get(word), 'good', day, i + 1));
  }
  const done = planForDay(bank, 'toefl', records, day, 90);
  assert.deepEqual(done, {
    reviewed: 60,
    learned: 30,
    due: 20,
    fresh: 10,
    card: null,
    deckId: 'toefl',
    kind: null,
  });
  assert.equal(planForDay(bank, 'advanced', records, day, 90).card, null);
  assert.equal(planForDay(bank, 'toefl', records, day, 90, { review: 61 }).kind, 'review');
  assert.equal(planForDay(bank, 'toefl', records, day, 90, { learn: 31 }).kind, 'learn');
  const tomorrow = planForDay(bank, 'toefl', records, at(1), 90);
  assert.deepEqual([tomorrow.learned, tomorrow.reviewed, tomorrow.due], [0, 0, 50]);
});

test('Daily selection honors the earliest due date, separate limits and the selected source of new words', () => {
  const bank = { basic: deck.slice(0, 3), toefl: deck.slice(3) };
  const records = new Map([
    ['alpha', learned(-1)],
    ['delta', learned(-3)],
    ['epsilon', learned(0)],
  ]);
  const goals = { review: 1, learn: 2 };
  const plan = (focus) => planForDay(bank, 'basic', records, day, 1, goals, focus);
  assert.deepEqual(plan(), {
    reviewed: 0,
    learned: 1,
    due: 2,
    fresh: 2,
    card: deck[3],
    deckId: 'toefl',
    kind: 'review',
  });
  assert.equal(plan('learn').card, deck[1]);
  records.set('delta', nextReview(records.get('delta'), 'good', day, 2));
  assert.equal(plan('review').card, null);
  assert.equal(plan().card, deck[1]);
  records.set('beta', learned(0));
  assert.equal(plan().kind, null);
  assert.equal(plan().due, 1);
  assert.equal(plan().fresh, 1);
});

test('An unfilled review goal cannot cause early reviews or extra new words', () => {
  const bank = { basic: deck.slice(0, 2), toefl: deck.slice(2) };
  const future = nextReview(learned(-2), 'good', at(-1), 2);
  const records = new Map([['alpha', future]]);
  const goals = { review: 5, learn: 1 };
  const plan = (focus) => planForDay(bank, 'basic', records, day, 2, goals, focus);
  assert.equal(plan('review').card, null);
  assert.equal(plan().card, deck[1]);
  records.set('beta', learned(0));
  assert.equal(plan().card, null);
  assert.equal(planForDay(bank, 'toefl', records, day, 3, goals).card, null);
  assert.equal(planForDay(bank, 'basic', records, day, 3, { learn: 8 }).card, null);
});

test('Daily retries respect the three-card gap, focus and goal caps without extra counts', () => {
  const bank = { basic: deck.slice(0, 3), toefl: deck.slice(3) };
  const records = new Map([
    ['alpha', nextReview(learned(-1), 'again', day, 1)],
    ['beta', learned(-4)],
    ['delta', nextReview(null, 'again', day, 2)],
  ]);
  const plan = (seq, focus = 'auto', goals = { review: 2, learn: 2 }) =>
    planForDay(bank, 'basic', records, day, seq, goals, focus);
  assert.equal(plan(3).card, deck[1]);
  assert.equal(plan(4).card, deck[0]);
  assert.equal(plan(4).kind, 'retry');
  assert.equal(plan(4, 'learn').card, deck[2]);
  assert.equal(plan(5, 'learn').card, deck[3]);
  assert.equal(plan(5, 'review').card, deck[0]);
  const capped = { review: 1, learn: 1 };
  assert.deepEqual(plan(2, 'auto', capped), {
    reviewed: 1,
    learned: 1,
    due: 1,
    fresh: 1,
    card: deck[0],
    deckId: 'basic',
    kind: 'retry',
  });
  records.set('alpha', nextReview(records.get('alpha'), 'good', day, 3));
  assert.equal(plan(3, 'review', capped).card, null);
  assert.equal(plan(3, 'auto', capped).card, deck[3]);
  records.set('delta', nextReview(records.get('delta'), 'hard', day, 4));
  assert.deepEqual(plan(4, 'auto', capped), {
    reviewed: 1,
    learned: 1,
    due: 1,
    fresh: 1,
    card: null,
    deckId: 'basic',
    kind: null,
  });
});
