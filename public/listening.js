import { $, node, button, show, modal, toast, mark } from './ui.js';
import { bank } from './listening-bank.js';
import { levels, lessons } from './lessons.js';
import { sceneArt } from './art.js';
import { makePlayer } from './player.js';
import { compare } from './dictation.js';

const pad = (n) => String(n).padStart(2, '0');
const code = (scene, level) => scene + '-' + level;
const scenes = Object.keys(bank);
const time = (t) => Math.floor(t / 60) + ':' + pad(Math.floor(t % 60));
export function initListening({ api, names, getRoute, progress }) {
  let scene = 'cafe',
    level = 'B1',
    kind = 'quiz',
    current,
    attempt,
    request;
  let bars = [],
    heard = false,
    sourceLabel = '',
    waveVersion = false;
  const answers = new Map(),
    history = new Map();
  const levelSelect = $('#listenLevel'),
    playlist = $('#playlist'),
    area = $('#exercise'),
    script = $('#transcript');
  const view = $('#listening'),
    btn = $('#play');
  const builtIn = (s = scene, l = level) => bank[s].find((q) => q.level === l);
  const answerFor = (clip) => {
    if (!answers.has(clip)) answers.set(clip, { notes: [] });
    return answers.get(clip);
  };
  function error(msg = '') {
    $('#listenError').textContent = msg;
    $('#listenError').hidden = !msg;
  }
  const player = makePlayer({
    onWave(peaks) {
      waveVersion = !!peaks;
      bars = (peaks || Array(108).fill(0.08)).map((v) => {
        const stripe = node('span');
        stripe.style.height = 6 + v * 94 + '%';
        return stripe;
      });
      $('#waveform').replaceChildren(...bars);
    },
    onState({ index, playing, progress, total, repeat, tts }) {
      if (!current) return;
      if (playing && !heard) {
        heard = true;
        for (const b of area.querySelectorAll('.choice')) b.disabled = false;
        const hint = $('#firstHint');
        if (hint) hint.hidden = true;
      }
      btn.querySelector('[data-i=play]').hidden = playing;
      btn.querySelector('[data-i=pause]').hidden = !playing;
      const label = playing ? '暂停' : tts ? '播放当前句' : '播放';
      btn.setAttribute('aria-label', label);
      btn.title = label + '（空格键）';
      $('#prevLine').disabled = index === 0;
      $('#nextLine').disabled = index === current.lines.length - 1;
      $('#repeat').setAttribute('aria-pressed', String(repeat));
      const position = '第 ' + (index + 1) + ' / ' + current.lines.length + ' 句';
      const counter =
        tts || !waveVersion
          ? position
          : position + '   ·   ' + time(total * progress) + ' / ' + time(total);
      if ($('#position').textContent !== counter) $('#position').textContent = counter;
      const labelText = tts
        ? current.provider
          ? names[current.provider] + ' 出题 · 系统朗读'
          : '系统朗读'
        : sourceLabel;
      $('#playerOrigin').title = current.model || '';
      if ($('#playerOrigin').textContent !== labelText) $('#playerOrigin').textContent = labelText;
      for (let n = 0; n < bars.length; n++)
        bars[n].classList.toggle('passed', n < progress * bars.length);
      for (const row of script.children)
        row.classList.toggle('active', Number(row.dataset.line) === index);
    },
    onChange() {
      if (kind === 'write') drawExercise();
    },
    onError: error,
  });
  function setRevealed(open) {
    script.hidden = !open;
    $('#showScript span').textContent = open ? '收起原文' : '查看原文';
    $('#showScript').setAttribute('aria-expanded', String(open));
    script.replaceChildren();
    if (!open) return;
    const heading = node('div', 'between');
    const zh = button(
      '显示译文',
      () => {
        const visible = script.classList.toggle('showZh');
        zh.textContent = visible ? '隐藏译文' : '显示译文';
      },
      'link',
      'translate',
    );
    script.classList.remove('showZh');
    heading.append(node('h3', '', '逐句精听'), zh);
    script.append(heading);
    current.lines.forEach(([en, cn], i) => {
      const row = node('div', 'sentence' + (i === player.index ? ' active' : ''));
      row.dataset.line = i;
      const play = button(pad(i + 1), () => player.play(i, true, true), 'clipNumber', 'sound');
      play.title = '只听这一句';
      const copy = node('div');
      const original = node('div', '', en);
      original.lang = 'en';
      copy.append(original, node('small', '', cn));
      row.append(play, copy, mark(en, cn));
      script.append(row);
    });
    script.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function drawList() {
    const done = scenes.filter((s) => answerFor(builtIn(s)).choice !== undefined);
    $('#scores').textContent = done.length
      ? '答对 ' +
        done.filter((s) => answerFor(builtIn(s)).choice === builtIn(s).answer).length +
        ' / 已答 ' +
        done.length
      : '共 ' + scenes.length + ' 段';
    playlist.replaceChildren(
      ...scenes.map((s, i) => {
        const clip = builtIn(s);
        const choice = answerFor(clip).choice;
        const selected = scene === s && !current.provider;
        const row = button('', () => open(s), 'track' + (selected ? ' selected' : ''));
        if (selected) row.setAttribute('aria-current', 'true');
        const badge =
          choice === undefined
            ? selected
              ? '练习中'
              : ''
            : choice === clip.answer
              ? '已答对'
              : '待复听';
        row.append(
          node('span', 'trackNumber', pad(i + 1)),
          node('span', 'trackName', lessons[s].title),
          node('small', choice !== undefined && choice !== clip.answer ? 'wrong' : '', badge),
        );
        return row;
      }),
    );
    const active = playlist.querySelector('.selected');
    if (active && playlist.scrollWidth > playlist.clientWidth) {
      playlist.scrollLeft += active.getBoundingClientRect().left - playlist.getBoundingClientRect().left;
    }
  }
  function feedback(correct, text) {
    const box = node('div', 'result' + (correct ? ' good' : ''));
    box.setAttribute('role', 'status');
    box.append(node('strong', '', correct ? '答对了' : '再听听关键句'), node('p', '', text));
    return box;
  }
  function drawQuiz() {
    const answered = attempt.choice !== undefined;
    const q = node('h2', 'question', current.question);
    const intro = node('div', 'between helpLine');
    intro.append(node('span', '', '听一段英语，选出正确答案'));
    if (!heard && !answered) {
      const tip = node('span', '', '先点播放');
      tip.id = 'firstHint';
      intro.append(tip);
    }
    area.append(intro, q);
    current.options.forEach((option, i) => {
      const selected = attempt.choice === i;
      const correct = i === current.answer;
      const choice = button(
        '',
        () => {
          if (!heard || attempt.choice !== undefined) return;
          player.stop();
          attempt.choice = i;
          progress.record('listening', current.provider ? null : scene + '-' + level + '-quiz');
          drawExercise();
          drawList();
        },
        'choice',
      );
      choice.disabled = !heard || answered;
      const letter = node('span', 'letter', String.fromCharCode(65 + i));
      choice.append(letter, node('span', '', option));
      if (answered && (correct || selected)) {
        choice.classList.add(correct ? 'rightChoice' : 'wrongChoice');
        choice.append(node('small', '', correct ? '正确答案' : '你的选择'));
      }
      area.append(choice);
    });
    if (answered) {
      const explain = feedback(current.answer === attempt.choice, current.why);
      explain.append(
        button(
          '重新听这题',
          () => {
            delete attempt.choice;
            open(scene, current);
            player.play(0, true);
          },
          'link',
          'restart',
        ),
      );
      area.append(explain);
    }
  }
  function drawWriting() {
    const i = player.index;
    const [reference, zh] = current.lines[i];
    const note = (attempt.notes[i] ||= { text: '', checked: false });
    const head = node('div', 'between helpLine');
    const title = node('h2', 'question', '写下你听到的第 ' + (i + 1) + ' 句');
    head.append(node('span', '', '每次播放一句，忽略大小写和标点'));
    const writing = node('textarea');
    writing.rows = 2;
    writing.maxLength = 500;
    writing.spellcheck = false;
    writing.autocomplete = 'off';
    writing.lang = 'en';
    writing.placeholder = 'Type what you hear…';
    writing.id = 'dictate';
    writing.setAttribute('aria-label', '英语听写');
    writing.value = note.text;
    const buttons = node('div', 'between dictButtons');
    const submit = button(
      '核对听写',
      () => {
        if (!note.text.trim()) return;
        if (!note.checked)
          progress.record('listening', current.provider ? null : scene + '-' + level + '-dict-' + i);
        note.checked = true;
        drawExercise();
      },
      'primary',
      'check',
    );
    submit.disabled = !note.text.trim();
    writing.addEventListener('input', () => {
      note.text = writing.value;
      submit.disabled = !note.text.trim();
      note.checked = false;
      area.querySelector('.result')?.remove();
    });
    writing.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        submit.click();
      }
    });
    buttons.append(
      button('重听本句', () => player.play(i, true, true), 'link', 'restart'),
      submit,
    );
    area.append(head, title, writing, buttons);
    if (note.checked) {
      const { correct, aligned } = compare(reference, note.text);
      const box = node('div', 'result' + (correct ? ' good' : ''));
      const summary = node('strong', '', correct ? '这一句听对了' : '对照原句再听一遍');
      const actions = node('div', 'between');
      actions.append(summary, mark(reference, zh));
      box.append(actions, node('p', 'reference', reference), node('p', '', zh));
      if (!correct) {
        const list = node('div', 'differences');
        for (const d of aligned) {
          if (d.op === 'same') continue;
          list.append(
            node(
              'span',
              '',
              d.op === 'missing'
                ? '漏听 ' + d.word
                : d.op === 'extra'
                  ? '多写 ' + d.typed
                  : d.typed + ' → ' + d.word,
            ),
          );
        }
        box.append(list);
      }
      area.append(box);
    }
  }
  function drawExercise() {
    area.replaceChildren();
    $('#quizMode').setAttribute('aria-pressed', String(kind === 'quiz'));
    $('#writeMode').setAttribute('aria-pressed', String(kind === 'write'));
    if (kind === 'quiz') drawQuiz();
    else drawWriting();
    $('#nextClip span').textContent =
      kind === 'write' && player.index < current.lines.length - 1 ? '下一句' : '下一题';
  }
  function open(s, clip) {
    if (request) request.abort();
    player.stop(true);
    window.speechSynthesis?.cancel();
    error();
    setRevealed(false);
    scene = s;
    current = clip || builtIn();
    attempt = answerFor(current);
    const meta = lessons[scene];
    $('#listenArt').innerHTML = sceneArt(scene);
    $('#listenTitle').textContent = meta.title;
    $('#listenEnglish').textContent = meta.name;
    levelSelect.value = level;
    sourceLabel = '内置音频   ·   ' + level + '  ' + levels[level];
    player.load(current, current.provider ? null : code(scene, level));
    heard = false;
    drawList();
    drawExercise();
  }
  function changeKind(next) {
    if (kind === next) return;
    kind = next;
    setRevealed(false);
    player.setSingle(kind === 'write');
    if (kind === 'quiz') heard = false;
    drawExercise();
  }
  async function generate() {
    if (request) {
      request.abort();
      return;
    }
    const id = code(scene, level);
    const openings = history.get(id) || [builtIn().lines[0][0]];
    const token = (request = new AbortController());
    player.stop();
    $('#generate span').textContent = '取消出题';
    error('正在生成新的 ' + level + ' 听力题…');
    try {
      const item = await api(
        'ask',
        { mode: 'listen', scene, level, route: getRoute(), avoid: openings },
        token.signal,
      );
      if (token.signal.aborted) return;
      history.set(id, [...openings, item.lines[0][0]].slice(-5));
      request = null;
      open(scene, item);
      if (item.skipped?.length) toast('已切换到 ' + names[item.provider] + ' 出题');
    } catch (e) {
      if (!token.signal.aborted) error(e.message);
      else error();
    } finally {
      if (request === token) request = null;
      $('#generate span').textContent = 'AI 出新题';
    }
  }
  function next() {
    if (kind === 'write' && player.index < current.lines.length - 1)
      return player.play(player.index + 1, true, true);
    const n = scenes.indexOf(scene) + 1;
    if (current.provider) return open(scenes[n % scenes.length]);
    if (n < scenes.length) {
      if (kind === 'write') return open(scenes[n]);
      const unanswered = scenes.slice(n).find((s) => answerFor(builtIn(s)).choice === undefined);
      if (unanswered) return open(unanswered);
    }
    const wrong = scenes.filter((s) => {
      const item = builtIn(s);
      const choice = answerFor(item).choice;
      return choice !== undefined && choice !== item.answer;
    });
    const done = scenes.filter((s) => answerFor(builtIn(s)).choice !== undefined);
    const actions = [];
    if (wrong.length)
      actions.push(
        button(
          '复听错题',
          () => {
            for (const s of wrong) delete answerFor(builtIn(s)).choice;
            modal.close();
            open(wrong[0]);
          },
          'primary',
          'restart',
        ),
      );
    if (done.length < scenes.length)
      actions.push(
        button(
          '继续未答题目',
          () => {
            modal.close();
            open(scenes.find((s) => !done.includes(s)));
          },
          'primary',
          'right',
        ),
      );
    const higher = Object.keys(levels)[Object.keys(levels).indexOf(level) + 1];
    if (higher)
      actions.push(
        button(
          '尝试 ' + higher + ' 难度',
          () => {
            modal.close();
            level = higher;
            open(scenes[0]);
          },
          'primary',
        ),
      );
    actions.push(
      button(
        '重练本组',
        () => {
          for (const s of scenes) answers.delete(builtIn(s));
          modal.close();
          open(scenes[0]);
        },
        'link',
        'restart',
      ),
    );
    player.stop();
    show(
      level + ' 听力小结',
      node(
        'p',
        '',
        '本组有 6 段录音。理解题已答 ' +
          done.length +
          ' 道，答对 ' +
          (done.length - wrong.length) +
          ' 道。',
      ),
      ...actions,
    );
  }
  for (const [id, value] of Object.entries(levels)) levelSelect.add(new Option(id + ' ' + value, id));
  levelSelect.onchange = () => {
    level = levelSelect.value;
    open(scene);
  };
  btn.onclick = () => player.toggle();
  $('#replay').onclick = () => player.play(kind === 'write' ? player.index : 0, true);
  $('#prevLine').onclick = () => player.play(player.index - 1, true);
  $('#nextLine').onclick = () => player.play(player.index + 1, true);
  $('#speed').onchange = (e) => player.setRate(Number(e.target.value));
  $('#repeat').onclick = () => player.loop();
  $('#quizMode').onclick = () => changeKind('quiz');
  $('#writeMode').onclick = () => changeKind('write');
  $('#showScript').onclick = () => setRevealed(script.hidden);
  $('#nextClip').onclick = next;
  $('#generate').onclick = generate;
  document.addEventListener('keydown', (e) => {
    if (
      view.hidden ||
      modal.open ||
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest('input,select,button,textarea')
    )
      return;
    if (e.code === 'Space') {
      e.preventDefault();
      player.toggle();
    }
    if (e.key === 'ArrowLeft') $('#prevLine').click();
    if (e.key === 'ArrowRight') $('#nextLine').click();
  });
  $('#notebook').addEventListener('click', () => player.stop());
  window.addEventListener('pagehide', () => {
    request?.abort();
    player.stop();
  });
  open(scene);
  return {
    leave() {
      request?.abort();
      player.stop();
    },
    resume(s, l) {
      if (s && l && (scene !== s || level !== l)) {
        level = l;
        open(s);
      }
    },
  };
}
