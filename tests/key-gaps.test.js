import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGaps, checkGap } from '../public/key-gaps.js';
import { bank } from '../public/listening-bank.js';
import { wordBank } from '../public/word-bank.js';

const vocabulary = new Set(
  Object.values(wordBank)
    .flat()
    .map(([word]) => word),
);
const clip = (...lines) => ({ provider: 'ollama', lines: lines.map((en) => [en, '中文译文']) });

test('Built-in recordings yield ordered, playable keyword gaps and only real vocabulary IDs', () => {
  for (const passage of Object.values(bank).flat()) {
    const gaps = makeGaps(passage);
    assert.ok(gaps.length >= 2 && gaps.length <= 5);
    assert.deepEqual(makeGaps(passage), gaps);
    let previous = -1;
    for (const { line, before, answer, after, skill, words } of gaps) {
      assert.ok(line > previous);
      previous = line;
      assert.equal(before + answer + after, passage.lines[line][0]);
      assert.ok(checkGap(answer.toUpperCase(), answer), answer);
      assert.ok(['logic', 'numbers', 'intent', 'detail', 'vocabulary'].includes(skill));
      assert.ok(words.every((word) => vocabulary.has(word)));
      assert.equal(new Set(words).size, words.length);
      assert.doesNotMatch(
        answer,
        /^(?:is|to|we|up|it|at|the|any|with|her|of|was|by|one|all|their|in)$/i,
      );
    }
  }
});

test('Conference tasks cover results, comparisons, audience intent and caveats', () => {
  const [, , talk, qa, limits] = bank.conference;
  const gaps = makeGaps(talk);
  assert.deepEqual(gaps[0].words, ['graph']);
  assert.deepEqual(gaps[1].words, ['practice', 'quiz']);
  assert.equal(gaps[3].answer, 'about the same');
  assert.equal(gaps[4].answer, 'twice as many');
  assert.ok(makeGaps(qa).some((gap) => gap.skill === 'intent' && gap.answer === "I'm wondering if"));
  assert.ok(makeGaps(limits).some((gap) => gap.answer === 'with a grain of salt'));
  assert.equal(makeGaps(talk, ['logic']).at(-1).answer, 'though');
});

test('Skill focus can change the target without changing the recording or its punctuation', () => {
  const sample = clip(
    'However, the control group scored 20.5% higher.',
    'Could you clarify the sample size?',
  );
  const expected = structuredClone(sample);
  const general = makeGaps(sample);
  assert.equal(general[0].answer, '20.5%');
  assert.equal(general[0].skill, 'numbers');
  assert.equal(makeGaps(sample, ['logic'])[0].answer, 'However');
  assert.equal(makeGaps(sample, ['intent'])[1].answer, 'Could you clarify');
  assert.deepEqual(
    makeGaps(sample, ['vocabulary']).map((g) => g.answer),
    ['control group', 'sample size'],
  );
  assert.deepEqual(sample, expected);
});

test('Daily lessons keep verb endings and plurals in the exercise but review the dictionary forms', () => {
  const gaps = makeGaps(clip('Participants.', 'Studies.', 'Controlled.', 'Hypotheses.', 'Variables.'));
  assert.deepEqual(
    gaps.map((g) => g.words),
    [['participant'], ['study'], ['control'], ['hypothesis'], ['variable']],
  );
  assert.equal(gaps[2].answer, 'Controlled');
  assert.equal(checkGap('control', gaps[2].answer), false);
});

test('No fabricated answers, no translated targets, and no more than five gaps per lesson', () => {
  assert.deepEqual(
    makeGaps({ lines: [['It is.', '20 percent of the sample size'], ['', 'However'], null] }),
    [],
  );
  assert.deepEqual(makeGaps(null), []);
  const gaps = makeGaps(
    clip(
      'Do you know?',
      'Who brought the apples?',
      'The train left.',
      'Noise.',
      'Tea!',
      'Seven.',
      'That said, the result was surprising.',
    ),
    ['logic'],
  );
  assert.equal(gaps.length, 5);
  assert.equal(gaps.at(-1).line, 6);
  assert.equal(gaps.at(-1).answer, 'That said');
  assert.equal(
    makeGaps(clip('In other, words.')).some((g) => g.answer === 'In other words'),
    false,
  );
});

test('Short answers accept punctuation, accents, spoken forms and contractions', () => {
  for (const [input, answer] of [
    ['  IN  other   words! ', 'In other words'],
    ['resume', 'résumé'],
    ['I am wondering if', 'I’m wondering if'],
    ['follow up', 'follow-up'],
    ['nine', '9'],
    ['thirty five', 'thirty-five'],
    ['８５％', 'eighty-five percent'],
    ['one thousand two hundred and fifty', '1,250'],
    ['hundred', '100'],
    ['minus four point zero two per cent', '−4.02%'],
    ['.05', 'point zero five'],
    ['three fifteen', '3:15'],
    ['1/3', 'a third'],
    ['2/3', 'two thirds'],
    ['3/4', 'three quarters'],
  ]) {
    assert.ok(checkGap(input, answer), input);
    assert.ok(checkGap(answer, input), answer);
  }
});

test('A wrong value, polarity, word ending or missing content still fails', () => {
  for (const [input, answer] of [
    ['fifteen', 'fifty'],
    ['-2', '2'],
    ['0.5', '0.05'],
    ['2.5%', '25%'],
    ['12', '12%'],
    ['same', 'about the same'],
    ['group', 'groups'],
    ['significant', 'not significant'],
    ['', ''],
    ['!!!', '?'],
    ['A'.repeat(1000), 'A'],
    [null, 'one'],
  ])
    assert.equal(checkGap(input, answer), false);
});
