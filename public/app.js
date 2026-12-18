import { desktopRequest, isDesktop } from './bridge.js';
import { initReading } from './reading.js';
import { initWriting } from './writing.js';
import { initReview } from './review-book.js';
import { $, node, button, show, modal, toast, speak, listen, mark, phrase, message } from './ui.js';
import { lessons, levels, first, compact, liveBrief } from './lessons.js';
import { sceneArt } from './art.js';
import { createLive } from './live.js';
import { initListening } from './listening.js';

const names = {
  auto: '自动调度',
  codex: 'Codex',
  claude: 'Claude Code',
  gemini: 'Gemini',
  live: 'Gemini Live',
};
const talk = $('#talk'),
  input = $('#input'),
  hintBox = $('#hintBox');
let scene = 'cafe',
  level = 'B1',
  route = 'auto',
  dialog = [first(scene)];
let busy = false,
  call = null,
  recognition = null,
  boot = {},
  currentReview = null,
  controller;
let notice = '';
function error(text = '') {
  $('#studioError').textContent = text;
  $('#studioError').hidden = !text || active !== 'studio';
  $('#error').textContent = text;
  $('#error').hidden = !text || active !== 'conversation';
}
async function api(path, data = {}, signal) {
  if (isDesktop) return desktopRequest(path, data, signal);
  let res;
  try {
    res = await fetch('/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Echo': '1' },
      body: JSON.stringify(data),
      signal,
    });
  } catch {
    const m = signal?.aborted ? '已取消。' : '本机服务连接已断开，请重新启动 Echo。';
    throw Object.assign(Error(m), { publicMessage: m });
  }
  const result = await res.json();
  if (!res.ok) throw Object.assign(Error(result.error), { publicMessage: result.error });
  return result;
}
const rounds = () => dialog.filter((m) => m.role === 'user').length;
function controls() {
  const locked = busy || !!call || !!recognition;
  $('#notebook').disabled = !!call;
  $('#conversation aside').inert = !!call;
  for (const button of document.querySelectorAll('[data-view]')) button.disabled = locked;
  for (const field of ['liveScene', 'liveLevel', 'liveMode', 'startLive'])
    $('#' + field).disabled = locked;
  $('#reviewLive').disabled = !!call || !!recognition || !rounds();
  $('#reviewLive').lastChild.textContent = busy ? '取消复盘' : '对话复盘';
  $('#liveSetup').hidden = !!call;
  $('#studio').classList.toggle('connected', !!call);
  $('#liveHeadline').hidden = !!call;
  $('#liveSub').hidden = !!call;
  $('#linkState').textContent = call ? '通话中' : boot.configured ? '已配置密钥' : '尚未连接';
  talk.inert = !!call;
  for (const id of ['scene', 'level', 'hint', 'reset', 'router', 'live', 'review'])
    $('#' + id).disabled = locked;
  $('#review').disabled = locked || !rounds();
  $('#review').title = rounds() ? '根据这段对话复盘' : '先说一句英语再来复盘';
  input.disabled = locked;
  $('.send').disabled = !busy && (locked || !input.value.trim());
  $('.send').title = busy ? '取消' : '发送';
  $('.send').setAttribute('aria-label', $('.send').title);
  $('.send i').hidden = busy;
  $('.send').classList.toggle('cancel', busy);
  $('#mic').disabled = busy || !!call;
  $('#mic').classList.toggle('active', !!recognition);
  $('#mic').title = recognition ? '停止听写' : '英语听写';
  $('#bottom').hidden = !!call;
  $('#call').hidden = !call;
  $('#routeName').textContent = names[route];
  $('#rounds').textContent = rounds() + ' 轮';
}
function render() {
  talk.replaceChildren(...dialog.map((m) => message(m, names)));
  if (busy) talk.append(node('div', 'pending', notice));
  talk.scrollTop = talk.scrollHeight;
  controls();
}
function write(text = '') {
  if (input.value !== text) input.value = text;
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 88) + 'px';
  controls();
}
function lesson() {
  const s = lessons[scene];
  $('#art').innerHTML = sceneArt(scene);
  $('#title').textContent = s.title;
  $('#english').textContent = s.name;
  $('#goal').textContent = s.goal;
  $('#phrases').replaceChildren(...s.phrases.map(phrase));
  $('#level').value = level;
  hintBox.hidden = true;
  render();
}
function reset(id) {
  window.speechSynthesis?.cancel();
  scene = id;
  currentReview = null;
  dialog = [first(scene)];
  error();
  write();
  lesson();
  updateStudio();
  modal.close();
}
function switchTo(id) {
  if (!rounds() && !input.value.trim()) return reset(id);
  show(
    id === scene ? '重新开始？' : '切换到「' + lessons[id].title + '」？',
    node('p', '', '这会清空当前对话和草稿，收藏会保留。'),
    button('开始新对话', () => reset(id), 'primary'),
  );
}
$('#scene').onclick = () => {
  const options = Object.entries(lessons).map(([id, s]) => {
    const b = button('', () => switchTo(id), 'sceneItem' + (scene === id ? ' selected' : ''));
    const label = node('span', '', s.title);
    label.append(node('small', '', s.goal));
    b.append(label);
    if (id === scene) b.append(node('span', '', '当前'));
    return b;
  });
  show('切换场景', ...options);
};
$('#reset').onclick = () => switchTo(scene);
for (const [id, name] of Object.entries(levels)) $('#level').add(new Option(id + ' ' + name, id));
$('#level').onchange = (e) => {
  level = e.target.value;
  toast('接下来的对话使用 ' + level + ' 难度');
};
$('#autoSpeak').onchange = (e) => {
  if (e.target.checked) {
    const last = dialog.findLast((m) => m.role === 'coach');
    if (last) speak(last.text);
  } else window.speechSynthesis?.cancel();
};
function showHint() {
  if (!hintBox.hidden) {
    hintBox.hidden = true;
    return;
  }
  const hint = dialog.at(-1)?.hint || (!rounds() ? lessons[scene].reply : '');
  if (!hint) return show('实用表达', ...lessons[scene].phrases.map(phrase));
  hintBox.replaceChildren(
    node('div', '', hint),
    listen(hint),
    button(
      '填入',
      () => {
        write(hint);
        hintBox.hidden = true;
        input.focus();
      },
      'border',
    ),
  );
  hintBox.hidden = false;
  talk.scrollTop = talk.scrollHeight;
}
$('#hint').onclick = showHint;

