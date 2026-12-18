import { moveDay } from './days.js';

export const intervals = [1, 3, 7, 14, 30, 60, 90];
export function nextReview(previous, rating, day, sequence) {
  if (!['again', 'hard', 'good'].includes(rating)) throw new TypeError('Invalid recall rating');
  const old = previous?.stage ?? 0;
  const stage = rating === 'again' ? 0 : rating === 'hard' ? 1 : Math.min(intervals.length, old + 1);
  return {
    stage,
    due: stage ? moveDay(day, intervals[stage - 1]) : day,
    retry: stage ? 0 : sequence + 3,
    last: day,
    weak: rating !== 'good',
  };
}

export function queueInfo(deck, records, day) {
  let seen = 0,
    due = 0,
    weak = 0;
  for (const [word] of deck) {
    const r = records.get(word);
    if (!r) continue;
    seen++;
    if (r.due <= day) due++;
    if (r.weak) weak++;
  }
  return { seen, due, weak };
}

// Overdue reviews precede new cards. Wait for three other answers before
// repeating a forgotten word, unless no other card is available.
export function nextCard(deck, records, day, sequence) {
  let due = null,
    soonest = '',
    fresh = null,
    waiting = null,
    first = Infinity;
  for (const item of deck) {
    const r = records.get(item[0]);
    if (!r) {
      fresh ??= item;
      continue;
    }
    if (r.due > day) continue;
    if (r.last === day && r.retry > sequence) {
      if (r.retry < first) {
        first = r.retry;
        waiting = item;
      }
    } else if (!due || r.due < soonest) {
      due = item;
      soonest = r.due;
    }
  }
  return due || fresh || waiting;
}
export function readProgress(raw, bank) {
  const names = new Set(
    Object.values(bank)
      .flat()
      .map((row) => row[0]),
  );
  const deck = Object.hasOwn(bank, raw?.deck) ? raw.deck : 'basic';
  const records = new Map();
  const sequence = Number.isSafeInteger(raw?.sequence) && raw.sequence >= 0 ? raw.sequence : 0;
  if (Array.isArray(raw?.records))
    for (const entry of raw.records) {
      if (!Array.isArray(entry)) continue;
      const [word, r] = entry;
      if (
        !names.has(word) ||
        !r ||
        !Number.isInteger(r.stage) ||
        r.stage < 0 ||
        r.stage > intervals.length ||
        !Number.isSafeInteger(r.retry) ||
        r.retry < 0 ||
        r.retry > sequence + 3 ||
        ![r.last, r.due].every(
          (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && moveDay(day, 0) === day,
        )
      )
        continue;
      records.set(word, {
        stage: r.stage,
        last: r.last,
        due: r.due,
        retry: r.retry,
        weak: r.weak === true,
      });
    }
  return { deck, records, sequence };
}
