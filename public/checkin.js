import { node, button, modal, show, toast } from './ui.js';
import { StudyLog, maxGoal, kinds, monthGrid, moveDay } from './days.js';

const key = 'echo.studyDays.v1';
const labels = {
  word: ['单词', '个'],
  listening: ['听力', '次'],
  reading: ['阅读', '次'],
  conversation: ['对话', '轮'],
  writing: ['写作', '次'],
  live: ['Live', '次'],
  review: ['复习', '次'],
};
function activity(entry, includeWords = true) {
  const counts = entry?.counts;
  return kinds
    .filter((k) => (includeWords || k !== 'word') && counts?.[k])
    .map((k) => labels[k][0] + ' ' + counts[k] + ' ' + labels[k][1])
    .join(' · ');
}
function calendarIcon() {
  const icon = node('i');
  icon.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4m8-4v4M3 10h18"/><path stroke-width="2" d="m8.5 15.5 2.5 2.3 4.8-4.8"/></svg>';
  return icon;
}
export function initCheckin({ trigger, syncControl }) {
  let volatile = false;
  function read() {
    try {
      return new StudyLog(JSON.parse(localStorage.getItem(key)));
    } catch {
      volatile = true;
      return new StudyLog();
    }
  }
  let log = read(),
    today = log.today(),
    month = today.slice(0, 7);
  let draft = null;
  const panel = node('div', 'studyCheck');
  const status = node('span');
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.replaceChildren(calendarIcon(), status);
  trigger.onclick = () => open();

  function sync() {
    const info = log.summary();
    const title = info.done ? '已打卡' : '打卡';
    status.textContent = title;
    trigger.setAttribute('aria-label', title);
    trigger.title =
      title + ' · 今日单词 ' + info.words + ' / ' + info.goal + ' · 连续 ' + info.streak + ' 天';
    trigger.classList.toggle('dayComplete', info.done);
    if (modal.open && panel.isConnected) draw();
  }
  function announce() {
    sync();
    document.dispatchEvent(new Event('echo-progress'));
  }
  function change(fn) {
    rollover();
    const before = log.summary();
    if (!fn()) return false;
    try {
      localStorage.setItem(key, JSON.stringify(log));
      document.dispatchEvent(new Event('echo-sync-change'));
      volatile = false;
    } catch {
      volatile = true;
    }
    const info = log.summary();
    announce();
    if (volatile) toast('无法保存到本机，打卡记录仅本次有效。');
    else if (!before.done && info.done) {
      toast('今天已打卡，连续学习 ' + info.streak + ' 天');
    }
    return true;
  }
  function rollover() {
    const now = log.today();
    if (today === now) return;
    today = now;
    month = today.slice(0, 7);
    announce();
  }
  function open(edit = false) {
    rollover();
    draft = edit ? String(log.goal) : null;
    month = today.slice(0, 7);
    draw();
    show('学习打卡', panel);
    modal.scrollTop = 0;
    if (edit) focusDraft();
  }
  function focusDraft() {
    const input = panel.querySelector('#wordGoal');
    input?.focus();
    input?.select();
  }
  function editor() {
    const section = node('section', 'dayGoalEditor');
    const top = node('div', 'between');
    const label = node('label', '', '每天背多少个词？');
    label.htmlFor = 'wordGoal';
    const field = node('div', 'goalField');
    const input = node('input');
    input.id = 'wordGoal';
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '1';
    input.max = String(maxGoal);
    input.step = '1';
    input.value = draft;
    input.setAttribute('aria-describedby', 'goalHelp');
    field.append(input, node('span', '', '个'));
    top.append(label, field);
    const quick = node('div', 'dayQuick');
    const help = node('small', 'dayHelp');
    help.id = 'goalHelp';
    help.setAttribute('role', 'status');
    const save = button('保存目标', apply, 'primary');
    save.id = 'saveWordGoal';
    quick.append(node('span', '', '常用目标'));
    for (const value of [10, 20, 30, 50]) {
      const choice = button(
        value + '',
        () => {
          input.value = String(value);
          update();
        },
        'dayChoice',
      );
      choice.dataset.n = String(value);
      quick.append(choice);
    }
    function update() {
      draft = input.value;
      const n = Number(draft);
      const ok = /^\d+$/.test(draft) && n >= 1 && n <= maxGoal;
      input.setAttribute('aria-invalid', String(!ok));
      save.disabled = !ok;
      help.classList.toggle('dayInvalid', !ok);
      help.textContent = ok
        ? '今天起生效，保留已背词数和过往打卡记录。'
        : '请输入 1 到 ' + maxGoal + ' 之间的整数。';
      for (const el of quick.querySelectorAll('button'))
        el.setAttribute('aria-pressed', String(Number(el.dataset.n) === n));
    }
    function apply() {
      if (save.disabled) return;
      const n = Number(draft);
      draft = null;
      if (!change(() => log.setGoal(n))) draw();
      panel.querySelector('#editDailyGoal')?.focus();
    }
    input.oninput = update;
    input.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        apply();
      }
    };
    update();
    const actions = node('div', 'dayGoalActions');
    actions.append(
      button(
        '取消',
        () => {
          draft = null;
          draw();
          panel.querySelector('#editDailyGoal')?.focus();
        },
        'link',
      ),
      save,
    );
    section.append(top, quick, help, actions);
    return section;
  }
  function calendar() {
    const root = node('section', 'dayCalendar');
    const title = node('div', 'between dayMonth');
    const [year, m] = month.split('-');
    const days = monthGrid(month);
    const count = days.filter((d) => d && d <= today && log.days[d]?.done).length;
    const monthTitle = node('div', 'dayMonthTitle', year + ' 年 ' + Number(m) + ' 月');
    monthTitle.append(node('small', '', '打卡 ' + count + ' 天'));
    const controls = node('div', 'dayNav');
    const go = (value, focus) => {
      month = value;
      const next = calendar();
      root.replaceWith(next);
      next.querySelector(focus + ':not(:disabled)')?.focus();
    };
    const prev = button(
      '上个月',
      () => go(moveDay(month + '-01', -1).slice(0, 7), '.goBack'),
      'icon goBack',
      'prev',
      true,
    );
    prev.disabled = month <= '1000-01';
    const jump = button('本月', () => go(today.slice(0, 7), '.goBack'), 'link');
    const next = button(
      '下个月',
      () => go(moveDay(month + '-01', 32).slice(0, 7), '.goNext'),
      'icon goNext',
      'next',
      true,
    );
    next.disabled = jump.disabled = month >= today.slice(0, 7);
    controls.append(prev, jump, next);
    title.append(monthTitle, controls);
    const grid = node('div', 'dayGrid');
    for (const day of '一二三四五六日') grid.append(node('small', '', day));
    for (const day of days) {
      if (!day) {
        grid.append(node('span'));
        continue;
      }
      const future = day > today;
      const entry = future ? null : log.days[day];
      const cell = node('span', 'dayCell', String(Number(day.slice(-2))));
      if (future) cell.classList.add('dayFuture');
      if (entry) cell.classList.add(entry.done ? 'dayChecked' : 'dayPractice');
      if (day === today) cell.setAttribute('aria-current', 'date');
      const details = day + (entry ? (entry.done ? ' 已打卡 · ' : ' 已练习 · ') + activity(entry) : '');
      cell.title = details;
      cell.setAttribute('aria-label', details);
      grid.append(cell);
    }
    const legend = node('div', 'dayLegend');
    legend.append(
      node('span', 'filled', '已打卡'),
      node('span', 'partial', '有练习'),
      node('span', 'outline', '今天'),
    );
    root.append(title, grid, legend);
    return root;
  }
  function draw() {
    const { words, goal, done, streak } = log.summary();
    const entry = log.days[today];
    const total = Object.keys(log.days).filter((day) => day <= today && log.days[day].done).length;
    const card = node('section', 'dayStat');
    const stats = node('div', 'dayNumbers');
    for (const [title, n] of [
      ['连续打卡', streak],
      ['累计打卡', total],
    ]) {
      const stat = node('div', '', title);
      stat.append(node('strong', '', String(n)), node('span', '', '天'));
      stats.append(stat);
    }
    const head = node('div', 'between dayWords');
    const text = node('div', '', '今日单词 ');
    text.append(node('strong', '', String(words)), node('span', '', ' / ' + goal));
    const edit = button(
      '调整目标',
      () => {
        draft = String(goal);
        draw();
        focusDraft();
      },
      'link',
      'pen',
    );
    edit.id = 'editDailyGoal';
    head.append(text, edit);
    const progress = node('progress');
    progress.max = goal;
    progress.value = Math.min(words, goal);
    progress.setAttribute('aria-label', '今日背词进度');
    card.append(stats, head, progress);
    const extra = activity(entry, false);
    if (extra) card.append(node('div', 'dayExtra', extra));
    panel.replaceChildren(card);
    if (draft !== null) {
      edit.hidden = true;
      panel.append(editor());
    } else {
      const footer = node('div', 'dayAction');
      const note = node(
        'div',
        'dayActionText',
        done
          ? words >= goal
            ? '今天的背词目标已完成。'
            : '今天已打卡，还可继续背 ' + (goal - words) + ' 个词。'
          : entry
            ? '再背 ' + (goal - words) + ' 个词会自动打卡，也可以现在打卡。'
            : '完成一次练习即可打卡，背满 ' + goal + ' 个词自动打卡。',
      );
      const check = button(
        done ? '已打卡' : '今日打卡',
        () => change(() => log.check()),
        'primary',
        done ? 'tick' : 'check',
      );
      check.id = 'checkToday';
      check.disabled = done || !entry;
      footer.append(note, check);
      panel.append(footer);
    }
    if (syncControl && draft === null) panel.append(syncControl);
    panel.append(calendar());
    if (volatile) panel.append(node('div', 'dayInvalid', '本地存储不可用，当前进度仅在此窗口有效。'));
  }
  // A long-running desktop window must update without a reload at midnight
  // and after sleep, a local time-zone change, or edits in another window.
  let timer;
  function schedule() {
    clearTimeout(timer);
    rollover();
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(schedule, Math.min(3600000, midnight - now + 50));
  }
  window.addEventListener('focus', schedule);
  document.addEventListener('echo-sync-applied', () => {
    log = read();
    announce();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    log = read();
    announce();
  });
  sync();
  schedule();
  return {
    record: (kind, id) => change(() => log.record(kind, id)),
    open: () => open(),
    openGoal: () => open(true),
    summary: () => log.summary(),
  };
}
