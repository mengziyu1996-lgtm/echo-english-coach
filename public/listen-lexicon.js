import { wordBank } from './word-bank.js';

// Variants share a review slot. The displayed and spoken text always comes
// from the learner's sentence, including the actual tense or contraction.
const chunks = new Map();
function add(rank, entries) {
  for (const [forms, meaning, tip] of entries) {
    const item = { key: forms.split('|')[0], rank, meaning, tip };
    for (const form of forms.split('|')) chunks.set(form, item);
  }
}
add(8, [
  ['statistically significant', '有统计学意义的', '先听 significant，再回听前面有没有 not。'],
  [
    'account for|accounts for|accounted for|accounting for',
    '解释；占（一定比例）',
    '先抓 count，再听轻读的 for 后面是比例还是现象。',
  ],
  [
    'control for|controls for|controlling for|controlled for',
    '控制某个因素的影响',
    '听清 for 后的变量，注意与 control group 区分。',
  ],
  ['sample size|sample sizes', '样本量', '两个词都有 s 音。听完 size，留意具体数字。'],
  ['control group|control groups', '对照组', '紧跟 group 的往往是这组人的处理方式或结果。'],
  ['selection bias', '选择偏差', '听清 bias 前的 selection，判断偏差来自哪里。'],
  ['confidence interval|confidence intervals', '置信区间', '留意 interval 后的两个端点以及中间的 to。'],
  ['effect size|effect sizes', '效应量', '留意 size，再听效应有多大、方向如何。'],
  ['p-value|p-values|p value|p values', 'p 值', 'p 听起来像字母 P。听数字时别漏掉 point 后的零。'],
  ['associated with', '与…有关联', '听清 with 后的因素。有关联不一定有因果关系。'],
  ['consistent with', '与…一致', '听 with 后的对照对象，常指先前的发现或解释。'],
  ['it turns out|it turned out', '结果发现，原来', '试着把 turns 或 turned 的尾音和 out 连起来听。'],
  [
    'walk you through|walk us through|walk me through',
    '带着某人逐步了解',
    '中间的代词可能很短，先抓 walk 和 through。',
  ],
  ['twice as many|twice as much', '数量是…的两倍', '先听倍数 twice，再听 many 或 much 后比的是什么。'],
  ['about the same', '大致相同', 'the 可能很轻。听清 about，比较的是近似值。'],
  ['about the same problem', '关于同一个问题', '连着听 same problem，这里的 about 表示关于。'],
  [
    "i'm wondering if|i was wondering if",
    '我想问问是否…',
    'if 可能很短，它后面才是提问者想确认的内容。',
  ],
  ['set aside', '留出，拨出；暂时搁置', '试着把 set 的尾音和 aside 的开头连起来听。'],
  ['in all', '总计，一共', 'in 和 all 可以连着读，回听相邻的数量。'],
  ['with a grain of salt', '持保留态度，不全信', '先抓 grain 和 salt，中间的 of 可能很轻。'],
  ['follow-up|follow-ups', '跟进，后续研究', '听 follow 之后短促的 up，找出后续发生的事。'],
  ['stuck around|stick around', '继续留下，没离开', '留意 around，听清是谁留下来了。'],
  ['take a look at', '看一下…', '中间的 a 和末尾的 at 可能很轻，先听 take 和 look。'],
]);
add(7, [
  ['did you', '你…了吗', '语速快时，did 的尾音和 you 的开头可能合成 /dʒ/。'],
  ['would you like', '你想要…吗', '先辨认 like，再听后面是物品还是一个提议。'],
  ["i've got|we've got", '我有／我们有', '留意 got 前面很轻的 v 音，它来自 have。'],
  ['could i|can i', '我可以…吗', '试着把前一个词的尾音和 I 连起来听。'],
  ['could you|would you', '能否请你…', '两个词交界处可能听起来像 /dʒ/。听后面的动词确认请求。'],
  ["what we're", '我们所…的事情', 'we’re 是 we are 的缩写。跟住后面的动词。'],
  ["i'd like to|we'd like to", '我／我们想…', '留意 like 前短促的 d 音，to 后接想做的事。'],
  ['going to', '打算，即将；前往', '后接动词时，快读可能接近 gonna。听清后面的动作。'],
  ['kind of', '有点；一种', 'of 可能读得很轻。接形容词时常表示程度。'],
  ['as far as', '就…而言；远到…', '两边的 as 可能很轻，先听中间的 far。'],
  ['in terms of', '就…方面而言', '找出 terms 后的名词，判断话题转向了哪个方面。'],
  ['in other words', '换句话说', '如果上一句没听懂，抓住 words 后的重新表述。'],
  ['on average', '平均而言', 'on 的尾音可以和 average 的开头连起来听。'],
  ['at least', '至少，起码', '注意 least 里的长元音，后面可能会限定结论的范围。'],
  ['at first glance', '乍一看', '留意 glance 后的初步判断，后面可能有转折。'],
  ['a bit of a stretch', '有些牵强', '先听 bit 和 stretch，中间的 of a 可能很短。'],
  ['on the record', '正式记录在案', 'record 在这里是名词，重音在前。'],
  ['running late', '晚点，赶不上原定时间', '听清 late，再判断是不是要改变原来的安排。'],
  ['sales figures', '销售数据', '注意 figures 开头的重音，听清说的是哪类数据。'],
  ['how about', '…怎么样', '留意 how 和 about 的衔接，后面常跟一个提议。'],
  ['next to', '紧挨着', '两个 t 音可能连成一个，听清之后的地点。'],
  ['look it up', '查一下', '试着把 look 的 k 和 it 连起来听，再找 up。'],
  ['review slot', '审核时段', '留意 slot 的开头，前面的 review 说明这段时间的用途。'],
  ['major account', '重要客户；主要账户', '先听清 account 的重音，再回听前面的修饰词。'],
  ['temporary hold', '临时冻结，暂时保留', '留意 hold，接着听金额或解除时间。'],
  ['give you a refund', '给你退款', 'you 和 a 可能很短，留意 refund 开头的重音。'],
  ['based on', '根据，基于', '注意 based 的尾音和 on 的衔接，听依据来自哪里。'],
  ['run out of|ran out of', '用完，耗尽', '把 out 和 of 连起来听，再找出用完的东西。'],
  ['right by', '紧挨着，就在旁边', 'by 后的地点是定位线索，right 在这里加强语气。'],
  ['starts at|start at', '在…开始', 'at 可能很轻，紧跟着听开始时间或起点。'],
  ["should've", '本应该…', '这是 should have 的缩写。留意词尾很轻的 v 音。'],
]);
add(6, [
  ['caveat|caveats', '需要留意的限制或提醒', '留意开头的重音，接下来常会说明结论的适用范围。'],
  ['bias|biases', '偏差，偏见', '先听 bias，再回听它前面有没有说明偏差的类型。'],
  ['presentation|presentations', '报告，演示', '抓住重读的 ta，再听词尾的 tion。'],
  ['poster|posters', '海报，学术墙报', '注意开头的重音，词尾可能很轻。'],
  ['slide|slides', '幻灯片；滑动', '听清开头连在一起的 s 和 l，留意相邻的页码。'],
  ['graph|graphs', '图表，曲线图', '留意词尾的 f 音，再听发言人指出的变化。'],
  ['variable|variables', '变量，可变因素', '听清开头的重音，再回听是哪种变量。'],
  ['variance|variances', '方差；差异', '留意词尾的 s 音，与 variable 的结尾区分。'],
  ['dataset|datasets|data set|data sets', '数据集', '先听 data，再听后面的 set，留意是否有复数尾音。'],
  ['twofold', '两倍的；两方面的', '先听 two，再听 fold，结合后面的名词理解。'],
  ['program|programs', '日程，项目；程序', '重音在开头。结合前后出现的场合选择词义。'],
  ['sample|samples', '样本，样品；抽样', '留意词尾是否有复数的 s 音。'],
  ['trial|trials', '试验，试行；审判', '注重开头 tr 的连音，听清试验的对象。'],
  ['submit|submits|submitted|submitting', '提交；服从', '重音在 mit，开头的音节可能很轻。'],
  ['lift', '电梯；举起', '注意词尾相邻的 f 和 t 两个音。'],
]);

