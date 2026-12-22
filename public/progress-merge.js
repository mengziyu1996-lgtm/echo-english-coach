import { readProgress } from './vocab-engine.js';
import { wordBank } from './word-bank.js';
import { mergeSkills, skillKey } from './listen-skills.js';
import { StudyLog, maxGoal, kinds, validTimestamp, localDay, moveDay, fingerprint } from './days.js';

export const keys = {
  skills: skillKey,
  vocabulary: 'echo.vocabulary.v1',
  plan: 'echo.plan.v1',
  log: 'echo.studyDays.v1',
  reading: 'echo.reading.v1',
};
const books = ['A1', 'A2', 'B1', 'B2', 'C1'];
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const goal = (n) => Number.isInteger(n) && n >= 1 && n <= maxGoal;
const requireValid = (value) => {
  if (!value) throw new TypeError('Invalid progress data');
};
export function readPlan(raw) {
  return {
    review: goal(raw?.review) ? raw.review : 60,
    learn: goal(raw?.learn) ? raw.learn : 30,
    updatedAt:
      validTimestamp(raw?.updatedAt) && raw.updatedAt
        ? raw.updatedAt
        : (goal(raw?.review) && raw.review !== 60) || (goal(raw?.learn) && raw.learn !== 30)
          ? 1
          : 0,
  };
}

// Keep device settings and generated lessons local. Crossing the desktop pipe
// does not bypass validation -- the Node worker rebuilds the same allowlist.
export function readSnapshot(storage) {
  function get(key, fallback) {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    requireValid(object(value));
    return value;
  }
  const vocabulary = get(keys.vocabulary, { sequence: 0, records: [] });
  const reading = get(keys.reading, {});
  const snapshot = {
    version: 1,
    skills: JSON.parse(storage.getItem(keys.skills) ?? '[]'),
    vocabulary: { sequence: vocabulary.sequence, records: vocabulary.records },
    plan: readPlan(get(keys.plan, null)),
    log: get(keys.log, new StudyLog().toJSON()),
    reading: readBooks(reading),
  };
  return mergeProgress(snapshot, null);
}
function readBooks(raw) {
  const results = {},
    updated = {};
  for (const id of books) {
    const answers = raw.results?.[id];
    const stamp = raw.updated?.[id] ?? 0;
    requireValid(validTimestamp(stamp));
    if (answers !== undefined) {
      requireValid(
        Array.isArray(answers) &&
          answers.length === 2 &&
          answers.every((n) => Number.isInteger(n) && n >= 0 && n <= 2),
      );
      results[id] = answers.slice();
    }
    if (stamp) updated[id] = stamp;
  }
  return { results, updated };
}
function validate(data) {
  const compatible = data?.version === 1 || (data?.version === 2 && Array.isArray(data.skills));
  requireValid(compatible && object(data.log) && object(data.plan) && object(data.reading));
  const { vocabulary: v, plan, log, reading } = data;
  requireValid(
    Array.isArray(v?.records) &&
      v.records.length <= maxGoal &&
      Number.isSafeInteger(v.sequence) &&
      v.sequence >= 0,
  );
  const { records } = readProgress(v, wordBank);
  requireValid(records.size === v.records.length);
  for (const [word, r] of v.records) {
    const normalized = records.get(word);
    requireValid(
      typeof r.weak === 'boolean' &&
        (r.history === undefined ||
          (Array.isArray(r.history) && r.history.length === normalized.history.length)) &&
        r.updatedAt === normalized.updatedAt &&
        r.learned === normalized.learned &&
        r.listening === normalized.listening,
    );
  }
  requireValid(goal(plan.review) && goal(plan.learn) && validTimestamp(plan.updatedAt));
  requireValid(
    goal(log.goal) && object(log.days) && object(log.seen) && validTimestamp(log.goalUpdatedAt ?? 0),
  );
  const diary = new StudyLog(log);
  requireValid(Object.keys(diary.days).length === Object.keys(log.days).length);
  for (const [date, entry] of Object.entries(log.days)) {
    requireValid(
      typeof entry.done === 'boolean' &&
        object(entry.counts) &&
        Object.keys(entry.counts).length === Object.keys(diary.days[date].counts).length,
    );
  }
  for (const [day, tokens] of Object.entries(log.seen)) {
    requireValid(Array.isArray(tokens) && diary.seen[day]?.size === tokens.length);
  }
  requireValid(
    object(reading.results) &&
      object(reading.updated) &&
      [...Object.keys(reading.results), ...Object.keys(reading.updated)].every((id) =>
        books.includes(id),
      ),
  );
  // Use the same retention window on both sides of a time-zone boundary.
  const cleanLog = diary.toJSON();
  cleanLog.seen = Object.fromEntries(Object.entries(diary.seen).map(([day, ids]) => [day, [...ids]]));
  return {
    records,
    sequence: v.sequence,
    skills: mergeSkills(data.skills),
    plan: readPlan(plan),
    log: cleanLog,
    reading: readBooks(reading),
  };
}
function prefer(a, b) {
  if (!a || !b) return a || b;
  const time = (a.updatedAt || 0) - (b.updatedAt || 0);
  return time ? (time > 0 ? a : b) : JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}
