import assert from 'node:assert/strict';
import test from 'node:test';
import { extractListenWords } from '../public/listen-lexicon.js';
import { bank } from '../public/listening-bank.js';

const extract = (...sentences) => extractListenWords(sentences.map((s) => [s, '译文']));

test('Conference chunks outrank ordinary words and keep the original playback index', () => {
  const words = extract(
    'The audience discussed the unexpected phenomenon.',
    'Could you account for the sample size?',
    'The difference was not statistically significant.',
  );
  assert.deepEqual(
    words.map((w) => [w.text, w.line]),
    [
      ['Could you', 1],
      ['account for', 1],
      ['sample size', 1],
      ['statistically significant', 2],
    ],
  );
  assert.match(words.at(-1).tip, /not/);
});

test('Match spoken variants without changing spelling or repeating a word family', () => {
  const words = extract(
    'What we’re going to do.',
    'It turns out we accounted for it.',
    'Account for it.',
  );
  assert.deepEqual(
    words.map((w) => w.text),
    ['What we’re', 'going to', 'It turns out', 'accounted for'],
  );
  assert.match(words[1].tip, /可能/);
  assert.deepEqual(
    extract('Did you?', 'As far as I know, kind of.').map((w) => w.text),
    ['Did you', 'As far as', 'know', 'kind of'],
  );
});

test('Simple endings and academic plurals resolve to the local dictionary', () => {
  const plurals = extract('Analyses, hypotheses and studies.', 'Another study.');
  assert.match(plurals.find((w) => w.text === 'Analyses').meaning, /分析/);
  assert.match(plurals.find((w) => w.text === 'hypotheses').tip, /hypothesis/);
  assert.match(plurals.find((w) => w.text === 'studies').tip, /study/);
  assert.ok(!plurals.some((w) => w.text === 'study'));
  assert.deepEqual(
    extract('Participants reported stopping.').map((w) => w.text),
    ['Participants', 'reported', 'stopping'],
  );
});

test('Phrases cannot span lines or punctuation and never match inside a longer word', () => {
  assert.deepEqual(
    extract('Did', 'you?', 'Did, you?', 'I did yours.').filter((w) => w.text.includes(' ')),
    [],
  );
  assert.deepEqual(extract('Qzx.'), []);
  assert.deepEqual(extractListenWords([['Hi.', 'Could you account for it?']]), []);
});

test('Every bundled recording has at most four exact source excerpts with listening cues', () => {
  for (const { lines } of Object.values(bank).flat()) {
    const words = extractListenWords(lines);
    assert.ok(words.length > 0 && words.length <= 4);
    for (const { line, text, meaning, tip } of words) {
      assert.ok(lines[line][0].includes(text));
      assert.match(meaning, /\p{Script=Han}/u);
      assert.match(tip, /\p{Script=Han}/u);
    }
  }
});
