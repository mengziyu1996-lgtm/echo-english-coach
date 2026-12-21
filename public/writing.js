import { providerLabel } from './models.js';
import { sceneArt } from './art.js';
import { levels } from './lessons.js';
import { node, button, mark, listen, toast } from './ui.js';

const topics = [
  {
    scene: 'friend',
    name: '周末邀约',
    en: 'Weekend plans',
    kind: '朋友短信',
    task: '约朋友周末去公园野餐。说说你会带什么，提议一个碰面时间，再问问对方的想法。',
    opening: 'Are you free for a picnic this Saturday?',
  },
  {
    scene: 'meeting',
    name: '调整会议时间',
    en: 'A change of plans',
    kind: '工作邮件',
    task: '写封邮件给同事，说明为什么无法参加明早的会议。提出两个备选时间，请对方确认。',
    opening: 'Could we move our meeting to later this week?',
  },
  {
    scene: 'hotel',
    name: '入住前的请求',
    en: 'Before check-in',
    kind: '旅行咨询',
    task: '你会在上午抵达酒店。告知到达时间，询问能否提前入住，以及在哪里寄存行李。',
    opening: 'I have a reservation for next Friday.',
  },
  {
    scene: 'interview',
    name: '面试后致谢',
    en: 'After the interview',
    kind: '感谢信',
    task: '给面试官写一封简短的感谢信。提到交谈中让你印象深刻的一件事，并表达你对职位的兴趣。',
    opening: 'Thank you for taking the time to speak with me today.',
  },
  {
    scene: 'free',
    name: '自选话题',
    en: 'Free writing',
    kind: '自由写作',
    opening: 'Something unexpected happened this week.',
  },
];

