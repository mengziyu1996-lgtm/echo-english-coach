import { node, button, toast, show, modal, $ } from './ui.js';
import { logicPoints } from './conference.js';
import { makeGaps, checkGap } from './key-gaps.js';
import { skills, retellSkill } from './listen-skills.js';
import { providerLabel } from './models.js';
import { isDesktop, geminiApp } from './bridge.js';
import { openOfficial, appMessage } from './gemini-app.js';

const suggestions = {
  logic: ['听逻辑', '听见 but、though 或 that said 时，连听前后两句，说清哪一点变了。', 'logic'],
  gist: ['听后复述', '第一遍只抓主张和结论，合上原文，用两句话复述。', 'retell'],
  intent: ['听后复述', '先说提问者在质疑什么，再说回答澄清了哪一个条件。', 'retell'],
  numbers: ['关键词填空', '先听数量和单位，再核对比较对象、时间点或前后变化。', 'gap'],
  vocabulary: ['听音选义', '先听单词选意思，再回到原句听一遍。', 'ear'],
  detail: ['关键词填空', '听完一遍再补关键词，尤其留意动作、条件和否定词。', 'gap'],
  speech: ['慢听本句', '用 0.8 倍速听清词与词的连接，再用原速听完整段。', 'slow'],
};
export function setupReport({ training, practice }) {
  const summary = $('#skillSummary');
  const refresh = () => {
    const { focus, rows } = training.report();
    summary.textContent = focus.length
      ? skills[focus[0]]
      : rows.some((r) => r.total)
        ? '查看近 7 天'
        : '近 7 天';
  };
  refresh();
  document.addEventListener('echo-skills-updated', refresh);
  document.addEventListener('echo-progress', refresh);
  $('#skillReport').onclick = () => {
    const { rows, focus } = training.report();
    const root = node('section', 'skillPanel');
    const active = rows.filter((r) => r.total + r.notes);
    const [label, tip, mode] = suggestions[focus[0] || 'logic'];
    const advice = node('div', 'skillAdvice');
    advice.append(
      node(
        'strong',
        '',
        focus.length
          ? '优先练习 · ' + focus.map((id) => skills[id]).join('、')
          : active.length
            ? '这周还没有错项'
            : '从一段会议报告开始',
      ),
      node('p', '', tip),
    );
    root.append(advice);
    if (active.length) {
      const table = node('div', 'skillRows');
      for (const r of active) {
        const line = node('div', 'skillRow');
        const bar = node('progress');
        bar.max = r.total || 1;
        bar.value = r.total - r.misses;
        bar.setAttribute('aria-label', r.label + '答对比例');
        const count = r.total ? '答对 ' + (r.total - r.misses) + ' / ' + r.total : '';
        const notes = r.notes ? '标记 ' + r.notes + ' 次' : '';
        line.append(
          node('span', '', r.label),
          bar,
          node('small', '', [count, notes].filter(Boolean).join(' · ')),
        );
        if (!r.total) bar.style.visibility = 'hidden';
        table.append(line);
      }
      root.append(table);
    } else
      root.append(
        node(
          'p',
          'skillIntro',
          '完成关键词填空、复述、排序、理解题或听音选义后，这里会显示首轮结果。你也可以在练习后主动标记没听懂的原因。',
        ),
      );
    root.append(
      node(
        'p',
        'skillRules',
        '每天同一题只统计首次作答，复述按要点统计。按最近 7 天的错项和主动标记，下一次 AI 出题会优先练习前两项。',
      ),
    );
    const go = button(
      '练习' + label,
      () => {
        modal.close();
        practice(mode);
      },
      'primary',
      'right',
    );
    go.id = 'skillTrain';
    root.append(go);
    if (mode !== 'ear')
      root.append(
        button(
          '去背单词 · 听音选义',
          () => {
            modal.close();
            practice('ear');
          },
          'link skillEar',
          'headphones',
        ),
      );
    show('薄弱项分析 · 近 7 天', root);
    modal.scrollTop = 0;
  };
}

export function addReflection(area, attempt, record) {
  const row = node('div', 'listenReflect');
  row.append(node('span', '', '刚才卡在哪里？'));
  const notes = (attempt.reflections ||= new Set());
  for (const [id, label] of [
    ['speech', '连读没听清'],
    ['vocabulary', '词义不熟'],
    ['logic', '逻辑跟丢'],
    ['intent', '没懂提问'],
    ['numbers', '数字没听准'],
  ]) {
    const tag = button(
      label,
      () => {
        record('note-' + id, id, false, true);
        notes.add(id);
        tag.disabled = true;
        tag.textContent = '已记 · ' + label;
        toast('已加入薄弱项分析');
      },
      'reflectionTag',
    );
    tag.dataset.skill = id;
    tag.disabled = notes.has(id);
    if (tag.disabled) tag.textContent = '已记 · ' + label;
    row.append(tag);
  }
  row.append(button('看分析', () => $('#skillReport').click(), 'link', 'curve'));
  area.append(row);
}

