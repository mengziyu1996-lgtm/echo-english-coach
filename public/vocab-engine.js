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
  // Merely adding a listening word has never tested it. Even on a later
  // day its first real answer belongs to the new-word quota.
  if (previous?.listening === 'new') previous = null;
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
    if (r.listening !== 'new') seen++;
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

// Hearing a difficult word can schedule it, but cannot create a score, check-in,
// or first-study date. Known words retain their real stage and recall history.
export function queueListeningWords(bank, records, today, words, goals) {
  const known = new Set(
    Object.values(bank)
      .flat()
      .map(([word]) => word),
  );
  const matched = [
    ...new Set(
      (Array.isArray(words) ? words : [])
        .map((w) => (typeof w === 'string' ? w.trim().toLowerCase() : ''))
        .filter((w) => known.has(w)),
    ),
  ];
  const added = [],
    deferred = [];
  const { reviewed, learned } = planForDay(bank, Object.keys(bank)[0], records, today, 0, goals);
  const slots = { new: (goals?.learn ?? 30) - learned, review: (goals?.review ?? 60) - reviewed };
  for (const r of records.values()) {
    if (r.listening && r.due <= today && (r.listening === 'new' || r.last !== today))
      slots[r.listening]--;
  }
  for (const word of matched) {
    const old = records.get(word);
    if (old?.listening || old?.last > today) continue;
    const listening = old ? 'review' : 'new';
    const wait = old?.last !== today && slots[listening]-- <= 0;
    const due = wait ? moveDay(today, 1) : today;
    records.set(word, {
      ...(old || { stage: 0, last: today, retry: 0, history: [] }),
      updatedAt: Date.now(),
      weak: true,
      listening,
      due: !wait && old?.due < due ? old.due : due,
    });
    added.push(word);
    if (wait) deferred.push(word);
  }
  return { added, matched, deferred };
}

// Keep distractors within a book, favor the same part of speech, and
// exclude homophones and shared glosses that would admit two answers.
export function earChoices(card, deck, random = Math.random) {
  const clean = (s) => s.replace(/[a-z]+\.\s*/g, '');
  const label = (item) => clean(item[2].split('；')[0]);
  const sound = (item) => item[1].replace(/[ˈˌ\s]/g, '');
  const pos = (item) => item[2].split('.')[0];
  const picked = [card],
    meanings = new Set(),
    voices = new Set();
  const parts = (item) =>
    clean(item[2])
      .split(/[，；、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  function remember(item) {
    parts(item).forEach((s) => meanings.add(s));
    voices.add(sound(item));
  }
  remember(card);
  const start = Math.floor(random() * deck.length);
  for (const match of [true, false]) {
    for (let step = 0; step < deck.length && picked.length < 4; step++) {
      const item = deck[(start + step) % deck.length];
      if (match && pos(item) !== pos(card)) continue;
      if (voices.has(sound(item)) || parts(item).some((s) => meanings.has(s))) continue;
      picked.push(item);
      remember(item);
    }
  }
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.map((item) => ({ word: item[0], label: label(item) }));
}

// A second miss today should not trap the learner in a one-card queue.
export function earRating(record, correct, today) {
  if (correct) return 'good';
  return record?.last === today && record.stage === 0 && record.retry > 0 ? 'hard' : 'again';
}

// Goals include all books. Listening mode can also draw explicitly queued
// words from another book, within the same daily limits.
export function planForDay(
  bank,
  deckId,
  records,
  today,
  sequence,
  { review = 60, learn = 30 } = {},
  focus = 'auto',
  listeningFirst = false,
) {
  let reviewed = 0,
    learned = 0,
    due = 0,
    fresh = 0;
  let retry, oldest, firstNew, earReview, earNew;
  const counted = new Set();
  for (const [id, deck] of Object.entries(bank)) {
    for (const card of deck) {
      const word = card[0];
      const r = records.get(word);
      if (!r || r.listening === 'new') {
        if (r?.due > today) continue;
        if (r && (listeningFirst || id === deckId) && (!earNew || r.updatedAt < earNew.time))
          earNew = { card, deckId: id, kind: 'learn', time: r.updatedAt };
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
        const after = r.listening ? 0 : r.retry;
        if ((r.listening || after > 0) && (!retry || after < retry.after))
          retry = { card, deckId: id, kind: 'retry', after };
      } else if (r.last < today && !newToday && !reviewedToday) {
        due++;
        if (r.listening && (!earReview || r.due < earReview.due))
          earReview = { card, deckId: id, kind: 'review', due: r.due };
        if (!oldest || r.due < oldest.due) oldest = { card, deckId: id, kind: 'review', due: r.due };
      }
    }
  }
  // A forgotten word already counts once. Repeat it after three other
  // answers if possible, otherwise immediately, even after the goal is met.
  let pick;
  if (retry && retry.after <= sequence) pick = retry;
  else if (listeningFirst && focus !== 'learn' && reviewed < review && earReview) pick = earReview;
  else if (listeningFirst && focus !== 'review' && learned < learn && earNew) pick = earNew;
  else if (focus !== 'learn' && reviewed < review && oldest) pick = oldest;
  else if (focus !== 'review' && learned < learn && firstNew)
    pick = earNew ?? { card: firstNew, deckId, kind: 'learn' };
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
      const history = readHistory(r.history, r.last);
      const queued = r.listening === 'new' && r.stage === 0 && !r.learned && !history.length && !r.retry;
      records.set(word, {
        stage: r.stage,
        last: r.last,
        ...(validTimestamp(r.updatedAt) && { updatedAt: r.updatedAt }),
        due: r.due,
        retry: r.retry,
        weak: r.weak === true,
        ...(r.weak === true && (queued || r.listening === 'review') && { listening: r.listening }),
        ...(validDay(r.learned) && r.learned <= r.last && { learned: r.learned }),
        history,
      });
    }
  return { deck, records, sequence };
}