export function initWriting({ root, api, names, getRoute, progress, daily }) {
  root.innerHTML = `
    <aside class="card">
      <div class="writeArt"></div>
      <div class="inset">
        <h1></h1><p class="writeEn" lang="en"></p>
        <p class="writeDailyStatus" role="status" hidden></p>
        <div class="writeMenu" aria-label="选择写作题目"></div>
      </div>
    </aside>
    <section class="card writePanel">
      <div class="panelHead between"><h2>英文写作</h2><select aria-label="写作难度"></select></div>
      <div class="writeBody">
        <div class="writeTask">
          <div class="between"><h3></h3></div>
          <p></p>
          <input type="text" aria-label="自选题目" maxlength="250" placeholder="可填写中文或英文题目，也可以直接写作">
          <div class="writeOpening" lang="en" hidden></div>
        </div>
        <div class="between writeLabel">
          <label for="draftEnglish">英文草稿</label><span class="writeCount"></span>
        </div>
        <textarea id="draftEnglish" lang="en" spellcheck="true" maxlength="3000" placeholder="Start writing here…"></textarea>
        <div class="between writeBar"><small>批改后可对照原文修改，再次提交。</small></div>
        <p class="writeError" role="alert" hidden></p>
      </div>
      <section class="writeFeedback" tabindex="-1" hidden></section>
    </section>`;
  const el = (selector) => root.querySelector(selector);
  const draft = el('textarea'),
    custom = el('input'),
    level = el('select');
  const feedback = el('.writeFeedback'),
    error = el('.writeError'),
    opening = el('.writeOpening');
  const menu = el('.writeMenu'),
    dailyStatus = el('.writeDailyStatus');
  // Drafts and corrections stay in this window, separate from the cached lesson.
  const dailyEntries = [];
  let entry,
    engaged = false,
    controller;
  const hint = button(
    '开头提示',
    () => {
      engaged = true;
      opening.hidden = !opening.hidden;
      hint.setAttribute('aria-expanded', String(!opening.hidden));
    },
    'link',
    'idea',
  );
  el('.writeTask .between').append(hint);
  for (const [code, name] of Object.entries(levels)) level.add(new Option(code + '  ' + name, code));
  level.value = 'B1';
  const submit = button('批改作文', check, 'primary', 'magic');
  const cancel = button('取消批改', leave, 'border', 'close');
  el('.writeBar').append(submit, cancel);
  function makeEntry(item, number, label, kind) {
    const next = { item, text: '', topic: '', level: item.level };
    next.pick = button(
      '',
      () => {
        engaged = true;
        if (next !== entry) switchTo(next);
      },
      'writePick',
    );
    next.number = node('span', '', number);
    next.label = document.createTextNode(label);
    next.pick.append(next.number, next.label, node('small', '', kind));
    next.pick.setAttribute('aria-pressed', 'false');
    return next;
  }
  const standard = topics.map((item, i) =>
    makeEntry(item, String(i + 1).padStart(2, '0'), item.name, item.kind),
  );
  menu.append(...standard.map((item) => item.pick));

  function syncDaily({ day, status, pack }) {
    dailyStatus.textContent =
      status === 'loading'
        ? '正在生成今日写作题…'
        : status === 'failed'
          ? '今日写作题暂不可用，可以先练习下方题目。'
          : '';
    dailyStatus.hidden = !dailyStatus.textContent;
    let today;
    if (pack?.writing && pack.day === day) {
      const { title, task } = pack.writing;
      today = dailyEntries.find((d) => d.item.day === day && d.item.task === task);
      if (!today) {
        const date = day.slice(5).replace('-', '/');
        const item = {
          day,
          scene: pack.scene,
          level: pack.level,
          name: '每日写作',
          en: 'Daily writing · ' + date,
          kind: title,
          task,
        };
        today = makeEntry(item, date, '今日写作', pack.level);
        today.pick.title = title;
        dailyEntries.push(today);
        menu.prepend(today.pick);
      }
      if (!engaged && today !== entry && !controller && !root.contains(document.activeElement))
        switchTo(today);
    }
    for (const d of dailyEntries) {
      d.pick.hidden = d !== today && d !== entry && !d.text && !d.result;
      d.number.hidden = d !== today;
      d.label.textContent = d === today ? '今日写作' : d.number.textContent + ' 写作';
    }
  }

  function update() {
    entry.text = draft.value;
    entry.topic = custom.value;
    entry.level = level.value;
    const count = (entry.text.match(/[a-z]+(?:['’-][a-z]+)*/gi) || []).length;
    el('.writeCount').textContent = count + ' 词   ·   ' + entry.text.length + ' / 3000 字符';
    submit.disabled = !count || Boolean(controller);
    submit.hidden = Boolean(controller);
    cancel.hidden = !controller;
    draft.readOnly = custom.readOnly = level.disabled = Boolean(controller);
    el('.writeBar small').textContent = controller
      ? '正在逐句批改…'
      : '批改后可对照原文修改，再次提交。';
    const stale = el('.writeStale');
    if (stale) stale.hidden = entry.version === version();
    error.hidden = true;
  }
  function version() {
    return JSON.stringify([level.value, custom.value, draft.value]);
  }
  function switchTo(next) {
    if (entry) {
      leave();
      entry.pick.setAttribute('aria-pressed', 'false');
    }
    entry = next;
    const { item } = entry;
    entry.pick.setAttribute('aria-pressed', 'true');
    if (entry.level) level.value = entry.level;
    el('.writeArt').innerHTML = sceneArt(item.scene);
    el('h1').textContent = item.name;
    el('.writeEn').textContent = item.en;
    el('.writeTask h3').textContent = item.kind;
    el('.writeTask p').textContent = item.task || '';
    custom.hidden = Boolean(item.task);
    custom.value = entry.topic;
    draft.value = entry.text;
    hint.hidden = !item.opening;
    opening.textContent = item.opening || '';
    opening.hidden = true;
    hint.setAttribute('aria-expanded', 'false');
    showFeedback();
    update();
  }

  function showFeedback() {
    const result = entry.result;
    feedback.replaceChildren();
    feedback.hidden = !result;
    if (!result) return;
    const head = node('div', 'between');
    head.append(
      node('h2', '', '写作反馈'),
      node('small', 'resultModel', providerLabel(names[result.provider], result.model)),
    );
    const stale = node('p', 'writeStale', '以下反馈对应上一次提交的草稿和难度。');
    stale.hidden = entry.version === version();
    feedback.append(head, stale, node('p', 'writeSummary', result.summary));
    for (const { original, better, why } of result.items) {
      const row = node('article', 'writeEdit');
      if (original !== better) row.append(node('p', 'writeBefore', original));
      const after = node('div', 'writeAfter');
      after.append(node('strong', '', better), listen(better), mark(better, why));
      row.append(after, node('p', 'writeWhy', why));
      feedback.append(row);
    }
    const polished = node('p', 'writePolished', result.polished);
    polished.lang = 'en';
    const title = node('div', 'between');
    const copy = button(
      '复制',
      async () => {
        try {
          await navigator.clipboard.writeText(result.polished);
          toast('已复制润色稿');
        } catch {
          const range = document.createRange();
          range.selectNodeContents(polished);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          toast('已选中润色稿，请手动复制。');
        }
      },
      'link',
      'copy',
    );
    title.append(node('h3', '', '润色参考'), copy);
    const drill = node('div', 'writeTask');
    drill.append(
      node('h3', '', '再练一笔'),
      node('p', '', result.drill),
      button('回到草稿', () => draft.focus(), 'link', 'restart'),
    );
    feedback.append(title, polished, drill);
  }

  async function check() {
    if (submit.disabled || controller) return;
    error.textContent = '';
    const request = (controller = new AbortController());
    update();
    try {
      const result = await api(
        'ask',
        {
          mode: 'write',
          level: level.value,
          route: getRoute(),
          text: draft.value,
          topic: entry.item.task || custom.value,
        },
        request.signal,
      );
      if (request.signal.aborted) return;
      progress.record('writing', entry.item.day);
      entry.result = result;
      entry.version = version();
      showFeedback();
      feedback.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: 'start' });
      if (result.skipped?.length) toast('已切换到 ' + names[result.provider] + ' 批改');
    } catch (err) {
      if (!request.signal.aborted) error.textContent = err.publicMessage || '暂时无法批改，请稍后重试。';
    } finally {
      if (request === controller) {
        controller = null;
        update();
        error.hidden = !error.textContent;
      }
    }
  }
  function leave() {
    controller?.abort();
    controller = null;
    update();
  }
  draft.oninput =
    custom.oninput =
    level.onchange =
      () => {
        engaged = true;
        update();
      };
  draft.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submit.click();
    }
  };
  switchTo(standard[0]);
  if (daily) {
    syncDaily(daily.get());
    daily.subscribe(syncDaily);
  }
  return { leave };
}
