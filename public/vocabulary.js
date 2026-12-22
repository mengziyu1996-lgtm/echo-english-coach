import { stopSpeaking } from './voice.js';
import { node, button, listen, mark, savedItems, speak, toast, modal } from './ui.js';
import { providerLabel } from './models.js';
import {
  nextReview,
  queueInfo,
  planForDay,
  dueCard,
  readProgress,
  intervals,
  earRating,
  queueListeningWords,
} from './vocab-engine.js';
import { drawEarPrompt, drawEarResult } from './ear-words.js';
import { drawWordPlan } from './word-plan.js';
import { keys, readPlan } from './progress-merge.js';
import { drawReviewCurve } from './review-curve.js';
import { showWordSchedule } from './word-schedule.js';
import { wordBank } from './word-bank.js';
import { examples } from './word-examples.js';

const decks = { basic: '日常基础', common: '高频常用', advanced: '进阶核心', toefl: '托福学术' };
const bands = { basic: '生活与家庭', common: '出行与交流', advanced: '工作与学习', toefl: '学术与考试' };
const levels = { basic: 'A1', common: 'A2', advanced: 'B1', toefl: 'B2' };
const key = keys.vocabulary;
const all = Object.keys(decks);
const total = Object.values(wordBank).reduce((n, a) => n + a.length, 0);
const english = (tag, css, text) => {
  const e = node(tag, css, text);
  e.lang = 'en';
  return e;
};
export function initVocabulary({ root, progress, api, getRoute, names }) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  const state = readProgress(saved, wordBank);
  const { records } = state;
  const curve = { days: 7, past: false, day: null };
  const readGoals = () => {
    try {
      return readPlan(JSON.parse(localStorage.getItem(keys.plan)));
    } catch {
      return readPlan();
    }
  };
  let goals = readGoals(),
    planFocus = 'auto',
    currentDeck = state.deck,
    reviewOnly = false,
    extra = false;
  const dailyPlan = () =>
    planForDay(
      wordBank,
      state.deck,
      records,
      progress.summary().today,
      state.sequence,
      goals,
      planFocus,
      mode === 'ear',
    );
  const shelf = node('aside', 'card wordShelf'),
    desk = node('section', 'card wordDesk');
  const inset = node('div', 'inset'),
    cover = node('img', 'wordArt');
  cover.src = './word-art.svg';
  cover.alt = '';
  const top = node('div', 'between');
  top.append(
    node('h2', '', '我的词书'),
    node('span', 'wordTotal', total.toLocaleString('en-US') + ' 词'),
  );
  const deckList = node('div', 'wordDecks');
  const summary = node('div', 'wordShelfStats');
  const plan = node('div', 'wordGoal');
  inset.append(top, deckList, summary);
  shelf.append(cover, inset);
  const bar = node('div', 'between wordBar'),
    modes = node('div', 'wordTabs');
  const body = node('div', 'wordBody'),
    foot = node('div', 'wordFoot');
  const automatic = node('input');
  automatic.type = 'checkbox';
  automatic.id = 'wordAutoSpeak';
  const autoLabel = node('label', 'wordAuto');
  autoLabel.append(automatic, '自动发音');
  try {
    automatic.checked = localStorage.getItem('echo.words.speak') === '1';
  } catch {}
  automatic.onchange = () => {
    try {
      localStorage.setItem('echo.words.speak', automatic.checked ? '1' : '0');
    } catch {}
    if (automatic.checked && mode === 'card' && current) speak(current[0]);
  };
  let mode = 'card',
    earResult = null,
    current = null,
    turned = false,
    spelling = '',
    search = '',
    filter = 'all',
    page = 0;
  let pending = null,
    lastDay = progress.summary().today,
    single = false;
  const cache = new Map();
  for (const [id, title] of [
    ['card', '单词卡'],
    ['ear', '听音选义'],
    ['spell', '听音拼写'],
    ['list', '查词表'],
    ['curve', '复习曲线'],
  ]) {
    const tab = button(title, () => switchMode(id), 'wordTab');
    tab.dataset.wordMode = id;
    modes.append(tab);
  }
  bar.append(modes, autoLabel);
  desk.append(bar, plan, body, foot);
  root.replaceChildren(shelf, desk);
  const bank = () => wordBank[state.deck];
  const info = () => queueInfo(bank(), records, progress.summary().today);
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ ...state, records: [...records] }));
      document.dispatchEvent(new Event('echo-sync-change'));
    } catch {
      toast('保存单词进度失败，请检查本机存储空间。');
    }
  }
  function drawPlan() {
    const { goal, words, streak } = progress.summary();
    const label = node('div', 'between wordGoalRow');
    const target = button('', () => progress.openGoal(), 'wordTarget', 'pen');
    target.id = 'wordGoalEdit';
    target.prepend(node('span', '', '打卡目标'), node('b', '', words + ' / ' + goal + ' 词'));
    target.title = '自定义每天打卡词数';
    const calendar = button(
      streak ? '连续 ' + streak + ' 天' : '打卡日历',
      () => progress.open(),
      'link',
      'right',
    );
    label.append(target, calendar);
    const meters = node('div', 'wordDayPlan');
    drawWordPlan(meters, {
      info: dailyPlan(),
      goals,
      focus: planFocus,
      onFocus(value) {
        planFocus = value;
        reviewOnly = false;
        if (mode === 'list') mode = 'card';
        next(true);
      },
      onSave(value) {
        goals = { ...value, updatedAt: Date.now() };
        try {
          localStorage.setItem(keys.plan, JSON.stringify(goals));
          document.dispatchEvent(new Event('echo-sync-change'));
        } catch {
          toast('无法保存计划，本次调整仅在当前窗口生效。');
        }
        reviewOnly = false;
        planFocus = 'auto';
        next();
      },
    });
    plan.replaceChildren(meters, label);
  }
  function drawShelf() {
    deckList.replaceChildren();
    for (const id of all) {
      const stat = queueInfo(wordBank[id], records, progress.summary().today);
      const pick = button(
        '',
        () => {
          if (state.deck !== id || mode === 'list') {
            reviewOnly = false;
            curve.day = null;
            state.deck = id;
            persist();
            search = '';
            filter = 'all';
            page = 0;
            if (mode === 'list') mode = 'card';
            next(true);
          }
        },
        'wordDeck',
      );
      pick.dataset.deck = id;
      pick.setAttribute('aria-pressed', String(id === state.deck));
      const text = node('span', 'wordDeckLabel');
      text.append(node('strong', '', decks[id]), node('small', '', bands[id]));
      const badge = node('span', 'wordDeckNo', String(all.indexOf(id) + 1).padStart(2, '0'));
      pick.append(badge, text, node('span', 'wordDeckCount', stat.seen + ' / ' + wordBank[id].length));
      deckList.append(pick);
    }
    const stat = info();
    summary.replaceChildren();
    for (const [name, n, id] of [
      ['待复习', stat.due, 'due'],
      ['易忘词', stat.weak, 'weak'],
      ['已学', stat.seen, 'seen'],
    ]) {
      const b = button(
        '',
        () => {
          filter = id;
          search = '';
          page = 0;
          switchMode('list');
        },
        'wordStat',
      );
      b.append(node('b', '', String(n)), node('span', '', name));
      summary.append(b);
    }
  }
  function stop() {
    pending?.abort();
    pending = null;
    stopSpeaking();
  }
  function next(play = false) {
    stop();
    single = false;
    earResult = null;
    const choice = dailyPlan();
    if (reviewOnly && !extra && choice.reviewed >= goals.review) reviewOnly = false;
    currentDeck = reviewOnly ? state.deck : choice.deckId;
    current = reviewOnly
      ? dueCard(bank(), records, progress.summary().today, state.sequence)
      : choice.card;
    turned = false;
    spelling = '';
    draw();
    if (play && current && (mode === 'spell' || (mode === 'card' && automatic.checked)))
      speak(current[0]);
  }
  function switchMode(id) {
    if (mode === id) return;
    stop();
    if (earResult) {
      current = null;
      single = false;
      earResult = null;
    }
    if (id === 'curve' || id === 'list') {
      if (reviewOnly || single) current = null;
      reviewOnly = false;
      single = false;
      curve.day = null;
    }
    mode = id;
    turned = false;
    spelling = '';
    if (mode === 'ear' && !single && !reviewOnly) return next();
    if (!current && mode !== 'list' && mode !== 'curve') return next(true);
    draw();
    if (mode === 'spell' && current) speak(current[0]);
  }
  function startCards(onlyDue) {
    reviewOnly = onlyDue;
    extra = onlyDue && dailyPlan().reviewed >= goals.review;
    planFocus = 'auto';
    mode = 'card';
    next(true);
  }
  function saveRating(rating) {
    const word = current[0],
      day = progress.summary().today;
    const r = nextReview(records.get(word), rating, day, ++state.sequence);
    records.set(word, r);
    persist();
    progress.record('word', word);
    return r;
  }
  function continuePractice() {
    if (single) {
      single = false;
      mode = 'list';
      next();
      return;
    }
    next(true);
  }
  function rate(rating) {
    if (!current || !turned || !['card', 'spell'].includes(mode)) return;
    saveRating(rating);
    continuePractice();
  }
  function answerEar(result) {
    if (!current || turned || mode !== 'ear') return;
    stop();
    const word = current[0];
    const rating = earRating(records.get(word), result.correct, progress.summary().today);
    turned = true;
    earResult = { ...result, rating, record: saveRating(rating) };
    draw();
    document.dispatchEvent(
      new CustomEvent('echo-skill', {
        detail: { skill: 'vocabulary', id: 'ear:' + word, correct: result.correct },
      }),
    );
  }
  function flip() {
    if (!current || turned) return;
    turned = true;
    drawCard();
  }
  function sentence(box, word, result) {
    const [en, cn] = result
      ? [result.example, result.zh]
      : Object.hasOwn(examples, word)
        ? examples[word]
        : [];
    box.replaceChildren();
    if (!en) return;
    const line = node('div', 'wordExampleLine');
    const sentence = english('span', '', en);
    const at = en.toLowerCase().indexOf(word);
    if (at >= 0)
      sentence.replaceChildren(
        en.slice(0, at),
        node('b', '', en.slice(at, at + word.length)),
        en.slice(at + word.length),
      );
    line.append(sentence, listen(en));
    box.append(line, node('p', '', cn));
    if (result)
      box.append(
        node('p', 'wordTip', result.tip),
        node('small', '', providerLabel(names[result.provider], result.model)),
      );
  }
  function examplePanel(word, meaning) {
    const box = node('div', 'wordExample');
    const cacheKey = getRoute() + '|' + word;
    sentence(box, word, cache.get(cacheKey));
    const prompt = button(
      '',
      async () => {
        if (pending) {
          pending.abort();
          return;
        }
        const request = (pending = new AbortController());
        prompt.textContent = '生成中 · 取消';
        const route = getRoute();
        try {
          const answer = await api(
            'ask',
            { mode: 'word', word, meaning, level: levels[currentDeck], route },
            request.signal,
          );
          if (request.signal.aborted) return;
          if (cache.size >= 100) cache.delete(cache.keys().next().value);
          cache.set(cacheKey, answer);
          sentence(box, word, answer);
          if (answer.skipped?.length) toast('已切换到 ' + names[answer.provider] + ' 生成例句');
        } catch (e) {
          if (!request.signal.aborted) toast(e.publicMessage || '暂时无法生成例句。');
        } finally {
          if (pending === request) pending = null;
          prompt.textContent = cache.has(cacheKey) ? '再换一句' : '生成例句';
        }
      },
      'link wordAI',
      'magic',
    );
    prompt.id = 'wordAI';
    prompt.append(
      cache.has(cacheKey) ? '再换一句' : getRoute() === 'ollama' ? '本地生成例句' : 'AI 生成例句',
    );
    const tools = node('div', 'wordExampleTools');
    tools.append(prompt);
    body.append(box, tools);
  }
  function drawCard() {
    body.replaceChildren();
    foot.replaceChildren();
    if (!current) {
      if (reviewOnly) {
        body.append(
          node('h2', '', '本词书的到期词已复习完'),
          node('p', 'wordNote', '下次复习时间已根据你的评分更新。'),
        );
        foot.append(
          button('查看复习曲线', () => switchMode('curve'), 'primary', 'right'),
          button('继续背词', () => startCards(false), 'link'),
        );
        return;
      }
      const { reviewed, learned, due, fresh } = dailyPlan();
      const exhausted = planFocus !== 'review' && !fresh && learned < goals.learn;
      const title = exhausted
        ? '这本词书的新词已学完'
        : planFocus === 'review'
          ? reviewed >= goals.review
            ? '今日复习已达标'
            : '今天没有待复习的词'
          : planFocus === 'learn'
            ? '今日新词已达标'
            : '今天的单词计划已完成';
      body.append(
        node('h2', '', title),
        node(
          'p',
          'wordNote',
          exhausted
            ? '选择另一本词书，继续完成今天的计划。'
            : '已复习 ' +
                reviewed +
                ' 词，学习 ' +
                learned +
                ' 个新词。' +
                (due ? '还有 ' + due + ' 个到期词，可留到明天。' : '已有的到期词已复习完。'),
        ),
      );
      if (planFocus !== 'auto')
        foot.append(button('继续今日计划', () => startCards(false), 'primary', 'right'));
      foot.append(
        button(
          '查看复习曲线',
          () => switchMode('curve'),
          planFocus === 'auto' ? 'primary' : 'link',
          'curve',
        ),
      );
      if (planFocus === 'auto')
        foot.append(button('去词表额外练习', () => switchMode('list'), 'link', 'book'));
      return;
    }
    const [word, ipa, zh] = current;
    const prior = records.get(word);
    const blind = (mode === 'spell' || mode === 'ear') && !turned;
    const meta = node('div', 'between wordMeta');
    meta.append(
      node(
        'span',
        '',
        decks[currentDeck] +
          '  /  ' +
          (prior?.listening
            ? '听力待练'
            : reviewOnly
              ? '待复习 ' + info().due + ' 词'
              : prior
                ? prior.weak
                  ? '易忘词'
                  : '复习'
                : '新词'),
      ),
    );
    const actions = node('div', 'wordCardActions');
    if (reviewOnly) actions.append(button('结束复习', () => switchMode('curve'), 'link'));
    if (!blind) {
      const detail = button(
        '复习详情',
        () => showWordSchedule(current, prior, progress.summary().today),
        'link wordDetails',
        'curve',
      );
      actions.append(detail, mark(word, zh));
    }
    meta.append(actions);
    body.append(meta);
    const focus = node('div', 'wordFocus');
    body.append(focus);
    if (blind && mode === 'ear') {
      drawEarPrompt({
        focus,
        foot,
        card: current,
        deck: wordBank[currentDeck],
        onAnswer: answerEar,
        onFallback: () => switchMode('card'),
      });
      return;
    }
    if (blind) {
      const play = button('播放发音', () => speak(word), 'wordListen', 'sound', true);
      const form = node('form', 'wordSpell');
      const field = node('input');
      field.type = 'text';
      field.id = 'wordSpelling';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.setAttribute('aria-label', '听音拼写');
      field.placeholder = '听发音，写下英文单词';
      field.maxLength = 80;
      field.autocapitalize = 'off';
      const check = node('button', 'primary', '核对拼写');
      check.disabled = true;
      field.oninput = () => (check.disabled = !field.value.trim());
      form.onsubmit = (e) => {
        e.preventDefault();
        if (!field.value.trim()) return;
        spelling = field.value.trim();
        flip();
      };
      form.append(field, check);
      const hint = node('p', 'wordSpellHint', zh);
      hint.hidden = true;
      const clue = button(
        '显示中文提示',
        () => {
          hint.hidden = !hint.hidden;
          clue.textContent = hint.hidden ? '显示中文提示' : '收起提示';
          field.focus();
        },
        'link',
      );
      focus.append(play, form, hint, clue);
      foot.append(button('想不起来，查看答案', flip, 'border', 'book'));
      field.focus({ preventScroll: true });
      return;
    }
    const title = english('h1', 'wordEnglish', word);
    const voice = node('div', 'wordIpa');
    if (ipa) voice.append(english('span', '', '/' + ipa + '/'));
    voice.append(listen(word));
    focus.append(title, voice);
    if (!turned) {
      focus.append(node('p', 'wordNote', '先在心里想想它的意思。'));
      const reveal = button('查看释义', flip, 'primary', 'book');
      reveal.id = 'wordFlip';
      foot.append(reveal, node('small', '', '也可以按空格键翻卡'));
      return;
    }
    if (spelling) {
      const correct = spelling.toLowerCase() === word;
      focus.append(
        node(
          'p',
          'wordFeedback' + (correct ? '' : ' miss'),
          correct ? '拼写正确' : '你写的是 ' + spelling + '，请对照上方拼写。',
        ),
      );
    }
    focus.append(node('p', 'wordMeaning', zh));
    examplePanel(word, zh);
    if (mode === 'ear' && earResult) {
      drawEarResult({ focus, foot, result: earResult, onNext: continuePractice });
      return;
    }
    const marks = node('div', 'wordMarks');
    const days = intervals[Math.min(intervals.length - 1, prior?.stage || 0)];
    for (const [rating, text, hint] of [
      ['again', '忘了', '稍后重练'],
      ['hard', '模糊', '明天再看'],
      ['good', '记住了', days === 1 ? '明天复习' : days + ' 天后'],
    ]) {
      const b = button('', () => rate(rating), 'border');
      b.dataset.rate = rating;
      b.append(node('b', '', text), node('small', '', hint));
      marks.append(b);
    }
    foot.append(marks);
  }
  function drawList() {
    const tools = node('div', 'wordSearchTools');
    const query = node('input');
    query.type = 'search';
    query.value = search;
    query.placeholder = '在这本词书中搜索英文或中文';
    query.setAttribute('aria-label', '查词');
    const select = node('select');
    select.setAttribute('aria-label', '选择要复习的词');
    for (const [value, text] of [
      ['all', '全部单词'],
      ['new', '未学习'],
      ['seen', '已学过'],
      ['due', '到期复习'],
      ['weak', '易忘词'],
      ['stars', '已收藏'],
    ])
      select.add(new Option(text, value));
    select.value = filter;
    tools.append(query, select);
    const list = node('div', 'wordResults');
    body.replaceChildren(tools, list);
    function update() {
      const today = progress.summary().today,
        stars = new Set(savedItems().map(([w]) => w));
      const matches = bank().filter(([word, , zh]) => {
        if (search && !word.includes(search) && !zh.includes(search)) return false;
        const r = records.get(word);
        return (
          filter === 'all' ||
          (filter === 'new' && (!r || r.listening === 'new')) ||
          (filter === 'seen' && r && r.listening !== 'new') ||
          (filter === 'due' && r?.due <= today) ||
          (filter === 'weak' && r?.weak) ||
          (filter === 'stars' && stars.has(word))
        );
      });
      const size = 7;
      page = Math.min(page, Math.max(0, Math.ceil(matches.length / size) - 1));
      list.replaceChildren();
      for (const item of matches.slice(page * size, page * size + size)) {
        const [word, , zh] = item;
        const row = node('div', 'wordResult');
        const study = button(
          '',
          () => {
            stop();
            current = item;
            currentDeck = state.deck;
            single = true;
            turned = false;
            mode = 'card';
            spelling = '';
            draw();
            if (automatic.checked) speak(word);
          },
          'wordResultText',
        );
        study.append(english('b', '', word), node('span', '', zh));
        const r = records.get(word);
        study.title = r ? '下次复习 ' + r.due : '练习这个词';
        row.append(listen(word), study, mark(word, zh));
        list.append(row);
      }
      if (!matches.length) list.append(node('p', 'wordNote', '这本词书里没有符合条件的单词。'));
      const prev = button(
        '上一页',
        () => {
          page--;
          update();
        },
        'border',
      );
      const nextPage = button(
        '下一页',
        () => {
          page++;
          update();
        },
        'border',
      );
      prev.disabled = page === 0;
      nextPage.disabled = (page + 1) * size >= matches.length;
      foot.replaceChildren(
        prev,
        node(
          'span',
          '',
          matches.length
            ? page * size +
                1 +
                '–' +
                Math.min(matches.length, (page + 1) * size) +
                ' / ' +
                matches.length +
                ' 词'
            : '0 词',
        ),
        nextPage,
      );
    }
    query.oninput = () => {
      search = query.value.trim().toLowerCase();
      page = 0;
      update();
    };
    select.onchange = () => {
      filter = select.value;
      page = 0;
      update();
    };
    update();
  }
  function draw() {
    drawShelf();
    drawPlan();
    desk.dataset.mode = mode;
    for (const t of modes.children) t.setAttribute('aria-pressed', String(mode === t.dataset.wordMode));
    autoLabel.hidden = mode !== 'card';
    plan.hidden = mode === 'curve';
    if (mode === 'curve')
      drawReviewCurve({
        body,
        foot,
        deck: bank(),
        title: decks[state.deck],
        records,
        today: progress.summary().today,
        view: curve,
        onStart: () => startCards(true),
        onLearn: () => startCards(false),
        remaining: Math.max(0, goals.review - dailyPlan().reviewed),
      });
    else if (mode === 'list') drawList();
    else drawCard();
  }
  document.addEventListener('keydown', (e) => {
    if (
      root.hidden ||
      modal.open ||
      !['card', 'ear'].includes(mode) ||
      !current ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.repeat ||
      e.target.closest?.('input,select,textarea')
    )
      return;
    if (mode === 'ear') {
      if (turned) return;
      if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        body.querySelectorAll('.earChoice')[Number(e.key) - 1]?.click();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        body.querySelector('#earReplay')?.click();
      }
      return;
    }
    if (e.target.closest?.('button:not(#wordFlip)')) return;
    if (e.code === 'Space' && !turned) {
      e.preventDefault();
      flip();
    } else if (turned && ['1', '2', '3'].includes(e.key)) {
      e.preventDefault();
      rate(['again', 'hard', 'good'][Number(e.key) - 1]);
    }
  });
  document.addEventListener('echo-book', () => {
    if (!root.hidden && mode === 'list' && filter === 'stars') drawList();
  });
  document.addEventListener('echo-listening-words', ({ detail }) => {
    if (!Array.isArray(detail?.words)) return;
    const result = queueListeningWords(wordBank, records, progress.summary().today, detail.words, goals);
    Object.assign(detail, result);
    if (result.added.length) {
      persist();
      if (root.hidden) current = null;
      else if (!turned && !single && !body.querySelector('#wordSpelling')?.value) next();
      else {
        drawShelf();
        drawPlan();
      }
    }
    if (detail.silent === true) return;
    if (!result.matched.length) return toast('未在当前词库中找到这些词。');
    if (!result.added.length) return toast('这些词已经在听力待练列表中。');
    const later = result.deferred.length;
    toast(
      '已加入 ' +
        result.added.length +
        ' 个听力词' +
        (later ? '，其中 ' + later + ' 个明天练。' : '，可在「听音选义」优先练习。'),
    );
  });
  document.addEventListener('echo-start-ear', () => {
    mode = 'ear';
    planFocus = 'auto';
    reviewOnly = false;
    if (!root.hidden) next();
    else current = null;
  });
  document.addEventListener('echo-sync-applied', () => {
    const incoming = readProgress(JSON.parse(localStorage.getItem(key)), wordBank);
    const newGoals = readGoals();
    const changed =
      JSON.stringify(newGoals) !== JSON.stringify(goals) ||
      incoming.records.size !== records.size ||
      [...incoming.records].some(([word, r]) => JSON.stringify(records.get(word)) !== JSON.stringify(r));
    if (!changed) return;
    const previous = current && records.get(current[0]);
    records.clear();
    for (const [word, r] of incoming.records) records.set(word, r);
    goals = newGoals;
    state.sequence = incoming.sequence;
    if (root.hidden) {
      current = null;
      return;
    }
    if (mode === 'list') {
      drawShelf();
      drawPlan();
      drawList();
      return;
    }
    if (
      current &&
      mode !== 'curve' &&
      (turned || mode === 'ear' || body.querySelector('#wordSpelling')?.value) &&
      JSON.stringify(previous) === JSON.stringify(records.get(current[0]))
    ) {
      drawShelf();
      drawPlan();
      return;
    }
    next();
  });
  document.addEventListener('echo-progress', () => {
    if (root.hidden) return;
    const today = progress.summary().today;
    if (today !== lastDay) {
      lastDay = today;
      curve.day = null;
      reviewOnly = false;
      planFocus = 'auto';
      next();
    } else drawPlan();
  });
  document.addEventListener('echo-models', () => {
    if (!root.hidden && turned && ['card', 'spell', 'ear'].includes(mode)) {
      stop();
      drawCard();
    }
  });
  return {
    resume() {
      const today = progress.summary().today;
      if (!current || today !== lastDay) {
        if (today !== lastDay) {
          curve.day = null;
          reviewOnly = false;
          planFocus = 'auto';
        }
        lastDay = today;
        next();
      } else draw();
    },
    leave: stop,
  };
}
