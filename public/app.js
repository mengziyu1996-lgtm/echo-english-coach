import { stopSpeaking } from './voice.js';
import { preferences, openModels, routeTitle, providerLabel, livePicker } from './models.js';
import { initCheckin } from './checkin.js';
import { initSync } from './progress-sync.js';
import { initVocabulary } from './vocabulary.js';
import {
  desktopRequest,
  isDesktop,
  geminiApp,
  bindGeminiWake,
  onSyncFlush,
  setSyncStatus,
} from './bridge.js';
import { practiceText, openOfficial, appMessage } from './gemini-app.js';
import { initReading } from './reading.js';
import { initWriting } from './writing.js';
import { initReview } from './review-book.js';
import { $, node, button, show, modal, toast, speak, listen, mark, phrase, message } from './ui.js';
import { lessons, levels, first, compact, liveBrief } from './lessons.js';
import { sceneArt } from './art.js';
import { createLive } from './live.js';
import { initListening } from './listening.js';
import { createSkills } from './listen-skills.js';
import { createDaily, queueCoach } from './daily.js';
import { conferenceLive } from './conference.js';

const sync = isDesktop ? initSync({ api, onSyncFlush, setSyncStatus }) : null;
const progress = initCheckin({ trigger: $('#dailyCheckin'), syncControl: sync?.control });
const names = {
  ollama: 'Ollama',
  auto: '自动调度',
  codex: 'Codex',
  claude: 'Claude Code',
  gemini: 'Gemini',
  live: 'Gemini Live',
};
const talk = $('#talk'),
  input = $('#input'),
  hintBox = $('#hintBox');
const state = preferences();
const training = createSkills({
  notify() {
    document.dispatchEvent(new Event('echo-skills-updated'));
    document.dispatchEvent(new Event('echo-sync-change'));
  },
  onError: () => toast('无法读写听力分析，请检查本机存储。'),
});
document.addEventListener('echo-skill', (e) => {
  if (e.detail) training.record(e.detail);
});
document.addEventListener('echo-sync-applied', () => {
  training.reload();
  document.dispatchEvent(new Event('echo-skills-updated'));
});
const queuedAsk = queueCoach((data, signal) => sendRequest('ask', data, signal));
const daily = createDaily({
  getFocus: training.focus,
  enabledByDefault: isDesktop,
  getRoute: () => state.route,
  ask: (data, signal) => api('ask', data, signal),
});
let conversationTouched = false;
let scene = isDesktop && daily.get().track === 'conference' ? 'conference' : 'cafe',
  level = daily.get().level,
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
  if (path === 'ask') {
    if (data.mode !== 'daily' && daily.get().status === 'loading')
      toast('正在生成今日练习，完成后会继续处理你的请求。');
    return queuedAsk({ ...data, models: { ...state.models } }, signal);
  }
  return sendRequest(path, data, signal);
}
async function sendRequest(path, data, signal) {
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
  for (const field of [
    'liveScene',
    'liveLevel',
    'liveMode',
    'startLive',
    'liveModel',
    'liveCustom',
    'loadLiveModels',
  ])
    $('#' + field).disabled = locked;
  $('#reviewLive').disabled = !!call || !!recognition || !rounds();
  $('#useGeminiApp').disabled = locked;
  $('#useLiveApi').disabled = locked || openingApp;
  $('#reviewLive').lastChild.textContent = busy ? '取消复盘' : '对话复盘';
  $('#liveSetup').hidden = !!call;
  $('#studio').classList.toggle('connected', !!call);
  $('#liveHeadline').hidden = !!call;
  $('#liveSub').hidden = !!call;
  $('#linkState').textContent = call ? '通话中' : boot.configured ? '已配置密钥' : '尚未连接';
  talk.inert = !!call;
  for (const id of ['scene', 'level', 'hint', 'reset', 'router', 'dailyCheckin', 'live', 'review'])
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
  $('#routeName').textContent = routeTitle(state.route, state.models);
  $('#router').title =
    '模型与额度 · ' +
    (state.route === 'auto' ? '自动调度' : providerLabel(names[state.route], state.models[state.route]));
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
  const day = dialog[0]?.day;
  $('#dialogHeading').textContent = day
    ? day === daily.get().day
      ? '今日对话'
      : day.slice(5) + ' 对话'
    : '情景对话';
  $('#art').innerHTML = sceneArt(scene);
  $('#title').textContent = s.title;
  $('#english').textContent = s.name;
  $('#goal').textContent = s.goal;
  $('#phrases').replaceChildren(...s.phrases.map(phrase));
  $('#level').value = level;
  hintBox.hidden = true;
  render();
}
function startDialog(id, pack) {
  scene = id;
  if (pack) level = pack.level;
  currentReview = null;
  dialog = [
    pack
      ? {
          role: 'coach',
          text: pack.conversation.text,
          hint: pack.conversation.hint,
          day: pack.day,
          provider: pack.provider,
          model: pack.model,
        }
      : first(scene),
  ];
  lesson();
}
function reset(id, pack) {
  stopSpeaking();
  conversationTouched = true;
  error();
  write();
  startDialog(id, pack);
  updateStudio();
  modal.close();
}
function switchTo(id, pack) {
  if (!rounds() && !input.value.trim()) return reset(id, pack);
  show(
    id === scene ? '重新开始？' : '切换到「' + lessons[id].title + '」？',
    node('p', '', '这会清空当前对话和草稿，收藏会保留。'),
    button('开始新对话', () => reset(id, pack), 'primary'),
  );
}
$('#scene').onclick = () => {
  const pack = daily.get().pack;
  const options = Object.entries(lessons).map(([id, s]) => {
    const selected = scene === id && !dialog[0]?.day;
    const b = button('', () => switchTo(id), 'sceneItem' + (selected ? ' selected' : ''));
    const label = node('span', '', s.title);
    label.append(node('small', '', s.goal));
    b.append(label);
    if (selected) b.append(node('span', '', '当前'));
    return b;
  });
  if (pack)
    options.unshift(
      button(
        '今日对话 · ' + lessons[pack.scene].title + ' · ' + pack.level,
        () => switchTo(pack.scene, pack),
        'sceneItem' + (dialog[0]?.day === pack.day ? ' selected' : ''),
        'magic',
      ),
    );
  show('切换场景', ...options);
};
$('#reset').onclick = () =>
  switchTo(scene, dialog[0]?.day === daily.get().day ? daily.get().pack : null);
