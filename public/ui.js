const paths = {
  cards:
    'M3 15 1.8 5.8a2 2 0 0 1 1.7-2.2L16 2m-8 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm3 10 3-7 3 7m-5-2h4',
  pen: 'm4 16 12-12 4 4L8 20l-5 1Zm10-10 4 4M14 21h7',
  headphones: 'M3 14v-2a9 9 0 0 1 18 0v2M3 13h4v8H5a2 2 0 0 1-2-2Zm18 0h-4v8h2a2 2 0 0 0 2-2Z',
  play: 'M7 4l13 8-13 8Z',
  pause: 'M7 5h3v14H7zM15 5h3v14h-3z',
  prev: 'M6 5v14M19 5 9 12l10 7Z',
  next: 'M18 5v14M5 5l10 7-10 7Z',
  loop: 'm15 2 4 4-4 4M19 6H7a4 4 0 0 0-4 4v2m6 10-4-4 4-4m-4 4h12a4 4 0 0 0 4-4v-2',
  right: 'M4 12h16m-6-6 6 6-6 6',
  magic: 'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6m-3 11v4m-2-2h4',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  sliders:
    'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  down: 'm6 9 6 6 6-6',
  swap: 'm16 3 4 4-4 4m4-4H4m4 6-4 4 4 4m-4-4h16',
  quote: 'M9 5C5 6 3 9 3 13v5h7v-7H6q0-3 3-4ZM20 5c-4 1-6 4-6 8v5h7v-7h-4q0-3 3-4Z',
  wave: 'M2 10v4m4-7v10m4-15v20m4-17v14m4-11v8m4-6v4',
  idea: 'M9 18c0-3-4-3-4-9a7 7 0 0 1 14 0c0 6-4 6-4 9Zm1 3h4m-2-3v-6m-2-1 2 1 2-1',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
  arrow: 'M12 20V4m-7 7 7-7 7 7',
  phone: 'M2 16v-3c0-5 20-5 20 0v3h-5l-1-3q-4-1-8 0l-1 3Z',
  restart: 'M3 5v6h6M3 11a9 9 0 1 1 2 7',
  check: 'M7 4H4v17h16V4h-3M8 2h8v4H8ZM8 13l3 3 5-6',
  close: 'M6 6l12 12M18 6 6 18',
  sound: 'M11 4 5 9H2v6h3l6 5Zm4 5q3 3 0 6m3-9q6 6 0 12',
  mark: 'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z',
  translate: 'M2 5h12M8 3v2m4 0q-2 8-9 11m2-8q2 4 6 6m1 7 5-12 5 12m-8-4h6',
  tick: 'm4 12 5 5L20 6',
  copy: 'M8 8h13v13H8ZM4 16H3V3h13v1',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
};
export const $ = (sel) => document.querySelector(sel);
export function node(tag, css = '', text = '') {
  const n = document.createElement(tag);
  if (css) n.className = css;
  if (text) n.textContent = text;
  return n;
}
function fill(el, name) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>';
  return el;
}
for (const i of document.querySelectorAll('[data-i]')) fill(i, i.dataset.i);
export function button(label, click, css = 'plain', icon = '', compact = false) {
  const b = node('button', css, compact ? '' : label);
  if (icon) b.prepend(fill(node('i'), icon));
  if (compact) {
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  b.type = 'button';
  b.onclick = click;
  return b;
}
export const modal = $('dialog');
export function show(title, ...parts) {
  $('#dialogTitle').textContent = title;
  $('#content').replaceChildren(...parts);
  if (!modal.open) modal.showModal();
}
$('#close').onclick = () => modal.close();
modal.addEventListener('click', (e) => {
  if (e.target !== modal) return;
  const box = modal.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    modal.close();
});
let toasted;
export function toast(message) {
  clearTimeout(toasted);
  const target = modal.open ? modal : document.body;
  const t = $('#toast');
  target.append(t);
  t.textContent = message;
  t.hidden = false;
  toasted = setTimeout(() => {
    t.hidden = true;
  }, 3500);
}
modal.addEventListener('close', () => {
  const t = $('#toast');
  t.hidden = true;
  document.body.append(t);
});
export function speak(text) {
  if (!window.speechSynthesis) return toast('浏览器没有可用的朗读服务。');
  speechSynthesis.cancel();
  const speech = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  speech.voice =
    voices.find((v) => v.localService && v.lang === 'en-US') ||
    voices.find((v) => v.lang === 'en-US') ||
    voices[0] ||
    null;
  speech.lang = speech.voice?.lang || 'en-US';
  speech.rate = 0.9;
  speech.onerror = (e) => {
    if (!['interrupted', 'canceled'].includes(e.error)) toast('请检查系统是否安装了英语语音包。');
  };
  speechSynthesis.speak(speech);
}
export const listen = (text) => button('朗读', () => speak(text), 'icon', 'sound', true);
const storage = 'echo.phrases.v1';
let saved = [];
try {
  const local = JSON.parse(localStorage.getItem(storage) || '[]');
  if (Array.isArray(local))
    saved = local.filter(
      (x) => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string',
    );
} catch {}
function rerender() {
  $('#count').hidden = !saved.length;
  $('#count').textContent = saved.length;
  for (const b of document.querySelectorAll('button[data-mark]')) {
    const active = saved.some(([s]) => s === b.dataset.mark);
    b.classList.toggle('bookmarked', active);
    b.title = active ? '取消收藏' : '收藏';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', String(active));
  }
}
export const savedItems = () => saved.slice();
export function mark(text, zh = '') {
  const b = button(
    '收藏',
    () => {
      const index = saved.findIndex(([s]) => s === text);
      if (index === -1) saved.unshift([text, zh]);
      else saved.splice(index, 1);
      try {
        localStorage.setItem(storage, JSON.stringify(saved));
      } catch {
        toast('本地存储不可用，本次收藏只在当前窗口有效。');
      }
      rerender();
      document.dispatchEvent(new Event('echo-book'));
    },
    'icon',
    'mark',
    true,
  );
  b.dataset.mark = text;
  if (saved.some(([s]) => s === text)) {
    b.classList.add('bookmarked');
    b.title = '取消收藏';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', 'true');
  }
  return b;
}
export function phrase([text, zh]) {
  const el = node('div', 'phrase');
  const body = node('div');
  body.append(node('p', '', text), node('small', '', zh));
  el.append(listen(text), body, mark(text, zh));
  return el;
}

rerender();

export function message({ role, text, zh, provider, model, fix, tip }, names) {
  const mine = role === 'user';
  const el = node('article', 'turn ' + role);
  const body = node('div', 'speech');
  if (!mine) {
    const avatar = node('span', 'avatar');
    avatar.append(fill(node('i'), 'wave'));
    el.append(avatar);
    const who = node('div', 'speaker', 'Echo');
    if (provider) {
      const tag = node('small', '', names[provider] || provider);
      if (model && model !== '默认模型') tag.append(' · ' + model);
      who.append(tag);
    }
    body.append(who);
    if (fix) {
      const note = node('div', 'fix', '换个说法  ' + fix);
      note.append(mark(fix, tip));
      if (tip) note.append(node('div', '', tip));
      body.append(note);
    }
  }
  const line = node('div', 'line', text);
  line.lang = 'en';
  body.append(line);
  if (!mine) {
    const tools = node('div', 'rowTools');
    const translation = node('p', 'translation', zh);
    translation.hidden = true;
    tools.append(listen(text));
    if (zh) {
      const btn = button(
        '译文',
        () => {
          translation.hidden = !translation.hidden;
          btn.setAttribute('aria-expanded', String(!translation.hidden));
        },
        'plain',
        'translate',
      );
      tools.append(btn);
    }
    tools.append(mark(text, zh));
    body.append(translation, tools);
  }
  el.append(body);
  return el;
}