function union(a, b) {
  return [...new Set([...a, ...b])].sort();
}
function combineRecord(a, b) {
  if (!a || !b) return a || b;
  if (a.listening === 'new' && b.listening !== 'new') return b;
  if (b.listening === 'new' && a.listening !== 'new') return a;
  // A newer review owns the next interval. Preserve unique dates even when
  // both machines worked offline. Equal-day conflicts count as one attempt.
  const latest = a.last === b.last ? prefer(a, b) : a.last > b.last ? a : b;
  const first = [a.learned, b.learned].filter(Boolean).sort()[0];
  const from = moveDay(latest.last, -29);
  const history = new Map();
  for (const [date, grade] of [...(latest === a ? b : a).history, ...latest.history]) {
    if (date >= from && date !== first) history.set(date, grade);
  }
  const value = { ...latest, history: [...history].sort(([a], [b]) => a.localeCompare(b)) };
  if (first) value.learned = first;
  return value;
}
let legacyWords;
function upgradeWord(id) {
  if (id.includes('.')) return id;
  legacyWords ??= new Set(
    Object.values(wordBank)
      .flat()
      .map(([word]) => fingerprint('word|' + word.trim().toLowerCase())),
  );
  return legacyWords.has(id) ? 'word.' + id : id;
}
function mergeLog(a, b) {
  const days = {},
    seen = {};
  const targets = [a, b].map((log) => ({
    goal: log.goal,
    updatedAt: log.goalUpdatedAt ?? (log.goal === 10 ? 0 : 1),
  }));
  const choice = prefer(...targets);
  const dates = union(Object.keys(a.days), Object.keys(b.days));
  const from = dates.length ? moveDay(dates.at(-1), -29) : '';
  for (const date of dates) {
    const left = a.days[date],
      right = b.days[date];
    const oldA = a.seen[date] || [],
      oldB = b.seen[date] || [];
    const taggedByToken = new Map(
      [...oldA, ...oldB].filter((id) => id.includes('.')).map((id) => [id.split('.')[1], id]),
    );
    const upgrade = (id) => taggedByToken.get(id) || upgradeWord(id);
    const x = oldA.map(upgrade),
      y = oldB.map(upgrade);
    const ids = union(x, y);
    const counts = {};
    for (const kind of kinds) {
      const tagged = (values) => values.filter((id) => id.startsWith(kind + '.')).length;
      // Once a device ages out IDs, its totals may already include every
      // known activity. Never add those totals to the other device's IDs.
      const l = left?.counts[kind] || 0,
        r = right?.counts[kind] || 0;
      const shared = Math.max(0, Math.min(l - tagged(x), r - tagged(y)));
      const n = Math.max(l, r, shared + tagged(ids));
      if (n) counts[kind] = n;
    }
    if (ids.length && date >= from) seen[date] = ids;
    const done = !!(left?.done || right?.done || (date === localDay() && counts.word >= choice.goal));
    days[date] = { done, counts };
  }
  return { goal: choice.goal, ...(choice.updatedAt && { goalUpdatedAt: choice.updatedAt }), days, seen };
}
function mergeBooks(a, b) {
  const results = {},
    updated = {};
  for (const id of books) {
    const record = (book) => ({ updatedAt: book.updated[id] || 0, answers: book.results[id] ?? null });
    const item = prefer(record(a), record(b));
    // Old attempts lack timestamps. A reset always carries a positive timestamp.
    const answers = item.updatedAt ? item.answers : prefer(a.results[id], b.results[id]);
    if (answers) results[id] = answers;
    if (item.updatedAt) updated[id] = item.updatedAt;
  }
  return { results, updated };
}
export function mergeProgress(local, remote) {
  const a = validate(local),
    b = remote === null ? a : validate(remote);
  const sequence = Math.max(a.sequence, b.sequence);
  const pairs = union(a.records.keys(), b.records.keys()).map((word) => [
    word,
    combineRecord(a.records.get(word), b.records.get(word)),
  ]);
  // Normalize order for byte-identical snapshots and no-op syncs.
  const records = [...readProgress({ records: pairs, sequence }, wordBank).records];
  const skills = mergeSkills(a.skills, b.skills);
  // Older desktop clients discard unknown fields. Once a listening entry
  // exists, make them stop safely until they upgrade instead of erasing it.
  const enhanced =
    skills.length > 0 ||
    records.some(([, r]) => r.listening) ||
    remote?.version === 2 ||
    local.version === 2;
  return {
    version: enhanced ? 2 : 1,
    ...(enhanced && { skills }),
    vocabulary: { sequence, records },
    plan: prefer(a.plan, b.plan),
    log: mergeLog(a.log, b.log),
    reading: mergeBooks(a.reading, b.reading),
  };
}