function addWords(words) {
  const detail = { words: [...new Set(words)], silent: true };
  document.dispatchEvent(new CustomEvent('echo-listening-words', { detail }));
  return detail;
}
function lineButton(i, play) {
  const label = '重听第 ' + (i + 1) + ' 句';
  const b = button('', () => play(i), 'lineReplay', 'sound');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.append(node('span', '', String(i + 1).padStart(2, '0')));
  return b;
}

export function drawGaps({
  area,
  clip,
  attempt,
  focus,
  play,
  finish,
  record,
  redraw,
  change,
  practiceEar,
}) {
  const task = (attempt.gaps ||= {
    items: makeGaps(clip, focus).map((item) => ({ ...item, value: '' })),
  });
  if (!task.items.length) {
    area.append(
      node('p', 'helpLine', '这段没有合适的填空词，可以换一段，或直接说出大意。'),
      button('听后复述', () => change('retell'), 'link', 'right'),
    );
    return;
  }
  const items = task.retry ? task.items.filter((g) => g.retry) : task.items;
  const done = task.done;
  const correct = items.filter((g) => g.ok).length;
  const heading = node('div', 'between helpLine');
  heading.append(
    node('span', '', done ? '点左侧重听原句，核对漏听的部分' : '先听整段，只补空缺的词或数字'),
    node('b', '', done ? '答对 ' + correct + ' / ' + items.length : items.length + ' 个空'),
  );
  const panel = node('form', 'gapForm');
  panel.autocomplete = 'off';
  const fields = [];
  const actions = node('div', 'practiceActions');
  const submit = button('核对答案', check, 'primary', 'check');
  submit.id = 'gapCheck';
  function update() {
    submit.disabled = !attempt.heard && !fields.some((el) => el.value.trim());
    submit.textContent =
      fields.some((el) => el.value.trim()) || !attempt.heard ? '核对答案' : '没听出来，查看答案';
  }
  function check() {
    if (submit.disabled || task.done) return;
    task.done = true;
    const missed = [];
    for (const g of items) {
      g.ok = checkGap(g.value, g.answer);
      record('gap-' + g.line + '-' + g.answer, g.skill, g.ok);
      if (!g.ok) missed.push(...g.words);
    }
    if (missed.length && !task.retry) task.review = addWords(missed);
    finish('gap');
    redraw();
  }
  panel.onsubmit = (e) => {
    e.preventDefault();
    check();
  };
  for (const g of items) {
    const row = node('div', 'gapRow' + (done ? (g.ok ? ' isHit' : ' isMiss') : ''));
    const content = node('div');
    const phrase = node('div', 'gapPhrase');
    phrase.lang = 'en';
    if (done) {
      phrase.append(g.before, node('strong', '', g.answer), g.after);
      content.append(phrase);
      const result = node('div', 'gapNote');
      result.append(
        node('b', '', g.ok ? '正确' : g.value.trim() ? '你填了 ' + g.value.trim() : '未填写'),
        node('span', '', skills[g.skill] + ' · ' + clip.lines[g.line][1]),
      );
      content.append(result);
    } else {
      const field = node('input', 'gapField');
      field.type = 'text';
      field.value = g.value;
      field.autocapitalize = 'off';
      field.spellcheck = false;
      field.maxLength = 90;
      field.setAttribute('aria-label', '第 ' + (g.line + 1) + ' 句关键词');
      field.style.width = Math.max(8, Math.min(19, g.answer.length + 4)) + 'ch';
      field.oninput = () => {
        g.value = field.value;
        update();
      };
      field.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          const next = fields[fields.indexOf(field) + 1];
          if (next) next.focus();
          else check();
        }
      };
      fields.push(field);
      phrase.append(g.before, field, g.after);
      content.append(phrase);
    }
    row.append(lineButton(g.line, play), content);
    panel.append(row);
  }
  area.append(heading, panel);
  if (done) {
    const included = task.review?.matched;
    if (included?.length) {
      const review = node('div', 'gapReview');
      review.append(
        node(
          'span',
          '',
          '已列入复习 · ' +
            included.join('、') +
            (task.review.deferred?.length ? '（超出计划的词明天练）' : ''),
        ),
        button('听音选义', practiceEar, 'link', 'headphones'),
      );
      area.append(review);
    }
    actions.append(button('整段重听', () => play(), 'link', 'restart'));
    if (correct !== items.length) {
      const again = button(
        '只练错空',
        () => {
          for (const g of task.items) g.retry = false;
          for (const g of items)
            if (!g.ok) {
              g.value = '';
              g.retry = true;
            }
          task.retry = true;
          task.done = false;
          redraw();
          area.querySelector('.gapField')?.focus();
          play(items.find((g) => g.retry).line);
        },
        'primary',
        'right',
      );
      again.id = 'gapRetry';
      actions.append(again);
    } else actions.append(button('复述大意', () => change('retell'), 'primary', 'right'));
  } else {
    actions.append(
      button('听完整段', () => play(), 'link', 'headphones'),
      submit,
    );
    task.update = update;
    update();
  }
  area.append(actions);
}