let routeRequest = 0;
async function routes(refresh = false) {
  const ticket = ++routeRequest;
  show('额度调度', node('p', '', '正在向本机 CLI 查询额度…'));
  function choose(id) {
    route = id;
    controls();
    modal.close();
    error();
    toast(id === 'auto' ? '将按余量和近期使用情况调度' : '仅使用 ' + names[id]);
  }
  try {
    const data = await api('status', { refresh });
    if (ticket !== routeRequest || !modal.open || $('#dialogTitle').textContent !== '额度调度') return;
    const rows = [{ id: 'auto', name: '自动调度' }, ...data.pools].map((p) => {
      const b = button('', () => choose(p.id), 'route' + (p.id === route ? ' selected' : ''));
      const label = node('span', '', p.name);
      const info = node('span');
      if (p.id === 'auto') {
        label.append(node('small', '', '一次只请求一个入口，失败时切换'));
        info.textContent = data.next ? '下一轮优先 ' + names[data.next] : '暂无可用入口';
      } else {
        label.append(node('small', '', p.cli + ' · ' + p.model));
        const cooling = p.cooldown > Date.now();
        if (cooling) info.textContent = '冷却至 ' + new Date(p.cooldown).toLocaleTimeString();
        else if (p.windows.length) {
          for (const w of p.windows) {
            const line = node(
              'div',
              '',
              (w.label === 'weekly' ? '本周' : w.label) +
                ' 剩余 ' +
                (w.remaining > 0 && w.remaining < 0.01 ? '<1' : Math.round(100 * w.remaining)) +
                '%',
            );
            if (w.resetAt) line.title = '重置时间 ' + new Date(w.resetAt).toLocaleString();
            info.append(line);
          }
        } else
          info.textContent = {
            ready: p.id === 'claude' ? '已登录，余量未知' : '已安装，余量未知',
            missing: '未安装',
            auth: '需要登录',
            unknown: '暂未读到额度',
          }[p.status];
      }
      b.append(label, info);
      return b;
    });
    show(
      '额度调度',
      ...rows,
      node(
        'p',
        '',
        '自动模式会将最近对话发给选中的服务。手动指定后只用该入口。Gemini Live 单独使用 Google API 项目额度。',
      ),
      button('刷新状态', () => routes(true), 'link', 'restart'),
    );
  } catch (e) {
    if (ticket === routeRequest && modal.open && $('#dialogTitle').textContent === '额度调度')
      show('额度调度', node('p', '', e.message));
  }
}
$('#router').onclick = () => routes();
function reviewCard(answer) {
  const parts = [node('p', '', answer.summary)];
  for (const item of answer.items) {
    const row = node('section', 'section');
    row.append(node('p', '', '原句 · ' + item.original), phrase([item.better, item.why]));
    parts.push(row);
  }
  parts.push(
    node('h3', 'section', '再试一次'),
    phrase([answer.drill, '']),
    node('p', '', '本次由 ' + names[answer.provider] + ' 复盘'),
    button(
      '接着练',
      () => {
        dialog.push({ role: 'coach', text: answer.drill, provider: answer.provider });
        currentReview = null;
        render();
        modal.close();
        changeView('conversation');
        input.focus();
      },
      'primary',
    ),
  );
  show('对话复盘', ...parts);
}
async function ask(mode = 'chat') {
  if (busy || call || recognition) return;
  if (mode === 'review' && currentReview) return reviewCard(currentReview);
  const value = input.value.trim();
  if (mode === 'chat' && !value) return;
  error();
  if (mode === 'chat') {
    write();
    if (value === '/live') return liveDialog();
    if (value === '/listen') return changeView('listening', scene, level);
    if (value === '/review') return rounds() ? ask('review') : toast('先说一句英语再来复盘。');
    if (value === '/hint') return showHint();
    if (value === '/quota') return routes();
    if (value === '/reset') return switchTo(scene);
    dialog.push({ role: 'user', text: value });
  }
  window.speechSynthesis?.cancel();
  hintBox.hidden = true;
  busy = true;
  controller = new AbortController();
  notice = mode === 'chat' ? 'Echo 正在回复…' : '正在整理这段对话…';
  render();
  try {
    const answer = await api(
      'ask',
      { scene, level, route, mode, dialog: compact(dialog) },
      controller.signal,
    );
    if (answer.skipped.length)
      toast(
        answer.skipped.map((x) => names[x.id] + ' ' + x.reason).join('，') +
          '，已切换到 ' +
          names[answer.provider],
      );
    if (mode === 'review') {
      currentReview = answer;
      reviewCard(answer);
    } else {
      currentReview = null;
      dialog.push({ ...answer, role: 'coach' });
      if ($('#autoSpeak').checked) speak(answer.text);
    }
  } catch (e) {
    if (mode === 'chat') {
      dialog.pop();
      write(value);
    }
    error(e.message);
  } finally {
    busy = false;
    controller = null;
    render();
    if (!modal.open && innerWidth > 800 && !$('#conversation').hidden) input.focus();
  }
}
$('#review').onclick = () => ask('review');
$('#form').onsubmit = (e) => {
  e.preventDefault();
  if (busy) controller?.abort();
  else ask();
};
input.addEventListener('input', () => write(input.value));
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    ask();
  }
});

