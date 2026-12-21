import { node, button } from './ui.js';
import { intervals, reviewSeries } from './vocab-engine.js';
import { showWordSchedule } from './word-schedule.js';

const shortDate = (day) => Number(day.slice(5, 7)) + '/' + Number(day.slice(8));
const humanDate = (day, today) => (day === today ? '今天' : shortDate(day));
const rate = ({ count, good }) => (count ? Math.round((100 * good) / count) : null);
const ratings = { good: '记住了', hard: '模糊', again: '忘了' };

function toggle(label, items, value, change) {
  const group = node('div', 'curveSwitch');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const [id, name] of items) {
    const choice = button(
      name,
      () => {
        if (id !== value) change(id);
      },
      'curveOption',
    );
    choice.dataset.curve = id;
    choice.setAttribute('aria-pressed', String(id === value));
    group.append(choice);
  }
  return group;
}

function scaleTop(max) {
  if (max <= 4) return Math.max(1, max);
  const step = 10 ** Math.floor(Math.log10(max / 4));
  return 4 * step * Math.ceil(max / (4 * step));
}

// Draw the data without interpolating missing recall days or inventing scores.
function drawChart(rows, past, today, select) {
  const box = node('div', 'curveChart');
  const plot = node('div', 'curvePlot');
  const values = rows.map((r) => (past ? rate(r) : r.count));
  const top = past ? 100 : scaleTop(Math.max(...values));
  const divisions = Math.min(4, top);
  const suffix = past ? '%' : '';
  for (let i = 0; i <= divisions; i++) {
    const line = node('div', 'curveTick');
    line.style.bottom = (i * 100) / divisions + '%';
    line.append(node('span', '', String((i * top) / divisions) + suffix));
    plot.append(line);
  }
  const x = (i) => ((i + 0.5) * 600) / values.length;
  const y = (v) => 150 - (150 * v) / top;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 600 150');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = (d, css) => {
    const p = document.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', css);
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(p);
  };
  let d = '';
  values.forEach((v, i) => {
    if (v !== null) d += (i && values[i - 1] !== null ? 'L' : 'M') + x(i) + ' ' + y(v) + ' ';
  });
  if (!past) path(d + 'L' + x(values.length - 1) + ' 150 L' + x(0) + ' 150 Z', 'curveFill');
  if (d) path(d, 'curveLine');
  const targets = node('div', 'curveTargets');
  const compact = rows.length > 7;
  if (compact) box.classList.add('curveDense');
  const points = rows.map(({ day }, i) => {
    const value = values[i];
    const target = button('', () => pick(i), 'curvePoint');
    target.dataset.day = day;
    const name =
      day +
      ' · ' +
      (value === null ? '无到期复习记录' : past ? '记住率 ' + value + '%' : '待复习 ' + value + ' 词');
    target.setAttribute('aria-label', name);
    target.title = name;
    if (value !== null) {
      const point = node('span', 'curveDot');
      point.style.bottom = (value / top) * 100 + '%';
      if (!compact) point.append(node('b', '', String(value) + suffix));
      target.append(point);
    }
    if (!compact || [0, 7, 14, 21, rows.length - 1].includes(i)) {
      const stamp = node('small', '', humanDate(day, today));
      target.append(stamp);
    }
    target.onkeydown = (e) => {
      const index = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: rows.length - 1 }[e.key];
      if (index === undefined) return;
      e.preventDefault();
      const next = Math.max(0, Math.min(rows.length - 1, index));
      pick(next);
      points[next].focus({ preventScroll: true });
    };
    targets.append(target);
    return target;
  });
  function pick(i) {
    points.forEach((p, index) => {
      p.tabIndex = i === index ? 0 : -1;
      p.setAttribute('aria-pressed', String(i === index));
    });
    select(rows[i]);
  }
  plot.append(svg, targets);
  box.append(plot);
  return { box, pick };
}