const dictionary = new Map();
Object.values(wordBank).forEach((deck, rank) => {
  for (const [key, , meaning] of deck) dictionary.set(key, { key, meaning, rank });
});
const irregular = new Map([
  ['analyses', 'analysis'],
  ['hypotheses', 'hypothesis'],
  ['phenomena', 'phenomenon'],
  ['criteria', 'criterion'],
  ['indices', 'index'],
]);
const skip = new Set(
  'about across after again also other should could would these those there their while where which before because almost really might every still being have from some more much just that when they them this with will your what into were been does than used'.split(
    ' ',
  ),
);
function lookup(word) {
  if (skip.has(word) || word.length < 4) return;
  const forms = [word, irregular.get(word)];
  if (/i(es|ed)$/.test(word)) forms.push(word.slice(0, -3) + 'y');
  if (/(ch|sh|[sxz])es$/.test(word)) forms.push(word.slice(0, -2));
  if (/[^s]s$/.test(word)) forms.push(word.slice(0, -1));
  if (/(ing|ed)$/.test(word)) {
    const stem = word.replace(/(ing|ed)$/, '');
    forms.push(stem, stem + 'e');
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) forms.push(stem.slice(0, -1));
  }
  for (const form of forms) {
    const item = dictionary.get(form);
    if (item && form.length >= 4 && !skip.has(form)) return item;
  }
}
function cue(word, key, previous) {
  if (word !== key) {
    if (word.endsWith('ed')) return '对照原形 ' + key + '，留意过去式或分词的尾音。';
    if (word.endsWith('ing')) return '对照原形 ' + key + '，听词尾的鼻音。';
    if (irregular.has(word)) return '单数是 ' + key + '，比较两种形式的词尾。';
    return '对照原形 ' + key + '，听清词尾的变化。';
  }
  if (word.endsWith('tion')) return '先找 tion 前的重读音节，再听较轻的词尾。';
  if (previous) return '回听原句，试着在 “' + previous + '” 之后辨出这个词。';
  return '先听单词的重音，再听句首同一个词的节奏。';
}

export function extractListenWords(lines) {
  const candidates = [];
  const seen = new Set();
  lines.forEach(([en], line) => {
    const words = [...en.matchAll(/[a-z]+(?:['’][a-z]+)*/gi)];
    for (let i = 0; i < words.length; i++) {
      const start = words[i].index;
      let item, text, word;
      // Match the longest phrase without crossing punctuation or sentence boundaries.
      for (let j = Math.min(i + 4, words.length - 1); j >= i; j--) {
        text = en.slice(start, words[j].index + words[j][0].length);
        word = text.toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ');
        item = chunks.get(word);
        if (item) {
          i = j;
          break;
        }
      }
      item ||= lookup(word);
      if (!item || seen.has(item.key)) continue;
      seen.add(item.key);
      const tip = item.tip || cue(word, item.key, words[i - 1]?.[0]);
      candidates.push({ line, text, meaning: item.meaning, tip, rank: item.rank, start });
    }
  });
  return candidates
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 4)
    .sort((a, b) => a.line - b.line || a.start - b.start)
    .map(({ line, text, meaning, tip }) => ({ line, text, meaning, tip }));
}