function dictation() {
  if (recognition) {
    recognition.stop();
    return;
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const help = '也可以把光标放在输入框，切到英语键盘后按 Win + H 听写。';
  if (!Speech) {
    input.focus();
    return error('当前环境不支持直接听写。' + help);
  }
  error();
  window.speechSynthesis?.cancel();
  const before = input.value.trim();
  const r = (recognition = new Speech());
  r.lang = 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.onresult = (e) =>
    write(
      [
        before,
        Array.from(e.results)
          .map((a) => a[0].transcript)
          .join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 1500),
    );
  r.onerror = (e) =>
    error((e.error === 'not-allowed' ? '请允许 Echo 使用麦克风。' : '暂时无法听写。') + help);
  r.onend = () => {
    recognition = null;
    input.placeholder = '用英语回复，或输入 /live 开始语音…';
    controls();
    input.focus();
  };
  try {
    r.start();
    input.placeholder = '正在听，请说英语…';
    controls();
  } catch {
    r.onend();
    error(help);
  }
}
$('#mic').onclick = () => {
  if (recognition) return dictation();
  show(
    '英语听写',
    node('p', '', '听写可能会向在线语音识别服务发送音频。听写完成后，你可以检查文字，再按发送。'),
    node('p', '', 'Windows 也可以在英文输入模式下按 Win + H。打开自动朗读，就能听到教练的英语回答。'),
    button(
      '开始听写',
      () => {
        modal.close();
        dictation();
      },
      'primary',
      'mic',
    ),
  );
};

const liveKey = $('#liveKey'),
  captions = $('#captions');
for (const [id, l] of Object.entries(lessons)) $('#liveScene').add(new Option(l.title, id));
for (const [id, l] of Object.entries(levels)) $('#liveLevel').add(new Option(id + ' ' + l, id));
function updateStudio() {
  $('#studioArt').innerHTML = sceneArt(scene);
  $('#liveScene').value = scene;
  $('#liveLevel').value = level;
  const listening = $('#liveMode').value === 'listen';
  $('#liveHeadline').textContent = listening ? '听一段英语，回答一个问题' : '开口练习英语';
  $('#liveSub').textContent = listening
    ? '听不清可以说 “Could you repeat that?”'
    : '可以随时打断、追问，或让对方说慢一点。';
  $('#liveFocus').textContent = listening
    ? '教练会先讲一小段英语，再问一个理解题。你可以用中文或英语回答。'
    : lessons[scene].goal;
  $('#keyPrompt').hidden = !!boot.configured;
  $('#startLive').disabled = !!call || busy;
  drawCaptions();
}
function drawCaptions() {
  if (captions.hidden) return;
  const turns = dialog.filter((m) => m.provider === 'live');
  captions.replaceChildren(
    ...turns.map((m) =>
      node('p', 'caption ' + m.role, (m.role === 'user' ? '你' : 'Echo') + '  ·  ' + m.text),
    ),
  );
  if (!turns.length) captions.append(node('p', 'liveNote', '开始通话后，双方的语音转写会显示在这里。'));
  captions.scrollTop = captions.scrollHeight;
}
$('#liveScript').onclick = () => {
  captions.hidden = !captions.hidden;
  $('#liveScript span').textContent = captions.hidden ? '显示字幕' : '隐藏字幕';
  $('#liveScript').setAttribute('aria-expanded', String(!captions.hidden));
  drawCaptions();
};
$('#liveMode').onchange = updateStudio;
$('#liveScene').onchange = (e) => {
  const next = e.target.value;
  e.target.value = scene;
  if (next !== scene) switchTo(next);
};
$('#liveLevel').onchange = (e) => {
  level = e.target.value;
  $('#level').value = level;
};
$('#reviewLive').onclick = () => {
  if (busy) controller?.abort();
  else ask('review');
};
function liveDialog() {
  if (busy || call || recognition) return;
  changeView('studio');
  if (boot.configured) startCall('');
  else liveKey.focus();
}
$('#live').onclick = liveDialog;
$('#startLive').onclick = () => {
  if (busy || call || recognition) return;
  if (!boot.configured && !liveKey.value.trim()) {
    liveKey.focus();
    return error('请填写 Gemini API 密钥，再开始实时语音。');
  }
  const value = liveKey.value.trim();
  liveKey.value = '';
  startCall(value);
};
liveKey.onkeydown = (e) => {
  if (e.key === 'Enter') $('#startLive').click();
};
function startCall(secret) {
  error();
  window.speechSynthesis?.cancel();
  hintBox.hidden = true;
  let { instruction, opening } = liveBrief(scene, level, dialog);
  if ($('#liveMode').value === 'listen') {
    instruction =
      'You are a patient English listening tutor. CEFR ' +
      level +
      '. Scenario: ' +
      lessons[scene].name +
      '. Speak at the learner’s level. Give one new natural English story of 2 to 4 sentences, then ask ONE comprehension question in English. Wait. The learner may answer in English or Mandarin. Accept equivalent answers. If the learner asks to repeat, repeat the original passage verbatim more slowly. After their answer, give a brief explanation in Mandarin with the key English phrase, then ask if they want a new passage. Never give the answer before the attempt.';
    opening = 'Start the first listening exercise now.';
  }
  let muted = false,
    firstChunk = true,
    started = 0,
    clock;
  const bars = Array.from($('#bars').children);
  $('#clock').textContent = '00:00';
  $('#mute').textContent = '静音';
  $('#mute').disabled = true;
  function updateTime() {
    const seconds = Math.floor((Date.now() - started) / 1000);
    $('#clock').textContent = [Math.floor(seconds / 60), seconds % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':');
  }
  function meter(v) {
    bars.forEach((b, i) => {
      b.style.transform = 'scaleY(' + Math.min(1, 0.16 + v * (1 - Math.abs(i - 4) * 0.16)) + ')';
    });
  }
  meter(0);
  call = createLive({
    getToken: () => {
      const result = api('token', secret ? { key: secret } : {});
      secret = '';
      return result;
    },
    instruction,
    opening,
    onLevel: meter,
    onState(state) {
      $('#linkState').textContent = state === 'connecting' ? '连接中' : '已连接';
      $('#callState').textContent = {
        connecting: '正在连接…',
        listening: '正在听',
        speaking: 'Echo 正在说',
        muted: '麦克风已静音',
      }[state];
      if (state !== 'connecting' && !started) {
        started = Date.now();
        clock = setInterval(updateTime, 1000);
        $('#mute').disabled = false;
      }
    },
    onText(role, delta) {
      if (firstChunk && !rounds() && role === 'coach') dialog = [];
      const last = dialog.at(-1);
      if (!firstChunk && last?.role === role && last.provider === 'live') {
        last.text += delta;
        talk.lastElementChild.querySelector('.line').textContent = last.text;
      } else {
        const msg = { role, text: delta, provider: 'live' };
        dialog.push(msg);
        if (firstChunk) render();
        else talk.append(message(msg, names));
      }
      firstChunk = false;
      drawCaptions();
      currentReview = null;
      talk.scrollTop = talk.scrollHeight;
      $('#rounds').textContent = rounds() + ' 轮';
    },
    onEnd(reason) {
      clearInterval(clock);
      secret = '';
      call = null;
      drawCaptions();
      for (const bar of bars) bar.style.transform = '';
      dialog = dialog.filter((m) => m.text.trim());
      if (!dialog.length) dialog = [first(scene)];
      render();
      if (reason) error(reason);
      else toast(rounds() ? '语音已结束，可以点「对话复盘」查看建议。' : '语音已结束');
    },
  });
  $('#mute').onclick = () => {
    muted = !muted;
    call?.mute(muted);
    $('#mute').textContent = muted ? '取消静音' : '静音';
  };
  controls();
  call.start();
}
$('#hang').onclick = () => call?.stop();
window.addEventListener('pagehide', () => {
  controller?.abort();
  recognition?.abort();
  window.speechSynthesis?.cancel();
});
let active = '';
const views = {},
  opts = { api, names, getRoute: () => route };
const entries = {
  listening: () => initListening(opts),
  conversation: () => ({
    resume() {
      talk.scrollTop = talk.scrollHeight;
    },
  }),
  studio: () => ({
    resume: updateStudio,
    leave() {
      liveKey.value = '';
    },
  }),
  reading: () => initReading({ ...opts, root: $('#reading') }),
  writing: () => initWriting({ ...opts, root: $('#writing') }),
  reviewBook: () => initReview({ root: $('#reviewBook') }),
};
function changeView(id, topic, difficulty) {
  if (call || busy || recognition) return;
  window.speechSynthesis?.cancel();
  if (active !== id) views[active]?.leave?.();
  active = id;
  for (const page of document.querySelectorAll('main.wrap')) page.hidden = page.id !== id;
  for (const tab of document.querySelectorAll('[data-view]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.view === id));
    if (tab.dataset.view === id) document.title = 'Echo · ' + tab.textContent.trim();
  }
  views[id] ||= entries[id]() || {};
  views[id].resume?.(topic, difficulty);
  window.scrollTo(0, 0);
}
for (const tab of document.querySelectorAll('[data-view]'))
  tab.onclick = () => changeView(tab.dataset.view);
for (const h of [17, 28, 39, 24, 52, 66, 39, 25, 45, 56, 30, 21, 14]) {
  const bar = node('span');
  bar.style.height = h + 'px';
  $('#bars').append(bar);
}
lesson();
changeView('listening');
try {
  boot = await api('boot');
  const initial = boot.initial || {};
  if (initial.scene) {
    ({ scene, level, route } = initial);
    dialog = initial.dialog || [first(scene)];
    lesson();
    if (!initial.live) changeView('listening', scene, level);
  }
  if (initial.live) changeView('studio');
  else if (initial.chat) changeView('conversation');
  if (active === 'studio') updateStudio();
  controls();
} catch (e) {
  error(e.message);
  toast(e.message);
}
