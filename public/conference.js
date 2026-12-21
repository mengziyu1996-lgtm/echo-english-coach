import { localDay } from './days.js';

const tasks = [
  ['报告主旨', 'a presenter explaining what the project set out to find and one surprising finding'],
  [
    '现场追问',
    'a listener briefly summarizing a result and asking a pointed follow-up about how it was measured',
  ],
  ['图表解读', 'a presenter walking through a graph where the overall trend hides a different subgroup'],
  ['海报交流', 'a researcher at a poster explaining why they changed their approach'],
  ['研究局限', 'a speaker qualifying an encouraging result and explaining what cannot yet be concluded'],
  ['答疑澄清', 'a speaker correcting a misunderstanding raised during the question period'],
  ['主持串场', 'a chair connecting two talks before asking the panel to resolve a disagreement'],
  ['下一步计划', 'a researcher outlining an open question and a practical next step'],
];
const topics = [
  'transit and commuting',
  'urban heat',
  'water quality',
  'classroom learning',
  'renewable energy',
  'seasonal rainfall',
  'access to public services',
  'housing costs',
  'wildlife monitoring',
  'open science',
  'language learning',
  'recycling',
  'online collaboration',
];
const goals = {
  A1: 'Two or three simple short sentences. Use an everyday word and test a concrete detail.',
  A2: 'Three short sentences. Explain one new term in plain words and test a change or reason.',
  B1: 'Four linked sentences. Include a common academic phrase and an everyday paraphrase. Test the main point or actual intent.',
  B2: 'Five sentences. Include a natural hesitation, a contrast and one limitation. Test an inference, not word matching.',
  C1: 'Five dense but speakable sentences. Include a qualification or self-correction. Test exactly what follows from the evidence.',
};
const index = (day) => Math.abs(Date.parse(day + 'T00:00:00Z') / 86400000);
export const focusFor = (day = localDay()) => tasks[index(day) % tasks.length][0];
export function conferenceBrief(day = localDay(), level = 'B1') {
  const n = index(day);
  return [
    'US academic conference listening exercise. Daily seed ' +
      day +
      '. Topic: ' +
      topics[n % topics.length] +
      '.',
    'Write a fictional excerpt from ' +
      tasks[n % tasks.length][1] +
      '. One voice, natural spoken American English with contractions. Keep the point of view consistent. If an audience member paraphrases a finding, refer to the presenter as you.',
    goals[level],
    'Center the exercise on how the ideas connect. Contrast a claim with a qualification, link a question to its answer, or connect a method to a result. Use natural signposts like it turns out, that said, what we found, or in other words. Keep each sentence under 160 characters.',
    'Use realistic, cautious interpretations throughout. Do not infer causation or generalize beyond the observations.',
    'In the Chinese explanation, quote and gloss a short key English phrase that helps identify the answer.',
  ].join(' ');
}
export function conferenceLive(level) {
  return [
    'Give me a listening exercise at CEFR ' +
      level +
      ' in American English. Topic: Academic conference.',
    conferenceBrief(undefined, level),
    'Speak the passage first at a natural pace, without hints. Ask me for the main point in English, then wait. Accept Chinese or English.',
    'On request repeat verbatim more slowly. After my answer, replay the two connected sentences that carry the argument. Ask which part changes or supports the previous idea. Wait, then explain the signpost and two useful terms in Chinese. Finish with a realistic audience question about the method or conclusion.',
  ].join(' ');
}

export const outlines = {
  A1: [
    ['时间', '首场报告九点开始'],
    ['原安排', '日程标了五号会议室'],
    ['地点变更', '改去电梯旁的二号会议室'],
  ],
  A2: [
    ['邀请', '作者愿意讲解海报'],
    ['时间冲突', '参会者很快要去听报告'],
    ['另约时间', '提议午饭后再回来'],
    ['确认', '作者下午三点前都在'],
  ],
  B1: [
    ['引入图表', '看左边的图'],
    ['实验组', '学完词表后做测验'],
    ['对照组', '另一组重读词表'],
    ['短期结果', '当天下午两组成绩相近'],
    ['转折', '一周后测验组记住的词数是两倍'],
  ],
  B2: [
    ['定位问题', '请报告人往回翻一页'],
    ['提出质疑', '测验组是否有更多学习时间'],
    ['承认遗漏', '报告人说之前应该讲清楚'],
    ['澄清条件', '两组总时长都是十分钟'],
    ['解释细节', '五分钟测验已包括在总时长里'],
  ],
  C1: [
    ['提出局限', '提醒听众注意一个问题'],
    ['样本流失', '追踪时重读组少了近三分之一'],
    ['关键差异', '没回来的人首测成绩特别好'],
    ['替代解释', '差距可能源于哪些人留了下来'],
    ['谨慎结论', '应谨慎看待两倍的差距'],
  ],
};
export function logicPoints(clip) {
  const pairs = clip.provider ? clip.outline : outlines[clip.level];
  if (
    Array.isArray(pairs) &&
    pairs.length === clip.lines.length &&
    pairs.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        row.every((s) => typeof s === 'string' && s.trim() && s.length <= 64),
    ) &&
    new Set(pairs.map((row) => row[1])).size === pairs.length
  )
    return pairs;
  return clip.lines.map(([en, zh]) => {
    const role =
      [
        [/\b(but|however|though|yet|that said|instead)\b/i, '转折'],
        [/\b(so|therefore|as a result)\b/i, '结果'],
        [/\b(because|due to)\b/i, '原因'],
        [/\b(for example|for instance)\b/i, '举例'],
        [/\b(in other words|that is)\b/i, '换言之'],
        [/\?$/, '提问'],
      ].find(([re]) => re.test(en))?.[1] || '';
    return [role, zh];
  });
}
export function scrambled(size, random = Math.random) {
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (size > 1 && order.every((id, i) => id === i)) order.push(order.shift());
  return order;
}