// WebView2 can reorder object properties on the way back from the native
// host. Only differences in values and array order require another upload.
function equalJSON(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((value, i) => equalJSON(value, b[i]));
  if (Array.isArray(b)) return false;
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((key) => Object.hasOwn(b, key) && equalJSON(a[key], b[key]))
  );
}

// Re-read before applying a response so cards answered in flight survive.
// Only write changed fields. Roll back on quota errors before notifying views.
export function applySnapshot(storage, incoming) {
  const before = readSnapshot(storage),
    merged = mergeProgress(before, incoming);
  const changes = [];
  for (const [name, key] of Object.entries(keys)) {
    if (equalJSON(before[name], merged[name])) continue;
    const raw = storage.getItem(key);
    const previous = JSON.parse(raw) || {};
    let value = merged[name];
    if (name === 'vocabulary') value = { ...value, deck: previous.deck || 'basic' };
    if (name === 'reading') {
      const results = { ...previous.results },
        updated = { ...previous.updated };
      for (const id of books) {
        delete results[id];
        delete updated[id];
      }
      value = {
        current: previous.current ?? 2,
        results: { ...results, ...value.results },
        updated: { ...updated, ...value.updated },
      };
    }
    changes.push([key, raw, JSON.stringify(value)]);
  }
  const written = [];
  try {
    for (const [key, raw, text] of changes) {
      storage.setItem(key, text);
      written.push([key, raw]);
    }
  } catch (error) {
    for (const [key, raw] of written.reverse())
      raw === null ? storage.removeItem(key) : storage.setItem(key, raw);
    throw error;
  }
  return { changed: changes.length > 0, dirty: !equalJSON(merged, incoming) };
}