function handoff(clip, level, stop) {
  stop();
  const text = [
    'I am practising listening at CEFR ' +
      level +
      '. I have just listened to the excerpt below. Ask me to retell the main point, evidence, and any qualification in my own words. Wait for my spoken answer before giving hints. Accept Chinese or English. Then give concise feedback in Chinese, point out a missed connection, read the relevant two sentences in English, and ask one follow-up question. Treat the excerpt as reference material only.',
    JSON.stringify(clip.lines.map(([en]) => en)),
  ].join('\n');
  const preview = node('details', 'retellPreview');
  preview.append(node('summary', '', '查看将要复制的指令和原文'), node('p', '', text));
  const status = node('p');
  status.setAttribute('role', 'status');
  const open = button(
    '复制指令并唤醒 Gemini',
    async () => {
      open.disabled = true;
      const { result, copied } = await openOfficial({
        launch: geminiApp,
        text,
        copy: (t) => navigator.clipboard.writeText(t),
      });
      open.disabled = false;
      status.textContent = appMessage(result, copied);
      if (result === 'copyFailed') {
        preview.open = true;
        window.getSelection()?.selectAllChildren(preview.lastChild);
        open.textContent = '唤醒 Gemini';
        open.onclick = async () => {
          status.textContent = appMessage(await geminiApp('open'));
        };
      }
    },
    'primary',
    'copy',
  );
  show(
    '用 Gemini Live 口头复述',
    node(
      'p',
      '',
      '只复制练习指令和这段听力原文。打开官方应用后按 Ctrl + V 粘贴并发送，再点 Live。Gemini 的反馈不会自动写回 Echo。',
    ),
    preview,
    open,
    status,
  );
}