export function drawReviewCurve({
  body,
  foot,
  deck,
  title,
  records,
  today,
  view,
  onStart,
  onLearn,
  remaining,
}) {
  const { days, past } = view;
  const { upcoming, past: previous, overdue, later } = reviewSeries(deck, records, today, days);
  const due = upcoming[0].count;
  const rows = past ? previous : upcoming;
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const good = previous.reduce((sum, r) => sum + r.good, 0);
  const panel = node('section', 'curvePanel');
  const heading = node('div', 'between curveHeading');
  const change = (key, value) => {
    view[key] = value;
    view.day = null;
    drawReviewCurve({ body, foot, deck, title, records, today, view, onStart, onLearn, remaining });
    const current = body.querySelector('[data-curve="' + value + '"]');
    current?.focus({ preventScroll: true });
  };
  heading.append(
    toggle(
      '曲线类型',
      [
        [false, '复习安排'],
        [true, '记住率'],
      ],
      past,
      (v) => change('past', v),
    ),
    toggle(
      '天数',
      [
        [7, '7 天'],
        [30, '30 天'],
      ],
      days,
      (n) => change('days', n),
    ),
  );
  const stats = node('div', 'curveStats');
  const stat = node('h2');
  stat.append(
    node('span', '', past ? '近 ' + days + ' 天记住率' : '未来 ' + days + ' 天待复习'),
    node('strong', '', past ? (total ? rate({ count: total, good }) + '%' : '—') : String(total)),
  );
  if (!past) stat.append('词');
  const caption = past
    ? total
      ? '首轮记住 ' + good + ' / ' + total + ' 词次'
      : '从第一次到期复习开始记录'
    : later
      ? '另有 ' + later + ' 词在此之后到期'
      : '含今天，每词只计下次复习';
  stats.append(stat, node('span', '', title + ' · ' + caption));
  panel.append(heading, stats);
  if (total) {
    const detail = node('section', 'curveInspect');
    const dayTitle = node('div', 'curveDay');
    dayTitle.setAttribute('role', 'status');
    const preview = node('div', 'curveChips');
    detail.append(dayTitle, preview);
    function select(row) {
      view.day = row.day;
      const label = humanDate(row.day, today);
      const value = past
        ? row.count
          ? '记住 ' + row.good + ' / ' + row.count + ' 词'
          : '没有到期复习记录'
        : row.count
          ? '待复习 ' + row.count + ' 词'
          : '没有安排复习';
      dayTitle.replaceChildren(node('b', '', label), node('span', '', value));
      if (past && row.count) dayTitle.append(node('b', '', rate(row) + '%'));
      if (!past && row.day === today && overdue)
        dayTitle.append(node('small', '', '含逾期 ' + overdue + ' 词'));
      const entries = [];
      if (row.count)
        for (const item of deck) {
          const record = records.get(item[0]);
          if (!record) continue;
          const result = past ? record.history?.find(([day]) => day === row.day)?.[1] : null;
          if (past ? !!result : row.day === today ? record.due <= today : record.due === row.day)
            entries.push({ item, record, result });
        }
      let page = 0;
      const drawPage = () => {
        preview.replaceChildren();
        const size = 4;
        const start = page * size;
        for (const { item, record, result } of entries.slice(start, start + size)) {
          const w = button(item[0], () => showWordSchedule(item, record, today), 'curveWord');
          w.title = '查看 ' + item[0] + ' 的复习详情';
          if (result) w.append(node('small', '', ratings[result]));
          preview.append(w);
        }
        if (entries.length > size) {
          const controls = node('div', 'curvePages');
          const prev = button(
            '上一页',
            () => {
              page--;
              drawPage();
            },
            'icon',
            'prev',
            true,
          );
          prev.disabled = !page;
          const next = button(
            '下一页',
            () => {
              page++;
              drawPage();
            },
            'icon',
            'next',
            true,
          );
          next.disabled = start + size >= entries.length;
          controls.append(
            prev,
            node('small', '', page + 1 + ' / ' + Math.ceil(entries.length / size)),
            next,
          );
          preview.append(controls);
        }
        if (!entries.length)
          preview.append(node('span', 'curveHint', '点选曲线上的其他日期，查看当天的单词。'));
      };
      drawPage();
    }
    const chart = drawChart(rows, past, today, select);
    let index = rows.findIndex((r) => r.day === view.day);
    if (index < 0) index = past ? rows.findLastIndex((r) => r.count) : rows.findIndex((r) => r.count);
    chart.pick(index);
    panel.append(chart.box, detail);
  } else {
    const empty = node('section', 'curveEmpty');
    const title = past ? '还没有到期复习记录' : later ? '这段时间暂无到期词' : '从第一个词开始';
    empty.append(
      node('h3', '', title),
      node(
        'p',
        '',
        past
          ? '复习到期词并评分后，这里会显示每天首次回忆的表现。'
          : later
            ? '切换时间范围或查看单词的复习详情，了解下一次复习时间。'
            : '给单词评分后，这里会按日期画出复习曲线。',
      ),
    );
    const steps = node('div', 'curveSteps');
    for (const n of intervals) steps.append(node('b', '', String(n)));
    empty.append(steps, node('small', '', '连续选择「记住了」时，每轮间隔的天数'));
    panel.append(empty);
  }
  const note = past
    ? '只统计当天到期词的第一次评分。「记住了」计为记住，未复习的日期留空。'
    : '忘了的词稍后再练，模糊的词明天复习。点单词查看复习间隔。';
  panel.append(node('p', 'curveHint', note));
  body.replaceChildren(panel);
  const status = node('div', 'curveSummary');
  status.append(node('strong', '', due ? '今天还要复习 ' + due + ' 词' : '今天没有待复习的词'));
  const action = button(
    due ? (remaining === 0 ? '额外复习本书' : '复习本书到期词') : '继续背词',
    due ? onStart : onLearn,
    'primary',
    'right',
  );
  action.id = 'curveStart';
  foot.replaceChildren(status, action);
}
