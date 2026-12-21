import { stopSpeaking } from './voice.js';
import { button, mark, node, savedItems, speak } from './ui.js';
import { bank } from './listening-bank.js';
import { lessons } from './lessons.js';

// Keep the recording a learner originally heard, including its pauses and accent.
const recordings = new Map();
for (const [scene, passages] of Object.entries(bank)) {
  for (const { level, lines } of passages) {
    lines.forEach(([text], i) => {
      recordings.set(text, {
        url: `/audio/${scene}-${level}-${i}.mp3`,
        source: `${lessons[scene].title} · ${level}`,
      });
    });
  }
}

const samples = [
  bank.cafe[2].lines[1],
  bank.friend[1].lines[1],
  bank.meeting[1].lines[1],
  bank.hotel[2].lines[0],
  bank.interview[1].lines[0],
  bank.free[2].lines[0],
];

function newRound() {
  return { known: new Set(), retry: new Set(), current: null };
}

export function initReview({ root, progress }) {
  const shelf = node('aside', 'card shelf');
  const desk = node('section', 'card desk');
  const library = node('div', 'bookRows');
  const tabs = node('div', 'bookTabs');
  const note = node('p', 'bookNote');
  const mine = button('我的收藏', () => switchDeck(false), '', 'mark');
  const picks = button('精选表达', () => switchDeck(true), '', 'magic');
  const count = node('span');
  mine.append(count);
  tabs.append(mine, picks);
  shelf.append(tabs, note, library);

  const head = node('div', 'panelHead between');
  const toggle = node('label', 'toggle', '听音回想');
  const ears = node('input');
  ears.type = 'checkbox';
  toggle.append(ears, node('span'));
  head.append(node('h1', '', '闪卡复习'), toggle);
  const stage = node('div', 'bookStage');
  const foot = node('div', 'foot between');
  const report = node('div', 'bookReport');
  report.setAttribute('role', 'status');
  foot.append(report, button('重新开始', restart, 'plain', 'restart'));
  desk.append(head, stage, foot);
  root.replaceChildren(shelf, desk);

  let personal = newRound();
  let sample = newRound();
  let preview = true;
  let items = [];
  let revealed = false;
  let audio;
  const round = () => (preview ? sample : personal);

  function stop() {
    if (audio) {
      audio.pause();
      audio = null;
    }
    stopSpeaking();
  }

  function play(text) {
    stop();
    const clip = recordings.get(text);
    if (!clip) return speak(text);
    const player = (audio = new Audio(clip.url));
    player.play().catch(() => {
      if (audio === player) speak(text);
    });
  }

  // A retry goes behind the unseen cards and behind any earlier retries.
  function next() {
    const { known, retry } = round();
    return (
      items.find(([text]) => !known.has(text) && !retry.has(text))?.[0] ??
      retry.values().next().value ??
      null
    );
  }

  function choose(text, focus = false) {
    stop();
    round().current = text;
    revealed = false;
    render(focus);
  }

  function grade(known) {
    progress.record('review');
    const r = round();
    r.known.delete(r.current);
    r.retry.delete(r.current);
    (known ? r.known : r.retry).add(r.current);
    choose(next(), true);
  }

  function restart() {
    if (preview) sample = newRound();
    else personal = newRound();
    choose(next(), true);
  }

  function switchDeck(showSamples) {
    preview = showSamples;
    revealed = false;
    stop();
    library.scrollTop = 0;
    sync();
  }

  function sync() {
    const saved = savedItems();
    const keys = new Set(saved.map(([text]) => text));
    for (const set of [personal.known, personal.retry]) {
      for (const text of set) if (!keys.has(text)) set.delete(text);
    }
    if (!keys.has(personal.current)) personal.current = null;
    count.textContent = String(saved.length);
    mine.disabled = !saved.length;
    if (!saved.length && !preview) {
      stop();
      revealed = false;
      preview = true;
    }
    mine.setAttribute('aria-pressed', String(!preview));
    picks.setAttribute('aria-pressed', String(preview));
    note.textContent = !saved.length
      ? '还没有收藏。点书签，把想练的句子留在这里。'
      : preview
        ? '点书签加入收藏，随时回到「我的收藏」复习。'
        : '点句子开始复习，点橙色书签取消收藏。';
    items = preview ? samples : saved;
    if (round().current === null) choose(next());
    else render();
  }

  function drawRows(cover) {
    const r = round();
    const offset = library.scrollTop;
    const rows = items.map(([text, zh], i) => {
      const row = node('div', 'bookRow');
      const selected = r.current === text;
      row.classList.toggle('current', selected);
      const open = button('', () => choose(text), 'bookOpen');
      if (selected) open.setAttribute('aria-current', 'true');
      const number = String(i + 1).padStart(2, '0');
      const body = node('span');
      const blind = (cover || !zh.trim()) && !(selected && revealed);
      const label = node('strong', '', blind ? '第 ' + (i + 1) + ' 句' : text);
      if (!blind) label.lang = 'en';
      const info = node('small');
      if (r.known.has(text)) info.append(node('b', 'known', '已认识'));
      if (r.retry.has(text)) info.append(node('b', 'again', '待再练'));
      info.append(recordings.get(text)?.source || '收藏表达');
      body.append(label, info);
      if (!blind) open.append(node('span', 'bookNo', number));
      open.append(body);
      row.append(open, mark(text, zh));
      return row;
    });
    library.replaceChildren(...rows);
    library.scrollTop = offset;
    const active = library.querySelector('.current');
    if (active) {
      const y = active.offsetTop - library.scrollTop;
      if (y < 0) library.scrollTop += y;
      if (y + active.offsetHeight > library.clientHeight) {
        library.scrollTop += y + active.offsetHeight - library.clientHeight;
      }
    }
  }

  function render(focus) {
    const r = round();
    const index = items.findIndex(([text]) => text === r.current);
    const [text, zh] = items[index] || [];
    const blind = ears.checked || !zh?.trim();
    drawRows(ears.checked);
    report.replaceChildren(
      node('strong', '', `已认识 ${r.known.size} / ${items.length}`),
      node('span', '', `待再练 ${r.retry.size}`),
    );
    const progress = node('progress');
    progress.max = items.length;
    progress.value = r.known.size;
    progress.setAttribute('aria-label', '本轮已认识');
    const card = node('div', 'bookCard');
    const actions = node('div', 'bookActions');
    stage.replaceChildren(progress, card, actions);

    if (index < 0) {
      card.append(
        node('span', 'bookDone', '✓'),
        node('h2', '', '本轮复习完成'),
        node('p', 'bookHint', `这 ${items.length} 句你都认识了。`),
      );
      actions.append(button('再来一轮', restart, 'primary', 'restart'));
      foot.lastElementChild.hidden = true;
    } else {
      foot.lastElementChild.hidden = false;
      const meta = node('div', 'between bookMeta');
      meta.append(node('span', '', `第 ${index + 1} / ${items.length} 句`), mark(text, zh));
      const content = node('div', 'bookContent');
      const speaker = button('朗读本句', () => play(text), 'primary bookPlay', 'sound', true);
      content.append(speaker);
      if (revealed || !blind) {
        const en = node('p', text.length > 115 ? 'bookText long' : 'bookText', text);
        en.lang = 'en';
        content.append(en);
      }
      if (revealed && zh) content.append(node('p', 'bookMeaning', zh));
      if (!revealed) {
        const hint = blind ? '听一遍，试着复述这句话。' : '先想想这句话是什么意思。';
        content.append(node('p', 'bookHint', hint));
        actions.append(
          button(
            blind ? '查看原句' : '查看释义',
            () => {
              revealed = true;
              render(true);
            },
            'primary',
            blind ? 'book' : 'translate',
          ),
        );
      } else {
        actions.append(
          button('再练', () => grade(false), 'border', 'loop'),
          button('认识', () => grade(true), 'primary', 'tick'),
        );
      }
      card.append(meta, content);
    }
    if (focus) {
      const target =
        blind && !revealed && index >= 0 ? card.querySelector('.bookPlay') : actions.firstChild;
      target.focus({ preventScroll: true });
    }
  }

  ears.onchange = () => choose(round().current);
  document.addEventListener('echo-book', () => {
    if (!root.hidden) sync();
  });
  return {
    resume() {
      switchDeck(!savedItems().length);
    },
    leave: stop,
  };
}