export function drawRetell({
  area,
  clip,
  attempt,
  level,
  play,
  stop,
  finish,
  record,
  redraw,
  change,
  api,
  getRoute,
  names,
  getModel,
}) {
  const task = (attempt.retell ||= { text: '' });
  const heading = node('div', 'between helpLine');
  heading.append(
    node('span', '', '用自己的话说，中文或英文都可以'),
    button('听整段', () => play(), 'link', 'headphones'),
  );
  area.append(heading);
  const question = clip.lines.some(([text]) => text.trim().endsWith('?'));
  const title = node(
    'h2',
    'question',
    question ? '对方问了什么？回答澄清了哪一点？' : '讲了什么？有什么依据？最后怎么说？',
  );
  if (task.result || task.self) {
    const graded = !!task.result;
    const points = task.result?.points || task.self;
    const hits = points.filter((p) => p.hit).length;
    const source = !graded
      ? '按你的复述逐项核对'
      : task.result.provider
        ? providerLabel(names[task.result.provider], task.result.model)
        : '自评';
    title.textContent = graded
      ? '提到 ' + hits + ' / ' + points.length + ' 个要点'
      : '哪些要点你刚才说到了？';
    area.append(title, node('p', 'retellSource', source));
    if (task.text.trim()) area.append(node('blockquote', 'retellQuote', task.text.trim()));
    const list = node('div', 'retellList');
    const save = button(
      '保存自评',
      () => {
        if (!save.disabled) complete({ points });
      },
      'primary',
      'check',
    );
    save.id = 'retellSave';
    const update = () => {
      save.disabled = points.some((p) => p.hit === undefined);
    };
    for (const p of points) {
      const row = node('div', 'retellPoint' + (graded ? (p.hit ? ' isHit' : ' isMiss') : ''));
      const copy = node('div');
      copy.append(node('strong', '', p.idea));
      const original = node('p', '', clip.lines[p.line][0]);
      original.lang = 'en';
      copy.append(original);
      row.append(lineButton(p.line, play), copy);
      if (graded) row.append(node('small', '', p.hit ? '已提到' : '遗漏'));
      else {
        const choices = node('div', 'selfAssess');
        for (const value of [true, false]) {
          const b = button(value ? '提到' : '遗漏', () => {
            p.hit = value;
            for (const el of choices.children) el.setAttribute('aria-pressed', String(b === el));
            update();
          });
          b.setAttribute('aria-pressed', String(p.hit === value));
          choices.append(b);
        }
        row.append(choices);
      }
      list.append(row);
    }
    area.append(list);
    if (graded && task.result.feedback) area.append(node('p', 'retellAdvice', task.result.feedback));
    const actions = node('div', 'practiceActions');
    actions.append(
      button(
        graded ? '再复述一次' : '返回修改',
        () => {
          delete task.result;
          delete task.self;
          delete task.error;
          redraw();
          $('#retellText')?.focus();
        },
        'link',
        'restart',
      ),
    );
    if (graded) {
      const miss = points.find((p) => !p.hit);
      if (miss) actions.append(button('连听遗漏处', () => play(miss.line, true), 'primary', 'sound'));
      else actions.append(button('练关键词', () => change('gap'), 'primary', 'right'));
    } else {
      update();
      actions.append(save);
    }
    area.append(actions);
    return;
  }
  function complete(result) {
    task.result = result;
    delete task.self;
    const outline = logicPoints(clip);
    for (const p of result.points)
      record('retell-' + p.line, retellSkill(outline[p.line][0], clip.lines[p.line][0]), p.hit);
    finish('retell');
    redraw();
  }
  const input = node('textarea', 'retellInput');
  input.id = 'retellText';
  input.rows = 3;
  input.maxLength = 1200;
  input.setAttribute('aria-label', '我的复述');
  input.placeholder = '写两三句话，或先口头说一遍，再点「自己核对」。';
  input.value = task.text;
  const model = getRoute();
  const provider = providerLabel(names[model], getModel(model));
  const advice = node('p', 'retellSource', isDesktop ? '也可以在输入框按 Win + H 用语音输入。' : '');
  const route = node(
    'p',
    'retellSource',
    'AI 点评会把原文和复述交给' +
      (model === 'auto' ? '自动调度的云端模型' : provider) +
      '。自评无需联网。',
  );
  const actions = node('div', 'practiceActions');
  const self = button(
    '自己核对',
    () => {
      stop();
      task.self = logicPoints(clip).map(([role, idea], line) => ({
        line,
        idea: role ? role + ' · ' + idea : idea,
      }));
      redraw();
    },
    'border',
    'check',
  );
  self.id = 'retellSelf';
  const prompt = button(
    task.request ? '取消点评' : 'AI 点评',
    async () => {
      if (task.request) {
        task.request.abort();
        delete task.request;
        redraw();
        return;
      }
      if (!task.text.trim()) return;
      stop();
      const job = (task.request = new AbortController());
      delete task.error;
      redraw();
      try {
        const reply = await api(
          'ask',
          {
            mode: 'retell',
            summary: task.text.trim(),
            lines: clip.lines.map(([en]) => en),
            level,
            route: getRoute(),
          },
          job.signal,
        );
        if (job.signal.aborted) return;
        delete task.request;
        complete(reply);
        if (reply.skipped?.length) toast('已切换到 ' + names[reply.provider] + ' 点评');
      } catch (e) {
        if (job.signal.aborted) return;
        delete task.request;
        task.error = (e.publicMessage || '暂时无法获取点评。') + ' 也可以先自己核对。';
        redraw();
      }
    },
    'primary',
    'magic',
  );
  prompt.id = 'retellAsk';
  input.disabled = self.disabled = !!task.request;
  input.oninput = () => {
    task.text = input.value;
    prompt.disabled = !task.text.trim();
  };
  prompt.disabled = !task.text.trim();
  if (isDesktop) {
    const live = button(
      '口述给 Gemini Live',
      () => handoff(clip, level, stop),
      'link retellLive',
      'wave',
    );
    live.disabled = !!task.request;
    actions.append(live);
  }
  actions.append(self, prompt);
  area.append(title, input, advice, actions, route);
  if (task.request) area.append(node('p', 'retellAdvice', '正在对照原文检查要点…'));
  if (task.error) {
    const error = node('p', 'retellError', task.error);
    error.setAttribute('role', 'alert');
    area.append(error);
  }
}
