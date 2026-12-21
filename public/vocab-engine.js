import { moveDay, validTimestamp } from './days.js';

export const intervals = [1, 3, 7, 14, 30, 60, 90];
const ratings = ['again', 'hard', 'good'];
const historyLimit = 30;
const validDay = (day) =>
  typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && moveDay(day, 0) === day;

// Old progress stores the next date, but cannot tell us the initial recall
// result of a past review. Do not reconstruct ratings from the current stage.
function readHistory(raw, last) {
  if (!Array.isArray(raw) || !raw.length) return [];
  const from = moveDay(last, 1 - historyLimit);
  const first = new Map();
  for (const entry of raw) {
    if (!Array.isArray(entry) || entry.length !== 2) continue;
    const [day, rating] = entry;
    if (validDay(day) && day >= from && day <= last && ratings.includes(rating) && !first.has(day))
      first.set(day, rating);
  }
  return [...first].sort(([a], [b]) => a.localeCompare(b));
}

export function nextReview(previous, rating, day, sequence) {
  if (!ratings.includes(rating)) throw new TypeError('Invalid recall rating');
  const old = previous?.stage ?? 0;
  const stage = rating === 'again' ? 0 : rating === 'hard' ? 1 : Math.min(intervals.length, old + 1);
  const history = previous?.history ?? [];
  // A legacy record is already known even when its original study date is missing.
  const learned = previous ? previous.learned : day;
  // Only the first attempt on a due day measures recall. Relearning after
  // forgetting, previewing a future card and studying a new word do not.
  const review = previous && previous.due <= day && previous.last < day;
  return {
    stage,
    due: stage ? moveDay(day, intervals[stage - 1]) : day,
    retry: stage ? 0 : sequence + 3,
    last: day,
    updatedAt: Date.now(),
    weak: rating !== 'good',
    ...(learned && { learned }),
    history: readHistory(review ? [...history, [day, rating]] : history, day),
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

export function reviewSeries(deck, records, today, days = 7) {
  if (!Number.isInteger(days) || days < 1 || days > historyLimit)
    throw new RangeError('Invalid review window');
  const upcoming = Array.from({ length: days }, (_, i) => ({ day: moveDay(today, i), count: 0 }));
  const past = Array.from({ length: days }, (_, i) => ({
    day: moveDay(today, i - days + 1),
    count: 0,
    good: 0,
  }));
  const scheduled = new Map(upcoming.map((point) => [point.day, point]));
  const reviewed = new Map(past.map((point) => [point.day, point]));
  let overdue = 0,
    later = 0;
  for (const [word] of deck) {
    const r = records.get(word);
    if (!r) continue;
    // Only the very next due date is known. Future intervals depend on answers.
    if (r.due < today) overdue++;
    const next = r.due <= today ? upcoming[0] : scheduled.get(r.due);
    if (next) next.count++;
    else later++;
    for (const [day, rating] of r.history ?? []) {
      const point = reviewed.get(day);
      if (!point) continue;
      point.count++;
      if (rating === 'good') point.good++;
    }
  }
  return { upcoming, past, overdue, later };
}

// Goals include all books. Changing the selected book changes only the source
// of fresh cards, never the daily counters or the backlog of older cards.
export function planForDay(
  bank,
  deckId,
  records,
  today,
  sequence,
  { review = 60, learn = 30 } = {},
  focus = 'auto',
) {
  let reviewed = 0,
    learned = 0,
    due = 0,
    fresh = 0;
  let retry, oldest, firstNew;
  const counted = new Set();
  for (const [id, deck] of Object.entries(bank)) {
    for (const card of deck) {
      const word = card[0];
      const r = records.get(word);
      if (!r) {
        if (id === deckId) {
          fresh++;
          firstNew ??= card;
        }
        continue;
      }
      if (counted.has(word)) continue;
      counted.add(word);
      const newToday = r.learned === today;
      const reviewedToday = !newToday && r.history?.some(([day]) => day === today);
      if (newToday) learned++;
      if (reviewedToday) reviewed++;
      if (r.due > today) continue;
      if (r.last === today) {
        const group = newToday ? 'learn' : 'review';
        if (focus !== 'auto' && focus !== group) continue;
        if (r.retry > 0 && (!retry || r.retry < retry.after))
          retry = { card, deckId: id, kind: 'retry', after: r.retry };
      } else if (r.last < today && !newToday && !reviewedToday) {
        due++;
        if (!oldest || r.due < oldest.due) oldest = { card, deckId: id, kind: 'review', due: r.due };
      }
    }
  }
  // A forgotten word already counts once. Repeat it after three other
  // answers if possible, otherwise immediately, even after the goal is met.
  let pick;
  if (retry && retry.after <= sequence) pick = retry;
  else if (focus !== 'learn' && reviewed < review && oldest) pick = oldest;
  else if (focus !== 'review' && learned < learn && firstNew)
    pick = { card: firstNew, deckId, kind: 'learn' };
  else pick = retry;
  return {
    reviewed,
    learned,
    due,
    fresh,
    card: pick?.card ?? null,
    deckId: pick?.deckId ?? deckId,
    kind: pick?.kind ?? null,
  };
}

// Overdue reviews precede new cards. Wait for three other answers before
// repeating a forgotten word, unless no other card is available.
export function nextCard(deck, records, day, sequence) {
  return pickCard(deck, records, day, sequence, true);
}
export function dueCard(deck, records, day, sequence) {
  return pickCard(deck, records, day, sequence, false);
}
function pickCard(deck, records, day, sequence, includeNew) {
  let due = null,
    soonest = '',
    fresh = null,
    waiting = null,
    first = Infinity;
  for (const item of deck) {
    const r = records.get(item[0]);
    if (!r) {
      if (includeNew) fresh ??= item;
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
        !validDay(r.last) ||
        !validDay(r.due)
      )
        continue;
      records.set(word, {
        stage: r.stage,
        last: r.last,
        ...(validTimestamp(r.updatedAt) && { updatedAt: r.updatedAt }),
        due: r.due,
        retry: r.retry,
        weak: r.weak === true,
        ...(validDay(r.learned) && r.learned <= r.last && { learned: r.learned }),
        history: readHistory(r.history, r.last),
      });
    }
  return { deck, records, sequence };
}
