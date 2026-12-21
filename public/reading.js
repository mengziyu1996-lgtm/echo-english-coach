import { button, mark, node, toast } from './ui.js';
import { sceneArt } from './art.js';
import { validTimestamp } from './days.js';
import { pronounce, stopSpeaking } from './voice.js';

// Each built-in question points to a supporting passage and an exact quote.
const library = [
  {
    level: 'A1',
    art: 'friend',
    name: '公园里的午餐',
    title: 'Lunch in the Park',
    genre: '日记',
    paragraphs: [
      [
        'On Sundays, Dad and I ride our bikes to the park. We sit on a bench next to the water. Dad has a cheese sandwich. I have an egg sandwich.',
        '每逢周日，我和爸爸骑自行车去公园。我们坐在水边的长椅上。爸爸吃芝士三明治，我吃鸡蛋三明治。',
        'next to',
        '紧挨着，在……旁边',
      ],
      [
        'Today our bench is wet. We put our coats on the grass and sit on them. Dad opens the bag. Two egg sandwiches! Today is my birthday.',
        '今天那张长椅湿了。我们把外套铺在草地上，坐在上面。爸爸打开袋子。两个鸡蛋三明治！今天是我的生日。',
        'on the grass',
        '在草地上',
      ],
    ],
    questions: [
      [
        'Where do they sit today?',
        ['On a bench.', 'On their coats.', 'On their bikes.'],
        1,
        1,
        'We put our coats on the grass and sit on them.',
        'them 指前面提到的 coats。平时他们坐长椅，但今天长椅湿了。',
      ],
      [
        'What is in the bag today?',
        ['Two cheese sandwiches.', 'One sandwich of each kind.', 'Two egg sandwiches.'],
        2,
        1,
        'Two egg sandwiches!',
        '第一段写平时各吃什么。第二段的 Today 把时间切到今天，两个三明治都是鸡蛋馅的。',
      ],
    ],
  },
  {
    level: 'A2',
    art: 'hotel',
    name: '旅馆的留言板',
    title: 'A Note by the Door',
    genre: '旅行小记',
    paragraphs: [
      [
        'When I arrived at the hotel, I saw a small board by the front door. A note on it said, “Bus to the beach at nine. Meet here at ten to nine.” I wanted to swim, so I wrote my name on the list.',
        '我到旅馆时，看见前门旁有一块小留言板。上面有张便条，写着“九点有巴士去海滩。八点五十分在这里集合。”我想游泳，就在名单上写下了自己的名字。',
        'ten to nine',
        '差十分钟九点，即八点五十分',
      ],
      [
        'The next morning, five of us met at the door. As we walked to the bus stop, I asked a young woman about her job at the hotel. She laughed. “I’m a guest too,” she said. “I just didn’t want to go alone.” She was the one who wrote the note.',
        '第二天早上，我们五个人在门口集合。去车站的路上，我问一位年轻女士在旅馆做什么工作。她笑了。“我也是住客，”她说，“我只是不想一个人去。”原来便条就是她写的。',
        'go alone',
        '独自前往',
      ],
    ],
    questions: [
      [
        'When did the group plan to meet?',
        ['At 8:50.', 'At 9:00.', 'At 9:10.'],
        0,
        0,
        'Meet here at ten to nine.',
        '集合比发车早十分钟。英语用 to 表示距离下一个整点还差多久。',
      ],
      [
        'Why did the woman put up the note?',
        [
          'She worked at the front desk.',
          'She wanted company on the trip.',
          'She needed a new bus driver.',
        ],
        1,
        1,
        'I just didn’t want to go alone.',
        '她也是住客，想找人结伴。这里的 company 意为陪伴。',
      ],
    ],
  },
  {
    level: 'B1',
    art: 'cafe',
    name: '靠窗的那张桌子',
    title: 'The Table by the Window',
    genre: '生活随笔',
    paragraphs: [
      [
        'I used to spend my lunch break at a café near the station, working on a story about two sisters. Every time I tried to write a conversation between them, they both sounded like me.',
        '我以前常利用午休时间，在车站附近的一家咖啡馆里写一篇关于两姐妹的故事。每次写到她们的对话，两个人说起话来都像我。',
        'working on',
        '着手写作，投入精力做某事',
      ],
      [
        'One afternoon, the owner put a little sign on the table by the window. It read, “Happy to chat? Sit here.” I put my notebook away and joined a retired bus driver. He told me about his old route, stopping every few minutes to ask, “Are you still with me?”',
        '一天下午，店主在靠窗的桌上放了块小牌子，上面写着“想聊聊吗？坐这里。”我收起笔记本，和一位退休公交司机坐在一起。他给我讲起以前跑的线路，每隔几分钟就停下来问一句“你还跟得上吗？”',
        'Are you still with me?',
        '你还跟得上我说的内容吗？',
      ],
      [
        'That evening, I gave the older sister the same habit. Her younger sister kept finishing her sentences. For the first time, I could tell who was speaking without looking at the names.',
        '那天晚上，我让故事里的姐姐也有了这个习惯。妹妹则总是抢着把姐姐的话说完。我头一次不用看名字就能分辨是谁在说话。',
        'kept finishing her sentences',
        '总是接过她的话，把话说完',
      ],
    ],
    questions: [
      [
        'What was the writer struggling with at first?',
        [
          'Finding a quiet place to write.',
          'Choosing a name for each sister.',
          'Giving the sisters different ways of speaking.',
        ],
        2,
        0,
        'they both sounded like me.',
        '两姐妹说话的方式都像作者本人，因此读者很难通过台词区分她们。',
      ],
      [
        'What did the writer borrow from the bus driver?',
        [
          'His habit of checking that someone was following.',
          'The route he used to drive.',
          'His habit of finishing other people’s sentences.',
        ],
        0,
        1,
        'stopping every few minutes to ask, “Are you still with me?”',
        '第三段的 the same habit 回指司机反复确认对方有没有听懂。替别人把话说完是妹妹的习惯。',
      ],
    ],
  },
  {
    level: 'B2',
    art: 'meeting',
    name: '会议记录里的空白',
    title: 'The Blank in the Minutes',
    genre: '职场观察',
    paragraphs: [
      [
        'For a year, I took the minutes at our weekly planning meetings. Whenever a discussion ended without a clear decision, I would tidy it up on paper. “Perhaps we could try a later opening time” became “The team will consider a change of hours.” It sounded reasonably decisive.',
        '有一年，我负责记录每周的计划会。每当讨论没有明确结论，我就会在纸面上把它整理得像个样子。“要不试试晚点开门”变成了“团队将考虑调整营业时间”。听起来颇有决断力。',
        'took the minutes',
        '做会议记录',
      ],
      [
        'The trouble was that, a month later, we were still having the same discussion. So I added two columns to the notes and projected them onto the wall as we spoke. One was headed “Who?” and the other “By when?” I deliberately left both empty until someone offered an answer.',
        '问题在于，一个月后我们还在讨论同一件事。于是我在记录里加了两栏，开会时把它投到墙上。一栏写着“谁负责？”，另一栏是“何时完成？”。在有人回答之前，我特意将这两栏留空。',
        'left both empty',
        '把两栏都留空',
      ],
      [
        'The first time I tried this, the manager asked me to take the item off the agenda altogether. At first, that felt like a defeat. Then I realised we had finally admitted that nobody was willing to spend time on it. That freed up ten minutes every Monday for something we actually meant to do.',
        '第一次这样做时，经理让我把那一项彻底从议程中删掉。起初我觉得失败了。后来我意识到，我们终于承认了没人愿意在这件事上花时间。于是每周一多出了十分钟，能留给我们真打算去做的事。',
        'freed up',
        '腾出了时间或资源',
      ],
    ],
    questions: [
      [
        'What effect did the writer’s original wording have?',
        [
          'It made a tentative idea sound like progress.',
          'It made a decision sound more controversial.',
          'It assigned a task to a particular employee.',
        ],
        0,
        0,
        'It sounded reasonably decisive.',
        '留意 Perhaps we could 和 The team will 之间的语气变化。措辞更肯定了，实际仍没人负责。',
      ],
      [
        'Why did the writer eventually welcome the manager’s decision?',
        [
          'It settled the opening hours immediately.',
          'It made people volunteer for unpopular tasks.',
          'It stopped an unwanted proposal taking up meeting time.',
        ],
        2,
        2,
        'That freed up ten minutes every Monday',
        '经理把这项提议移出了议程。作者后来发现，承认大家都不愿推进，能把开会时间用在更有价值的事上。',
      ],
    ],
  },
  {
    level: 'C1',
    art: 'free',
    name: '公园里最冷清的角落',
    title: 'The Quiet End of the Park',
    genre: '读者来信',
    paragraphs: [
      [
        'The council’s proposal to move two benches from the far end of the park to the playground seems, on the face of it, admirably practical. Its volunteers counted eight times as many visitors by the swings as they did by the pond. I have no quarrel with their arithmetic. I do wonder what the figures are being asked to prove.',
        '市政委员会提议把公园远端的两张长椅移到儿童游乐区，乍看之下确实务实得令人赞赏。志愿者统计发现，秋千旁的访客是池塘边的八倍。我对他们的计算毫无异议，只是想知道，人们究竟希望这些数字证明什么。',
        'on the face of it',
        '乍一看，单从表面判断',
      ],
      [
        'My father, who lives halfway up the hill beyond the pond, can still manage the walk to the shops provided he can break the journey there. He occupies a bench for perhaps three minutes in either direction. A volunteer making hourly rounds could spend a fortnight on the job without once finding him seated.',
        '我父亲住在池塘那头的半山腰。只要能在池塘边歇一歇，他现在依然能走到商店。往返途中，他每次坐在长椅上的时间也许只有三分钟。一个每小时巡视一次的志愿者，即便干上两周，也可能一次都看不到他坐在那里。',
        'break the journey',
        '在途中停下来歇一歇',
      ],
      [
        'Parents at the playground have every reason to ask for somewhere to sit. Before we meet that need at the expense of another, however, we might ask a rather different question. If a seat disappeared tomorrow, whose route through the neighbourhood would have to change? That inquiry would take longer than a head count. I suspect it would also yield a rather different map.',
        '游乐区的家长完全有理由要求有地方可坐。不过，在我们为了满足一种需求而牺牲另一种需求之前，或许可以换个问题。如果明天有张椅子消失了，谁在社区里的出行路线不得不改变？这项调查会比数人头费时。我想，它也会让我们画出一幅很不一样的地图。',
        'at the expense of',
        '以牺牲……为代价',
      ],
    ],
    questions: [
      [
        'What distinction does the writer draw in the opening paragraph?',
        [
          'Between paid research and volunteer work.',
          'Between a count and the conclusion drawn from it.',
          'Between weekday and weekend attendance.',
        ],
        1,
        0,
        'I have no quarrel with their arithmetic.',
        '作者接受人数统计本身，接着质疑的是统计结果能否证明应搬走长椅。这里的 do wonder 带有委婉的保留。',
      ],
      [
        'What would the writer’s proposed inquiry reveal that a head count might miss?',
        [
          'How much extra seating parents would like.',
          'Which paths volunteers are most likely to take.',
          'How a briefly used seat can make a whole trip possible.',
        ],
        2,
        1,
        'provided he can break the journey there.',
        'provided 引出必要条件。父亲每次只坐三分钟，长椅却决定了他能否独自走完全程。使用时间短也可能意味着高度依赖。',
      ],
    ],
  },
];

