// Calendar days follow the computer's local clock. Do date arithmetic at noon
// so DST changes don't turn a previous day into a duplicate or skipped date.
const pad = (value) => String(value).padStart(2, '0');
export function localDay(date = new Date()) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}
export function moveDay(day, delta) {
  const [year, month, date] = day.split('-').map(Number);
  return localDay(new Date(year, month - 1, date + delta, 12));
}
export function monthGrid(month) {
  const [year, number] = month.split('-').map(Number);
  const start = new Date(year, number - 1, 1, 12);
  const end = new Date(year, number, 0, 12);
  const cells = Array((start.getDay() + 6) % 7).fill('');
  for (let i = 1; i <= end.getDate(); i++) cells.push(month + '-' + pad(i));
  return cells;
}

export const kinds = ['word', 'listening', 'reading', 'conversation', 'writing', 'live', 'review'];
export const maxGoal = 8000;
export const validTimestamp = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
const validGoal = (n) => Number.isInteger(n) && n >= 1 && n <= maxGoal;
const validDay = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && moveDay(day, 0) === day;

// Only keep opaque fingerprints for de-duplication. Never write a sentence,
// recording, or dictionary entry into the check-in history.
export function fingerprint(value) {
  let a = 0x811c9dc5,
    b = 0x9e3779b9;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b ^ value.charCodeAt(i), 2246822507);
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
}
export class StudyLog {
  constructor(data, clock = () => new Date()) {
    this.clock = clock;
    this.goal = validGoal(data?.goal) ? data.goal : 10;
    if (validGoal(data?.goal) && validTimestamp(data.goalUpdatedAt))
      this.goalUpdatedAt = data.goalUpdatedAt;
    this.days = Object.create(null);
    for (const [day, entry] of Object.entries(data?.days || {})) {
      if (!validDay(day)) continue;
      const counts = {};
      for (const kind of kinds) {
        const n = entry?.counts?.[kind];
        if (Number.isSafeInteger(n) && n > 0) counts[kind] = n;
      }
      if (Object.keys(counts).length) this.days[day] = { done: entry.done === true, counts };
    }
    this.seen = Object.create(null);
    for (const [day, ids] of Object.entries(data?.seen || {})) {
      if (this.days[day] && Array.isArray(ids)) {
        this.seen[day] = new Set(
          ids.filter(
            (s) =>
              typeof s === 'string' &&
              /^(?:(?:word|listening|reading|conversation|writing|live|review)\.)?[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(
                s,
              ),
          ),
        );
      }
    }
  }
  today() {
    return localDay(this.clock());
  }
  toJSON() {
    // Historical counts suffice for the calendar. Remember neighbouring
    // days' IDs as well so a time zone change doesn't double count them.
    const from = moveDay(this.today(), -2);
    const seen = {};
    for (const day of Object.keys(this.seen)) {
      if (day >= from && this.seen[day].size) seen[day] = [...this.seen[day]];
    }
    return {
      goal: this.goal,
      ...(validTimestamp(this.goalUpdatedAt) && { goalUpdatedAt: this.goalUpdatedAt }),
      days: this.days,
      seen,
    };
  }
  summary() {
    const today = this.today();
    const done = this.days[today]?.done === true;
    let streak = 0;
    let d = done ? today : moveDay(today, -1);
    while (this.days[d]?.done) {
      streak++;
      d = moveDay(d, -1);
    }
    return { today, goal: this.goal, words: this.days[today]?.counts.word || 0, done, streak };
  }
  record(kind, id) {
    if (!kinds.includes(kind)) return false;
    const day = this.today();
    let token;
    if (id != null) {
      if (typeof id !== 'string' && !Number.isSafeInteger(id)) return false;
      const key = String(id).trim().toLowerCase();
      if (!key) return false;
      token = fingerprint(kind + '|' + key);
    } else if (kind === 'word') return false;
    else token = fingerprint(crypto.randomUUID());
    // A kind prefix lets two devices union a day's distinct activities.
    // Accept older, unprefixed IDs too when upgrading in the middle of a day.
    const seen = (this.seen[day] ||= new Set());
    if (seen.has(token) || seen.has(kind + '.' + token)) return false;
    seen.add(kind + '.' + token);
    const entry = (this.days[day] ||= { done: false, counts: {} });
    entry.counts[kind] = (entry.counts[kind] || 0) + 1;
    if (entry.counts.word >= this.goal) entry.done = true;
    return true;
  }
  setGoal(n) {
    if (!validGoal(n) || this.goal === n) return false;
    this.goal = n;
    this.goalUpdatedAt = Date.now();
    const entry = this.days[this.today()];
    if (entry?.counts.word >= n) entry.done = true;
    return true;
  }
  check() {
    const entry = this.days[this.today()];
    if (!entry || entry.done) return false;
    entry.done = true;
    return true;
  }
}
