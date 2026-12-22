import { compare } from './dictation.js';
import { extractListenWords } from './listen-lexicon.js';
import { wordBank } from './word-bank.js';

// A gap is always a literal excerpt of a single replayable English line.
// Rank discourse markers and meaningful chunks above isolated long words.
const phrases = new Map();
function cues(skill, rank, ...groups) {
  for (const list of groups) {
    for (const text of list.split('|')) phrases.set(text, { skill, rank });
  }
}
cues(
  'logic',
  89,
  'that said|having said that|it turns out|it turned out|in other words|on the other hand',
  'on the contrary|in contrast|by contrast|as a result|at first glance|even though|even if|given that',
  'rather than|instead of|in spite of|for this reason|which means|what we found|what gives me pause',
  'with a grain of salt|about the same|in the end|the trouble is|not necessarily',
);
cues(
  'logic',
  84,
  'however|although|nevertheless|despite|whereas|otherwise|therefore|consequently|instead|unexpectedly',
  'because|unless|initially|overall|in fact|in practice|in theory|for example|in short',
);
cues('logic', 68, 'though|finally|in contrast to|based on');
cues('logic', 46, 'but|yet|so|while|still');
cues(
  'intent',
  88,
  "i'm wondering if|i was wondering if|could you clarify|would you mind|are you saying|do you mean",
  'what do you mean|did you mean|what about|how about|my question is|fair question|let me clarify',
  "to be clear|walk you through|walk us through|go back|i'd hesitate to|i'd be wary of",
);
cues(
  'intent',
  61,
  'could you|would you|can you|could we|could i|can i|would you like',
  'did you|how did you|do you think|is it possible',
);
cues(
  'numbers',
  91,
  'twice as many|twice as much|a third|one third|two thirds|a quarter|one quarter',
  'three quarters|a half|one half|twofold|threefold|doubled|tripled',
);
cues(
  'vocabulary',
  88,
  'practice quiz|selection bias|statistically significant|sample size|control group',
  'confidence interval|effect size|side effects|correlation|caveat|limitation|confounding factor',
  'hypothesis|graph|participants|findings|data set|dataset|peer review|outcome|survey',
);
cues(
  'vocabulary',
  86,
  'running late|sales figures|soy milk|temporary hold|review slot|set aside',
  'run out of|stuck around|permanent|fall short|give up|gave up|look it up|refund|registration form',
  'escalate|demonstration|résumé|strangers|adjoining|corridor|loading bay',
);
cues(
  'detail',
  82,
  'room key|last slide|next step|main gate|turn left|turn right|after lunch|before lunch',
  'by phone|repair shop|front desk|dining room|long table|photo id|particularly well|direct bus',
  'one slide|singing group|on the record|read the list again',
);
cues(
  'detail',
  80,
  'smaller tables|barely|prices|catch up|dinner|spend|open mic|guitar|garden|noise',
  'bags|flags a risk|train|piano|early attempts|stairs|poster|lecture',
);
cues(
  'detail',
  72,
  'monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|yesterday|tonight',
  'noon|afternoon|morning|evening|later|earlier|tea|music|water|apples|station',
);
const stop = new Set(
  (
    'the some your she our their its his her this that those these what where who whose whom why which how when while with than here there all ' +
    'are was were being been can could may might must will would shall should did have has had need you they him them from for and not any out ' +
    'get got just please actually really usually often very thank thanks about only few say said once keep same thing things know well more other ' +
    'over every into first second third now then made make after before several also back everyone still something anything everything again ' +
    'quite take took until always like want wanted each one ones almost much many under another both sure rather enough able time times does doing ' +
    'through around someone anyone'
  ).split(' '),
);
const vocabulary = new Map();
Object.values(wordBank).forEach((deck, rank) => {
  for (const [word] of deck) vocabulary.set(word, rank);
});
const irregular = {
  analyses: 'analysis',
  hypotheses: 'hypothesis',
  criteria: 'criterion',
  phenomena: 'phenomenon',
  indices: 'index',
  rose: 'rise',
  risen: 'rise',
  fell: 'fall',
  fallen: 'fall',
  stuck: 'stick',
  threw: 'throw',
  gave: 'give',
  ran: 'run',
  lost: 'lose',
  left: 'leave',
  found: 'find',
};
export function reviewWords(text) {
  return [...new Set((normal(text).match(tokens) || []).map(lemma).filter(Boolean))];
}
function lemma(word) {
  if (stop.has(word) || word.length < 3 || word.includes("'")) return;
  const forms = [word];
  if (Object.hasOwn(irregular, word)) forms.push(irregular[word]);
  if (/i(es|ed)$/.test(word)) forms.push(word.slice(0, -3) + 'y');
  if (/(ch|sh|[sxz])es$/.test(word)) forms.push(word.slice(0, -2));
  if (/[^s]s$/.test(word)) forms.push(word.slice(0, -1));
  if (/(ing|ed)$/.test(word)) {
    const stem = word.replace(/(ing|ed)$/, '');
    forms.push(stem + 'e', stem);
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) forms.push(stem.slice(0, -1));
  }
  return forms.find((s) => vocabulary.has(s) && !stop.has(s));
}
const normal = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
const tokens = /[a-zA-ZÀ-ÿ]+(?:['’][a-zA-ZÀ-ÿ]+)*/gu;
const small =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const numericWords = new Set([
  ...small,
  ...tens,
  'hundred',
  'thousand',
  'million',
  'billion',
  'percent',
]);
const unit = '(?:' + small.slice(1, 10).join('|') + ')';
const below100 = '(?:(?:' + tens.join('|') + ')(?:[ -]' + unit + ')?|' + small.join('|') + ')';
const cardinal =
  '(?:(?:' + unit + '|a) hundred(?: (?:and )?' + below100 + ')?|hundred|' + below100 + ')';
const numeric = new RegExp(
  '(?<![\\w.])(?:(?:minus|negative) )?(?:[-−+]?(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.:/]\\d+)?|\\.\\d+)|' +
    cardinal +
    '(?: point(?: (?:' +
    small.slice(0, 10).join('|') +
    '))+)?)(?: (?:thousand|million|billion))?(?: ?%| per ?cent)?(?!\\w)',
  'gi',
);

function candidates(text, line, focus) {
  const result = [];
  function propose(start, answer, skill, rank) {
    const end = start + answer.length;
    if (answer.length > 60 || !answer.trim()) return;
    const words = skill === 'numbers' ? [] : reviewWords(answer);
    result.push({
      line,
      before: text.slice(0, start),
      after: text.slice(end),
      answer,
      skill,
      words,
      score: rank + (focus.includes(skill) ? 110 : 0),
    });
  }
  for (const match of text.matchAll(numeric)) {
    const answer = match[0];
    if (
      /^one$/i.test(answer) &&
      !/\bone (?:second|minute|hour|day|week|month|year|point|dollar)\b/i.test(text)
    )
      continue;
    propose(match.index, answer, 'numbers', /(%|per ?cent)$/i.test(answer) ? 93 : 85);
  }
  // Also reuse the phrase inventory from listening review. For automatic
  // lessons, everything comes from this passage, never from its translation.
  for (const { text: chunk } of extractListenWords([[text, '']])) {
    const key = normal(chunk);
    if (phrases.has(key) || !/[ -]/.test(key) || numericWords.has(key)) continue;
    if (
      [
        'going to',
        'kind of',
        "we've got",
        "i've got",
        "what we're",
        'starts at',
        'start at',
        'right by',
        'next to',
        'take a look at',
      ].includes(key)
    )
      continue;
    const start = text.indexOf(chunk);
    if (start === 0 || !/[a-z]/i.test(text[start - 1])) propose(start, chunk, 'vocabulary', 76);
  }
  const words = [...text.matchAll(tokens)];
  for (let i = 0; i < words.length; i++) {
    const start = words[i].index;
    for (let j = i; j < Math.min(i + 5, words.length); j++) {
      const part = text.slice(start, words[j].index + words[j][0].length);
      const cue = phrases.get(normal(part));
      if (
        cue &&
        !(normal(part) === 'about the same' && /^ problem/i.test(text.slice(start + part.length)))
      )
        propose(start, part, cue.skill, cue.rank);
    }
    const raw = words[i][0],
      word = normal(raw);
    if (
      word.length < 3 ||
      stop.has(word) ||
      numericWords.has(word) ||
      word.includes("'") ||
      phrases.has(word)
    )
      continue;
    const base = lemma(word);
    const rank = vocabulary.get(base) ?? 0;
    const skill = rank >= 2 || word.length >= 8 || /(?:ies|ses)$/.test(word) ? 'vocabulary' : 'detail';
    propose(start, raw, skill, 34 + Math.min(12, word.length) + rank * 3 + (base ? 3 : 0));
  }
  return result;
}

export function makeGaps(clip, focus = []) {
  if (!Array.isArray(clip?.lines)) return [];
  const options = [];
  clip.lines.forEach((pair, line) => {
    const text = Array.isArray(pair) ? pair[0] : pair;
    if (typeof text === 'string')
      options.push(...candidates(text, line, Array.isArray(focus) ? focus : []));
  });
  const picks = [],
    seen = new Set(),
    skills = new Set();
  while (picks.length < 5) {
    let best,
      score = -Infinity;
    for (const option of options) {
      if (picks.some((p) => p.line === option.line)) continue;
      const value =
        option.score - (seen.has(normal(option.answer)) ? 200 : 0) - (skills.has(option.skill) ? 8 : 0);
      if (value > score) {
        best = option;
        score = value;
      }
    }
    if (!best) break;
    seen.add(normal(best.answer));
    skills.add(best.skill);
    const { score: _, ...gap } = best;
    picks.push(gap);
  }
  return picks.sort((a, b) => a.line - b.line);
}

// Spell out digits before the app's ordinary dictation comparison. Keep
// signs, decimal places and percentages meaningful while allowing US and
// British cardinals, punctuation, hyphens and contractions.
function spell(n) {
  if (n < 20) return small[n];
  if (n < 100) return tens[Math.floor(n / 10) - 2] + (n % 10 ? ' ' + small[n % 10] : '');
  for (const [scale, name] of [
    [1e9, 'billion'],
    [1e6, 'million'],
    [1e3, 'thousand'],
    [100, 'hundred'],
  ]) {
    if (n >= scale)
      return spell(Math.floor(n / scale)) + ' ' + name + (n % scale ? ' ' + spell(n % scale) : '');
  }
}
function spoken(value) {
  return normal(value.normalize('NFKC'))
    .trim()
    .replace(/[−]/g, '-')
    .replace(/\bnegative\b|(?<!\w)-(?=\d)/g, ' minus ')
    .replace(/%|\bper cent\b/g, ' percent ')
    .replace(/(?<=\d),(?=\d{3}\b)/g, '')
    .replace(/\b(?:1\/3|a third)\b/g, 'one third')
    .replace(/\b2\/3\b/g, 'two thirds')
    .replace(/\b(?:1\/4|a quarter)\b/g, 'one quarter')
    .replace(/\b3\/4\b/g, 'three quarters')
    .replace(/\b(?:1\/2|a half)\b/g, 'one half')
    .replace(
      /\b(\d{1,2}):([0-5]\d)\b/g,
      (_, h, m) => spell(+h) + (m === '00' ? '' : (+m < 10 ? ' oh ' : ' ') + spell(+m)),
    )
    .replace(/(?<!\w)\.(?=\d)/g, '0.')
    .replace(/\b\d{1,12}(?:\.\d+)?\b/g, (n) => {
      const [whole, part] = n.split('.');
      return spell(+whole) + (part ? ' point ' + [...part].map((d) => small[+d]).join(' ') : '');
    })
    .replace(/\ba (hundred|thousand|million|billion)\b/g, 'one $1')
    .replace(/^(hundred|thousand|million|billion)\b/, 'one $1')
    .replace(/\b(hundred|thousand|million|billion) and\b/g, '$1')
    .replace(/^point /, 'zero point ');
}
export function checkGap(input, answer) {
  if (
    [input, answer].some(
      (s) => typeof s !== 'string' || s.length > 160 || !/[a-z0-9]/i.test(s.normalize('NFKC')),
    )
  )
    return false;
  return compare(spoken(answer), spoken(input)).correct;
}