const storage = 'echo.reading.v1';
const key = (n) => 'ABC'[n];
const english = (el) => {
  el.lang = 'en';
  return el;
};

const storyId = (story) => story.day || story.level;
function dailyStory({ day, pack }, names) {
  if (!pack?.reading || pack.day !== day) return null;
  const { title, lines, question, options, answer, why } = pack.reading;
  return {
    day,
    title,
    level: pack.level,
    art: pack.scene,
    genre:
      '每日精读 · ' + day.slice(5).replace('-', '/') + ' · ' + (names[pack.provider] || pack.provider),
    paragraphs: lines,
    questions: [[question, options, answer, null, null, why]],
  };
}

export function initReading({ root, progress, daily, names = {} }) {
  let current = 2; // Keep the last built-in selection in the existing storage format.
  let selected,
    today,
    refreshQuiz,
    engaged = false;
  const results = new Map();
  const updated = new Map();
  const validAnswers = (answers, count) =>
    Array.isArray(answers) &&
    answers.length === count &&
    answers.every((n) => Number.isInteger(n) && n >= 0 && n < 3);
  function load(initial = false) {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(storage));
    } catch {
      return;
    }
    if (initial) {
      if (library[saved?.current] && Number.isInteger(saved.current)) current = saved.current;
      for (const [id, answers] of Object.entries(saved?.results || {}))
        if (/^\d{4}-\d{2}-\d{2}$/.test(id) && validAnswers(answers, 1)) results.set(id, answers);
    }
    updated.clear();
    for (const { level: id, questions } of library) {
      const answers = saved?.results?.[id];
      const time = saved?.updated?.[id];
      results.delete(id);
      if (validAnswers(answers, questions.length)) {
        results.set(id, answers);
        updated.set(id, validTimestamp(time) ? time : 0);
      } else if (answers === undefined && validTimestamp(time) && time > 0) updated.set(id, time);
    }
  }
  load(true);
  const save = (changedId) => {
    if (changedId) updated.set(changedId, Date.now());
    try {
      localStorage.setItem(
        storage,
        JSON.stringify({
          current,
          results: Object.fromEntries(results),
          updated: Object.fromEntries(updated),
        }),
      );
    } catch {
      toast('浏览器无法保存阅读进度，本次答题仍然有效。');
      return;
    }
    if (changedId) document.dispatchEvent(new Event('echo-sync-change'));
  };
  const score = (story) =>
    story.questions.filter((q, i) => results.get(storyId(story))?.[i] === q[2]).length;
  const shelf = node('aside', 'card shelf');
  const art = node('div', 'readArt');
  const menu = node('div', 'readMenu');
  const stat = node('small');
  const heading = node('div', 'between');
  heading.append(node('h1', '', '分级精读'), stat);
  const choose = node('select');
  choose.setAttribute('aria-label', '选择精读文章');
  const notice = node('p', 'readNotice');
  notice.setAttribute('role', 'status');
  const links = node('div');
  menu.append(heading, notice, choose, links);
  shelf.append(art, menu);
  const page = node('article', 'card readPage');
  root.replaceChildren(shelf, page);

  // A day change can happen in the middle of a read-aloud or an unfinished quiz.
  // Keep that article available until the reader chooses to leave it.
  for (const type of ['pointerdown', 'click', 'change', 'keydown', 'wheel'])
    root.addEventListener(
      type,
      () => {
        engaged = true;
      },
      { capture: true, passive: true },
    );
  function stories() {
    const list = [...library];
    if (selected.day && selected.day !== today?.day) list.unshift(selected);
    if (today) list.unshift(today);
    return list;
  }
  function refresh() {
    const list = stories();
    const done = list.filter((story) => results.has(storyId(story))).length;
    stat.textContent = '已完成 ' + done + ' / ' + list.length;
    links.replaceChildren();
    choose.replaceChildren();
    list.forEach((story) => {
      const id = storyId(story);
      const points = results.has(id) ? score(story) + '/' + story.questions.length : '';
      const label =
        story === today ? '今日精读' : story.name || story.day.slice(5).replace('-', '/') + ' 精读';
      const link = button(label, () => open(story), 'storyLink');
      link.setAttribute('aria-pressed', String(story === selected));
      link.prepend(node('b', '', story.level));
      link.append(node('small', '', points));
      if (story === today) {
        link.classList.add('todayRead');
        link.title = story.title;
      }
      links.append(link);
      choose.append(
        new Option([story.level, label, points].join('  '), story.day || String(library.indexOf(story))),
      );
    });
    choose.selectedIndex = list.indexOf(selected);
    choose.onchange = () => open(list[choose.selectedIndex]);
  }

  // Keep the article text on this device. Network voices are not used.
  let active;
  function stop() {
    if (!active) return;
    active.setAttribute('aria-pressed', 'false');
    active.lastChild.textContent = '朗读';
    active = null;
    stopSpeaking();
  }
  function read(text, control) {
    const same = active === control;
    stop();
    if (same) return;
    const onEnd = (error) => {
      if (active !== control) return;
      control.setAttribute('aria-pressed', 'false');
      control.lastChild.textContent = '朗读';
      active = null;
      if (error && !['canceled', 'interrupted'].includes(error))
        toast('朗读失败，请检查本机的英语语音包。');
    };
    active = control;
    control.setAttribute('aria-pressed', 'true');
    control.lastChild.textContent = '停止';
    pronounce(text, { localOnly: true, rate: 0.92, onEnd });
  }
  new MutationObserver(() => {
    if (root.hidden) stop();
  }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('pagehide', stop);

  function paragraph([text, translation, phrase, meaning], i) {
    const block = node('section', 'readBlock');
    const body = english(node('p', 'passage'));
    const zh = node('p', 'readTranslation', translation);
    zh.hidden = true;
    function toggle(label, target, css, icon) {
      target.id = 'rd-' + css + '-' + i;
      const b = button(
        label,
        () => {
          target.hidden = !target.hidden;
          b.setAttribute('aria-expanded', String(!target.hidden));
        },
        css,
        icon,
      );
      b.setAttribute('aria-controls', target.id);
      b.setAttribute('aria-expanded', 'false');
      return b;
    }
    block.append(body);
    if (phrase) {
      const note = node('div', 'wordNote');
      note.append(english(node('strong', '', phrase)), node('span', '', meaning), mark(phrase, meaning));
      note.hidden = true;
      const quoted = '“' + phrase + '”';
      const words = text.includes(quoted) ? quoted : phrase;
      const pos = text.indexOf(words);
      body.append(text.slice(0, pos), toggle(words, note, 'readWord'), text.slice(pos + words.length));
      block.append(note);
    } else body.textContent = text;
    const controls = node('div', 'readTools');
    const play = button('朗读', () => read(text, play), 'readPlay', 'sound');
    play.setAttribute('aria-pressed', 'false');
    controls.append(node('small', '', '0' + (i + 1)), play, toggle('译文', zh, 'readZh', 'translate'));
    if (!phrase) controls.append(mark(text, translation));
    block.append(zh, controls);
    block.tabIndex = -1;
    return block;
  }

  function open(story, move = true) {
    if (story === selected) return;
    stop();
    selected = story;
    engaged = move;
    if (story === today) notice.textContent = '';
    if (!story.day && move) {
      current = library.indexOf(story);
      save();
    }
    refresh();
    const id = storyId(story);
    art.innerHTML = sceneArt(story.art);
    const count = story.paragraphs
      .map((p) => p[0])
      .join(' ')
      .split(/\s+/).length;
    const intro = node('div', 'readIntro');
    const details = node('div', 'readDetails');
    details.append(node('b', '', story.level), node('span', '', story.genre + ' · ' + count + ' 词'));
    const title = english(node('h2', '', story.title));
    title.tabIndex = -1;
    const tip = story.day
      ? '先读英文，再逐句听读、查看译文或收藏到复习本。'
      : '点文中带下划线的表达，查看释义或加入复习本。';
    intro.append(details, title, node('p', '', tip));
    const blocks = story.paragraphs.map(paragraph);
    const quiz = node('form', 'readQuiz');
    page.replaceChildren(intro, ...blocks, quiz);
    if (move) {
      title.focus({ preventScroll: true });
      page.scrollIntoView({ block: 'start' });
    }

    function renderQuiz() {
      const answers = results.get(id);
      const bar = node('div', 'between');
      const status = node('span', 'readStatus');
      status.setAttribute('role', 'status');
      bar.append(node('h3', '', '阅读理解'), status);
      quiz.replaceChildren(bar);
      const check = node('button', 'primary', '核对答案');
      check.type = 'submit';
      function update() {
        const n = quiz.querySelectorAll('input:checked').length;
        status.textContent =
          (answers ? '答对 ' + score(story) : '已选 ' + n) + ' / ' + story.questions.length;
        check.disabled = n < story.questions.length;
      }
      quiz.onchange = update;
      story.questions.forEach(([prompt, options, correct, ref, quote, reason], q) => {
        const field = node('fieldset');
        if (!story.day) field.lang = 'en';
        field.append(node('legend', '', q + 1 + '. ' + prompt));
        options.forEach((text, n) => {
          const label = node('label', 'readOption');
          const radio = node('input');
          radio.type = 'radio';
          radio.value = String(n);
          radio.name = 'q' + q;
          radio.disabled = Boolean(answers);
          radio.checked = answers?.[q] === n;
          label.append(radio, node('b', '', key(n)), node('span', '', text));
          if (answers && n === correct) label.classList.add('correct');
          else if (radio.checked) label.classList.add('incorrect');
          field.append(label);
        });
        if (answers) {
          const detail = node('div', 'readEvidence');
          detail.lang = 'zh-Hans';
          detail.append(
            node('strong', '', answers[q] === correct ? '答对了' : '正确答案为 ' + key(correct)),
          );
          if (quote) detail.append(english(node('q', '', quote)));
          detail.append(node('p', '', reason));
          if (ref !== null)
            detail.append(
              button(
                '回看第 ' + (ref + 1) + ' 段',
                () => {
                  blocks[ref].focus({ preventScroll: true });
                  blocks[ref].scrollIntoView({ block: 'center' });
                },
                'link',
                'arrow',
              ),
            );
          field.append(detail);
        }
        quiz.append(field);
      });
      const footer = node('div', 'readFoot');
      if (answers) {
        footer.append(
          button(
            '重新答题',
            () => {
              results.delete(id);
              save(story.day ? null : id);
              refresh();
              renderQuiz();
              quiz.scrollIntoView({ block: 'start' });
            },
            'plain',
            'restart',
          ),
          button(
            '下一篇',
            () => {
              const list = stories();
              open(
                today && story.day && story !== today
                  ? today
                  : list[(list.indexOf(story) + 1) % list.length],
              );
            },
            'primary',
            'right',
          ),
        );
      } else footer.append(check);
      quiz.append(footer);
      update();
      quiz.onsubmit = (event) => {
        event.preventDefault();
        if (answers || check.disabled) return;
        progress.record('reading', id);
        results.set(
          id,
          [...quiz.querySelectorAll('input:checked')].map((r) => Number(r.value)),
        );
        save(story.day ? null : id);
        refresh();
        renderQuiz();
        quiz.tabIndex = -1;
        quiz.focus({ preventScroll: true });
        quiz.scrollIntoView({ block: 'start' });
      };
    }
    refreshQuiz = renderQuiz;
    renderQuiz();
  }
  function sync(state) {
    const story = dailyStory(state, names);
    if (!story) {
      const messages = { loading: '正在生成今日精读…', failed: '今日精读暂未生成，可到听力页重试。' };
      notice.textContent = messages[state.status] || '';
    }
    if (selected && today?.day === story?.day) return;
    today = story && story.day === selected?.day ? selected : story;
    if (!selected) return open(today || library[current], false);
    const finished = root.hidden && results.has(storyId(selected));
    if (today && today !== selected && (!engaged || finished)) return open(today, false);
    if (today) notice.textContent = today === selected ? '' : '今日精读已更新，可在列表中切换。';
    refresh();
  }
  sync(daily?.get() || {});
  daily?.subscribe(sync);
  document.addEventListener('echo-sync-applied', () => {
    const id = storyId(selected);
    const before = results.get(id)?.join();
    load();
    refresh();
    // Keep any in-progress answers, the article and its read-aloud controls intact.
    if (
      !selected.day &&
      before !== results.get(id)?.join() &&
      !page.querySelector('input:checked:enabled')
    )
      refreshQuiz();
  });
}