for (const [id, name] of Object.entries(levels)) $('#level').add(new Option(id + ' ' + name, id));
$('#level').onchange = (e) => {
  level = e.target.value;
  toast('接下来的对话使用 ' + level + ' 难度');
};
$('#autoSpeak').onchange = (e) => {
  if (e.target.checked) {
    const last = dialog.findLast((m) => m.role === 'coach');
    if (last) speak(last.text);
  } else stopSpeaking();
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

function routes() {
  openModels({
    api,
    state,
    onApply() {
      document.dispatchEvent(new Event('echo-models'));
      currentReview = null;
      controls();
      error();
    },
  });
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
    node('p', '', '本次由 ' + providerLabel(names[answer.provider], answer.model) + ' 复盘'),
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
    if (value === '/words') return changeView('vocabulary');
    if (value === '/checkin') return progress.open();
    if (value === '/listen') return changeView('listening', scene, level);
    if (value === '/review') return rounds() ? ask('review') : toast('先说一句英语再来复盘。');
    if (value === '/hint') return showHint();
    if (['/quota', '/model', '/models'].includes(value)) return routes();
    if (value === '/reset') return switchTo(scene);
    dialog.push({ role: 'user', text: value });
  }
  stopSpeaking();
  hintBox.hidden = true;
  busy = true;
  controller = new AbortController();
  notice = mode === 'chat' ? 'Echo 正在回复…' : '正在整理这段对话…';
  render();
  try {
    const answer = await api(
      'ask',
      { scene, level, route: state.route, mode, dialog: compact(dialog) },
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
      progress.record('conversation');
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
  stopSpeaking();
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
    input.placeholder = promptHint;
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

const liveModels = livePicker({ api, state, getBoot: () => boot });
const promptHint = isDesktop ? '用英语回复，或输入 /live 唤醒 Gemini…' : input.placeholder;
input.placeholder = promptHint;
if (isDesktop) {
  $('#live span').textContent = '唤醒 Gemini';
  $('#live').title = '打开官方 Gemini 应用，不需要 API 密钥';
  $('#geminiModes').hidden = false;
}
let appMode = isDesktop,
  openingApp = false,
  checked = false,
  serial = 0;
function officialStatus(status, copied = false) {
  const elem = $('#appStatus');
  elem.textContent = appMessage(status, copied);
  elem.parentElement.classList.toggle(
    'problem',
    ['missing', 'failed', 'untrusted', 'copyFailed'].includes(status),
  );
  $('#geminiDownload').hidden = !['missing', 'untrusted'].includes(status);
}
async function checkApp() {
  if (checked || !appMode || openingApp) return;
  checked = true;
  const ticket = ++serial;
  officialStatus('checking');
  const status = await geminiApp('check');
  if (ticket === serial) officialStatus(status);
}
function entry(app) {
  const toApp = isDesktop && app;
  if (toApp && !appMode) {
    liveModels.cancel();
    liveKey.value = '';
  }
  appMode = toApp;
  $('#studio').dataset.entry = appMode ? 'app' : 'api';
  $('#useGeminiApp').setAttribute('aria-pressed', String(appMode));
  $('#useLiveApi').setAttribute('aria-pressed', String(!appMode));
  $('#appPractice').hidden = !appMode;
  if (appMode) checkApp();
}
async function wakeApp(copy = false) {
  if (!isDesktop || openingApp || busy || call || recognition) return;
  openingApp = true;
  ++serial;
  $('#openGemini').disabled = $('#copyGemini').disabled = $('#useLiveApi').disabled = true;
  officialStatus('opening');
  try {
    const text = practiceText(scene, level, $('#liveMode').value);
    const { result, copied } = await openOfficial({
      launch: geminiApp,
      text,
      copy: copy ? (value) => navigator.clipboard.writeText(value) : null,
    });
    officialStatus(result, copied);
    if (result === 'copyFailed') {
      const range = document.createRange();
      range.selectNodeContents($('#appPrompt'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    if (result === 'focused' || result === 'launched') {
      checked = true;
      $('#appComplete').hidden = false;
    }
  } finally {
    openingApp = false;
    $('#openGemini').disabled = $('#copyGemini').disabled = false;
    controls();
  }
}
$('#openGemini').onclick = () => wakeApp();
$('#copyGemini').onclick = () => wakeApp(true);
$('#useGeminiApp').onclick = () => entry(true);
$('#useLiveApi').onclick = () => {
  entry(false);
  updateStudio();
};
$('#appComplete').onclick = () => {
  if ($('#appComplete').hidden) return;
  $('#appComplete').hidden = true;
  progress.record('live');
  toast('已记入今天的语音练习。');
};
const liveKey = $('#liveKey'),
  captions = $('#captions');
if (scene === 'conference') $('#liveMode').value = 'listen';
for (const [id, l] of Object.entries(lessons)) $('#liveScene').add(new Option(l.title, id));
for (const [id, l] of Object.entries(levels)) $('#liveLevel').add(new Option(id + ' ' + l, id));
function updateStudio() {
  entry(appMode);
  $('#appTopic').textContent = lessons[scene].title + ' · ' + level;
  $('#appPrompt').textContent = practiceText(scene, level, $('#liveMode').value);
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
  updateStudio();
};
$('#reviewLive').onclick = () => {
  if (busy) controller?.abort();
  else ask('review');
};
function liveDialog() {
  if (busy || call || recognition) return;
  if (isDesktop) {
    entry(true);
    changeView('studio');
    return wakeApp();
  }
  changeView('studio');
  if (boot.configured) {
    if (liveModels.confirm()) startCall('');
  } else liveKey.focus();
}
$('#live').onclick = liveDialog;
$('#startLive').onclick = () => {
  if (appMode || busy || call || recognition) return;
  if (!boot.configured && !liveKey.value.trim()) {
    liveKey.focus();
    return error('请填写 Gemini API 密钥，再开始实时语音。');
  }
  if (!liveModels.confirm()) return;
  const value = liveKey.value.trim();
  liveKey.value = '';
  startCall(value);
};
liveKey.onkeydown = (e) => {
  if (e.key === 'Enter') $('#startLive').click();
};
function startCall(secret) {
  error();
  stopSpeaking();
  hintBox.hidden = true;
  let { instruction, opening } = liveBrief(scene, level, dialog);
  if ($('#liveMode').value === 'listen') {
    instruction =
      'You are a patient English listening tutor. CEFR ' +
      level +
      '. Scenario: ' +
      lessons[scene].name +
      '. Speak at the learner’s level. Give one new natural English story of 2 to 4 sentences, then ask ONE comprehension question in English. Wait. The learner may answer in English or Mandarin. Accept equivalent answers. If the learner asks to repeat, repeat the original passage verbatim more slowly. After their answer, give a brief explanation in Mandarin with the key English phrase, then ask if they want a new passage. Never give the answer before the attempt.';
    if (scene === 'conference') instruction = conferenceLive(level);
    opening = 'Start the first listening exercise now.';
  }
  let spoke = false;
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
      const result = api('token', { model: state.live, ...(secret ? { key: secret } : {}) });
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
      if (role === 'user' && delta.trim() && !spoke) {
        progress.record('live');
        spoke = true;
      }
      if (firstChunk && !rounds() && role === 'coach') dialog = [];
      const last = dialog.at(-1);
      if (!firstChunk && last?.role === role && last.provider === 'live') {
        last.text += delta;
        talk.lastElementChild.querySelector('.line').textContent = last.text;
      } else {
        const msg = { role, text: delta, provider: 'live', model: state.live || boot.model };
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
  daily.close();
  controller?.abort();
  recognition?.abort();
  stopSpeaking();
});
let active = '';
const views = {},
  opts = {
    api,
    training,
    practiceEar() {
      changeView('vocabulary');
      if (active === 'vocabulary') document.dispatchEvent(new Event('echo-start-ear'));
    },
    names,
    progress,
    daily,
    getRoute: () => state.route,
    getModel: (id) => state.models[id],
  };
const entries = {
  listening: () => initListening(opts),
  vocabulary: () => initVocabulary({ ...opts, root: $('#vocabulary') }),
  conversation: () => ({
    resume() {
      talk.scrollTop = talk.scrollHeight;
    },
  }),
  studio: () => ({
    resume: updateStudio,
    leave() {
      liveModels.cancel();
      liveKey.value = '';
    },
  }),
  reading: () => initReading({ ...opts, root: $('#reading') }),
  writing: () => initWriting({ ...opts, root: $('#writing') }),
  reviewBook: () => initReview({ progress, root: $('#reviewBook') }),
};
function changeView(id, topic, difficulty) {
  if (call || busy || recognition) return;
  stopSpeaking();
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
// Listening can schedule a word before the vocabulary page is opened.
views.vocabulary = entries.vocabulary();
changeView('listening');
for (const page of [$('#conversation'), $('#studio')]) {
  for (const event of ['click', 'input', 'change'])
    page.addEventListener(
      event,
      () => {
        conversationTouched = true;
      },
      true,
    );
}
daily.subscribe(({ pack }) => {
  if (
    !pack ||
    conversationTouched ||
    dialog[0]?.day === pack.day ||
    rounds() ||
    busy ||
    call ||
    recognition ||
    input.value.trim() ||
    active === 'studio'
  )
    return;
  startDialog(pack.scene, pack);
});
bindGeminiWake(liveDialog);
try {
  boot = await api('boot');
  liveModels.refresh();
  const initial = boot.initial || {};
  sync?.start(initial.syncOwner);
  if (initial.daily === false) daily.configure(false);
  if (initial.scene) {
    conversationTouched = true;
    ({ scene, level } = initial);
    if (['auto', 'claude', 'codex', 'gemini', 'ollama'].includes(initial.route))
      state.route = initial.route;
    if (initial.models) state.models = { ...initial.models };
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
daily.refresh();
document.addEventListener('echo-progress', () => {
  if (daily.get().day !== progress.summary().today) daily.refresh();
});
