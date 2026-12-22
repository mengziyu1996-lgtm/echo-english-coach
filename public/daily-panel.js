import { $, button, node, modal, show, toast } from './ui.js';
import { levels } from './lessons.js';
import { providerLabel } from './models.js';
import { skills } from './listen-skills.js';

export function dailyPanel({ daily, names, getRoute, getModel, openPack, selected, training }) {
  const panel = $('#dailyPanel'),
    open = $('#dailyOpen'),
    status = $('#dailyStatus');
  const label = (id) => providerLabel(names[id], getModel(id));

  function draw() {
    const { day, pack, status: stage, route, enabled, difficulty, volatile } = daily.get();
    const [, m, d] = day.split('-');
    $('.dailyDate b').textContent = Number(m) + '月';
    $('.dailyDate span').textContent = d;
    const active = !!pack && selected(pack);
    panel.classList.toggle('current', active);
    panel.dataset.state = stage;
    open.setAttribute('aria-pressed', String(active));
    const copy = {
      idle: '正在准备…',
      loading: names[route] + ' · 正在出题…',
      off: '自动更新已关 · 设置',
      failed: '更新未完成 · 查看原因',
      ready: active ? '听力 · 阅读 · 写作 · 对话' : '打开今日听力',
    };
    status.textContent = volatile ? '仅本次有效 · 请检查存储' : copy[stage];
    open.title =
      day +
      ' · ' +
      (pack
        ? providerLabel(names[pack.provider], pack.model) + ' · ' + pack.level
        : stage === 'loading'
          ? names[route] + ' · ' + difficulty
          : status.textContent);
    $('#dailySettings').title = '每日更新设置 · ' + (enabled ? '已开启' : '已关闭');
  }
  function settings() {
    const { enabled, level, track } = daily.get();
    const card = node('div', 'dailyForm');
    const row = node('label', 'between toggle', '每天自动出题');
    const on = node('input');
    on.type = 'checkbox';
    on.id = 'dailyAuto';
    on.checked = enabled;
    row.append(on, node('span'));
    const trackRow = node('label', 'between', '训练方向');
    const course = node('select');
    course.id = 'dailyTrack';
    course.add(new Option('美国学术会议', 'conference'));
    course.add(new Option('日常与工作', 'everyday'));
    course.value = track;
    trackRow.append(course);
    const levelRow = node('label', 'between', '出题难度');
    const select = node('select');
    select.id = 'dailyLevel';
    for (const [id, name] of Object.entries(levels)) select.add(new Option(id + ' ' + name, id));
    select.value = level;
    levelRow.append(select);
    const text = node(
      'p',
      '',
      '每天首次打开时生成一套听力、阅读、写作和对话练习。当天重开会沿用已保存的内容。',
    );
    const model = node('p', '', '出题模型 · ' + label(getRoute()) + '。可在右上角更改模型。');
    const focus = training.focus();
    if (focus.length)
      text.append(' 下次听力出题侧重' + focus.map((id) => skills[id]).join('、') + '，只附加练习类别。');
    const cost = node(
      'p',
      '',
      getRoute() === 'ollama'
        ? '只使用本机 Ollama。'
        : getRoute() === 'auto'
          ? '自动调度会使用云端额度。失败时可尝试另外两路。'
          : '使用所选模型的云端额度。',
    );
    const msg = node('p', 'dailyNotice');
    msg.setAttribute('role', 'status');
    const actions = node('div', 'actions');
    function apply(run) {
      const start = !enabled && on.checked;
      const ok = daily.configure(on.checked, select.value, course.value);
      modal.close();
      if (!ok) toast('无法保存设置，仅在当前窗口有效。');
      else if (daily.get().pack || daily.get().status === 'loading')
        toast(on.checked ? '已保存，下一套练习使用新设置。' : '已关闭自动更新。');
      if (!daily.get().pack && (run || start)) daily.refresh(true);
    }
    const run = button('立即出题', () => apply(true), 'primary', 'magic');
    run.id = 'dailyRetry';
    const save = button('保存设置', () => apply(false), 'border');
    save.id = 'dailySave';
    actions.append(save, run);
    function live(s) {
      run.hidden = !!s.pack || s.status === 'loading' || s.status === 'idle';
      run.lastChild.textContent = s.status === 'failed' ? '重试出题' : '立即出题';
      save.className = run.hidden ? 'primary' : 'border';
      msg.textContent = s.pack
        ? s.volatile
          ? '本次练习未能保存。'
          : '今日已更新 · ' + s.pack.level + ' · ' + providerLabel(names[s.pack.provider], s.pack.model)
        : s.status === 'loading'
          ? names[s.route] + ' 正在生成 ' + s.difficulty + ' 练习，可先练内置题。'
          : s.status === 'failed'
            ? s.error
            : '开启后将自动生成今天的练习。';
    }
    card.append(row, trackRow, levelRow, text, model, cost, msg, actions);
    live(daily.get());
    const unsub = daily.subscribe(live);
    modal.addEventListener('close', unsub, { once: true });
    show('每日更新', card);
  }
  open.onclick = () => {
    const { pack } = daily.get();
    if (pack) {
      if (!selected(pack)) openPack(pack);
      else settings();
    } else settings();
  };
  $('#dailySettings').onclick = settings;
  daily.subscribe(draw);
  draw();
  return draw;
}
