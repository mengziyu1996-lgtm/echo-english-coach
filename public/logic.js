import { node, button } from './ui.js';
import { logicPoints, scrambled } from './conference.js';

export function drawLogic({ area, clip, attempt, play, link, record, redraw, quiz, retell }) {
  const points = logicPoints(clip);
  const work = (attempt.logic ||= { order: scrambled(points.length), picks: [], done: false });
  const { picks, order } = work;
  const reset = () => {
    delete attempt.logic;
    redraw();
  };
  const heading = node('div', 'between helpLine');
  const status = node('span');
  status.setAttribute('role', 'status');
  area.append(heading);
  if (!attempt.complete && !work.done && !work.started) {
    heading.append(node('span', '', '第一遍听大意，先别看原文'));
    const intro = node('div', 'logicIntro');
    const title = node('h2', 'question', '这段话是怎么一步步展开的？');
    const guide = node('div', 'logicGuide');
    const steps = clip.lines.some(([en]) => en.endsWith('?'))
      ? ['讨论什么', '哪里有疑问', '想确认什么']
      : ['在说什么', '依据是什么', '最后怎么说'];
    steps.forEach((step, i) => {
      if (i) guide.append(node('span', '', '→'));
      guide.append(node('strong', '', step));
    });
    const actions = node('div', 'between');
    const next = button(
      '开始排序',
      () => {
        work.started = true;
        redraw();
      },
      'link',
      'right',
    );
    next.id = 'logicBegin';
    next.disabled = !attempt.heard;
    actions.append(button('听完整段', play, 'primary', 'headphones'), next);
    intro.append(
      title,
      guide,
      node('p', '', '听完后，按讲者的思路排列要点。遇到转折，留意后半句改变了什么。'),
      actions,
    );
    area.append(intro);
    return;
  }
  if (!work.done) {
    heading.append(node('span', '', '按听到的顺序依次点选，再点一次可撤回'), status);
    area.append(node('h2', 'question', '把要点串起来'));
    const list = node('div', 'logicList');
    const buttons = order.map((id) => {
      const b = button(
        '',
        () => {
          const n = picks.indexOf(id);
          if (n < 0) picks.push(id);
          else picks.splice(n, 1);
          update();
        },
        'logicPick',
      );
      b.append(node('b'), node('span', '', points[id][1]));
      list.append(b);
      return b;
    });
    const actions = node('div', 'between logicActions');
    const check = button(
      '核对思路',
      () => {
        if (picks.length !== points.length) return;
        work.done = true;
        record();
        redraw();
      },
      'primary',
      'check',
    );
    check.id = 'logicCheck';
    actions.append(
      button(
        '重新排序',
        () => {
          picks.length = 0;
          update();
        },
        'link',
        'restart',
      ),
      check,
    );
    function update() {
      status.textContent = picks.length + ' / ' + points.length;
      check.disabled = picks.length !== points.length;
      buttons.forEach((b, i) => {
        const n = picks.indexOf(order[i]);
        b.setAttribute('aria-pressed', String(n >= 0));
        b.firstChild.textContent = n < 0 ? '·' : String(n + 1);
      });
    }
    area.append(list, actions);
    update();
    return;
  }
  const first = picks.findIndex((id, i) => id !== i);
  const wrong = first >= 0;
  heading.append(
    node('span', '', wrong ? '对照你的顺序，连听错位的两句' : '顺序全对，再听一遍它们是怎么连起来的'),
  );
  area.append(
    node('h2', 'question', wrong ? '从第 ' + (first + 1) + ' 步开始听' : '你跟上了讲者的思路'),
  );
  const list = node('ol', 'logicPath');
  points.forEach(([role, point], i) => {
    const row = node('li', picks[i] === i ? '' : 'logicMiss');
    const text = node('div');
    const head = node('div', 'logicPoint');
    if (role) head.append(node('strong', '', role));
    head.append(node('span', '', point));
    const en = node('p', '', clip.lines[i][0]);
    en.lang = 'en';
    text.append(head, en);
    if (picks[i] !== i) text.append(node('small', '', '你排在第 ' + (picks.indexOf(i) + 1) + ' 步'));
    const replay = button(i ? '连听 ' + i + '–' + (i + 1) : '听首句', () => link(i), 'link', 'sound');
    replay.title = i ? '连听前一句和这一句' : '听开头';
    row.append(node('b', '', String(i + 1)), text, replay);
    list.append(row);
  });
  const actions = node('div', 'between logicActions');
  actions.append(
    button('再排一次', reset, 'link', 'restart'),
    button('复述要点', retell, 'link', 'wave'),
    button('做理解题', quiz, 'primary', 'right'),
  );
  area.append(list, actions);
}
