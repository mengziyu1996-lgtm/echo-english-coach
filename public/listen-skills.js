import { fingerprint, localDay, moveDay } from './days.js';

export const skillKey = 'echo.listeningSkills.v1';
export const skills = {
  logic: '逻辑与转折',
  gist: '报告主旨',
  intent: '提问意图',
  numbers: '数字与时间',
  vocabulary: '听音辨词',
  detail: '关键信息',
  speech: '连读与弱读',
};

// The exercise ID never contains an answer, a draft or a recording.
// Only the first attempt per exercise per local day contributes to the report.
function valid(row) {
  return (
    Array.isArray(row) &&
    row.length === 4 &&
    typeof row[0] === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(row[0]) &&
    moveDay(row[0], 0) === row[0] &&
    typeof row[1] === 'string' &&
    /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(row[1]) &&
    typeof row[2] === 'string' &&
    Object.hasOwn(skills, row[2]) &&
    ['hit', 'miss', 'note'].includes(row[3])
  );
}
export function mergeSkills(left = [], right = []) {
  const unique = new Map();
  for (const group of [left, right]) {
    if (!Array.isArray(group) || group.length > 5000) throw new TypeError('Invalid listening history');
    for (const item of group) {
      if (!valid(item)) throw new TypeError('Invalid listening entry');
      const [date, id] = item;
      const key = date + '/' + id;
      const existing = unique.get(key);
      // In an offline tie retain evidence of a miss rather than counting twice.
      if (!existing || item[3] > existing[3] || (item[3] === existing[3] && item[2] < existing[2]))
        unique.set(key, item);
    }
  }
  const ordered = [...unique.keys()].sort().slice(-4999);
  if (!ordered.length) return [];
  const cutoff = moveDay(ordered.at(-1).slice(0, 10), -29);
  return ordered.filter((key) => key.slice(0, 10) >= cutoff).map((key) => unique.get(key));
}

export function reportFor(history, today = localDay()) {
  const start = moveDay(today, -6);
  const rows = Object.entries(skills).map(([id, label]) => ({
    id,
    label,
    total: 0,
    misses: 0,
    notes: 0,
  }));
  for (const [day, , skill, result] of history) {
    if (day < start || day > today) continue;
    const row = rows.find((item) => item.id === skill);
    if (result === 'note') row.notes++;
    else {
      row.total++;
      if (result === 'miss') row.misses++;
    }
  }
  const weight = ({ misses, total, notes }) => misses + notes + misses / (total + 1);
  rows.sort((a, b) => weight(b) - weight(a) || b.total - a.total);
  const focus = rows
    .filter((row) => weight(row) > 0)
    .slice(0, 2)
    .map((row) => row.id);
  return { rows, focus };
}
export function quizSkill(question) {
  if (/意图|想问|想知道|目的|想确认|追问|质疑|澄清|问的|提问|真正想/.test(question)) return 'intent';
  if (/多少|几[点分钟天年月时]|时间|什么时候|多久|何时|价格|哪一天|费用|日期|时长/.test(question))
    return 'numbers';
  if (/转折|为什么|原因|所以|因果|区别|关系|推断|推论|说明了|依据|相比/.test(question)) return 'logic';
  if (/主旨|主要|主题|结论|中心|重点|核心|大意/.test(question)) return 'gist';
  return 'detail';
}

// Classify the source cue, never guess a learner's reason for missing it.
export function retellSkill(role, line) {
  if (/提问|追问|疑问|质疑|澄清|请求/.test(role) || /\?\s*$/.test(line)) return 'intent';
  if (
    /对照|转折|原因|因果|局限|让步|限定|反驳|换言之|比较/.test(role) ||
    /\b(but|though|although|however|that said|whereas|therefore|because|instead|in other words|as a result)\b/i.test(
      line,
    )
  )
    return 'logic';
  if (
    /数量|时间|比例|价格/.test(role) ||
    /\d|\b(percent|twice|thousand|million|minutes|hours)\b/i.test(line)
  )
    return 'numbers';
  return 'gist';
}

export function createSkills({
  store = () => window.localStorage,
  today = localDay,
  notify = () => {},
  onError = () => {},
} = {}) {
  let history = [];
  function reload() {
    try {
      history = mergeSkills(JSON.parse(store().getItem(skillKey) || '[]'));
    } catch {
      onError();
    }
  }
  reload();
  function record({ id, skill, correct, note = false }) {
    if (
      typeof id !== 'string' ||
      !id ||
      !Object.hasOwn(skills, skill) ||
      (!note && typeof correct !== 'boolean')
    )
      return false;
    const day = today();
    const token = fingerprint((note ? 'note|' : 'score|') + id);
    if (history.some(([d, key]) => d === day && key === token)) return false;
    history = mergeSkills(history, [[day, token, skill, note ? 'note' : correct ? 'hit' : 'miss']]);
    try {
      store().setItem(skillKey, JSON.stringify(history));
    } catch {
      onError();
    }
    notify();
    return true;
  }
  const report = () => reportFor(history, today());
  return { record, reload, report, focus: () => report().focus };
}
