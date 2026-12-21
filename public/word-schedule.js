import { button, modal, node, show, toast } from './ui.js';
import { pronounce } from './voice.js';
import { moveDay } from './days.js';
import { intervals } from './vocab-engine.js';

const grades = { again: '忘了', hard: '模糊', good: '记住了' };

function scheduleSummary(record, today) {
  const card = node('div', 'wsSummary');
  const stage = record?.stage;
  const step = !record ? '新词' : stage === 0 ? '本轮重练' : '第 ' + stage + ' 档';
  const interval = stage ? '间隔 ' + intervals[stage - 1] + ' 天' : record ? '本轮稍后再练' : '还未评分';
  const current = node('div');
  current.append(node('small', '', '当前阶段'), node('strong', '', step), node('span', '', interval));
  const due = node('div');
  due.append(node('small', '', '下次复习'));
  if (!record) {
    due.append(node('strong', '', '评分后安排'), node('span', '', '按记忆情况调整'));
  } else {
    const late = record.due < today;
    const date = node('time', '', (late ? '原定 ' : '') + record.due);
    date.dateTime = record.due;
    const label = late
      ? '今天补练'
      : record.due === today
        ? stage === 0
          ? '今天重练'
          : '今天到期'
        : record.due === moveDay(today, 1)
          ? '明天'
          : '已安排';
    due.append(node('strong', late ? 'wsLate' : '', label), date);
  }
  card.append(current, due);
  return card;
}

function scale(stage) {
  const list = node('ol', 'wsScale');
  list.setAttribute('aria-label', '每轮复习间隔，单位为天');
  intervals.forEach((days, i) => {
    const step = node('li', '', String(days));
    if (stage === i + 1) step.setAttribute('aria-current', 'step');
    list.append(step);
  });
  return list;
}

function historyPanel(history) {
  const section = node('section', 'wsHistory');
  section.append(node('h3', '', '到期复习记录'));
  if (!history?.length) {
    section.append(node('p', '', '首次到期复习后，这里会显示当天的第一次自评。'));
    return section;
  }
  section.append(node('small', '', '只显示最近 5 个复习日的首次自评。'));
  const list = node('ol');
  for (const [day, rating] of history.slice(-5).reverse()) {
    const row = node('li', 'between');
    const date = node('time', '', day);
    date.dateTime = day;
    const grade = node('span', '', grades[rating]);
    grade.dataset.grade = rating;
    row.append(date, grade);
    list.append(row);
  }
  section.append(list);
  return section;
}

export function showWordSchedule([word, ipa, meaning], record, today) {
  const root = node('div', 'wordSchedule');
  const head = node('div', 'wsHead');
  const title = node('strong', '', word);
  title.lang = 'en';
  const play = button(
    '朗读单词',
    () =>
      pronounce(word, {
        localOnly: true,
        onEnd(error) {
          if (error && !['canceled', 'interrupted'].includes(error)) toast('请检查本机英语语音包。');
        },
      }),
    'icon',
    'sound',
    true,
  );
  head.append(title, play);
  if (ipa) head.append(node('span', '', '/' + ipa + '/'));
  root.append(
    head,
    node('p', '', meaning),
    scheduleSummary(record, today),
    node('h3', '', '每轮复习间隔（天）'),
    scale(record?.stage),
    node(
      'p',
      '',
      '从本次评分当天算起。「记住了」前进一档，最长间隔 90 天。「模糊」明天复习，「忘了」本轮重练。',
    ),
    historyPanel(record?.history),
  );
  show('单词复习详情', root);
  modal.scrollTop = 0;
}
