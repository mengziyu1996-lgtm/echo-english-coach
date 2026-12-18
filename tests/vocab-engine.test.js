import test from 'node:test';
import assert from 'node:assert/strict';
import { wordBank } from '../public/word-bank.js';
import { examples } from '../public/word-examples.js';

test('Four unique decks include spoken forms, Chinese meanings and eighty paired starter examples', () => {
  assert.deepEqual(
    Object.values(wordBank).map((deck) => deck.length),
    [1000, 1500, 2000, 3500],
  );
  const words = new Set();
  for (const deck of Object.values(wordBank))
    for (const [i, [word, ipa, gloss]] of deck.entries()) {
      assert.match(word, /^[a-z]+$/);
      assert.ok(ipa.length);
      assert.match(gloss, /\p{Script=Han}/u);
      assert.ok(!words.has(word));
      words.add(word);
      if (i < 20) {
        const [en, zh] = examples[word];
        assert.ok(en.toLowerCase().includes(word));
        assert.match(zh, /\p{Script=Han}/u);
      }
    }
});
import { nextReview, queueInfo, nextCard, readProgress } from '../public/vocab-engine.js';

const deck = [['first'], ['second'], ['third'], ['fourth'], ['fifth']];
const day = '2026-12-31';
test('Forgetting requeues after three cards and persists across restarts', () => {
  const r = new Map();
  r.set('first', nextReview(null, 'again', day, 1));
  for (let i = 1; i <= 3; i++) {
    assert.equal(nextCard(deck, r, day, i), deck[i]);
    r.set(deck[i][0], nextReview(null, 'good', day, i + 1));
  }
  const loaded = readProgress({ records: [...r], sequence: 4 }, { basic: deck });
  assert.equal(nextCard(deck, loaded.records, day, 4), deck[0]);
  assert.deepEqual(queueInfo(deck, loaded.records, day), { seen: 4, due: 1, weak: 1 });
  assert.equal(nextCard(deck, loaded.records, '2027-01-01', 4), deck[0]);
});
test('Spaced practice advances, caps and resets without losing history', () => {
  const first = nextReview(null, 'good', day, 1);
  assert.equal(first.due, '2027-01-01');
  const second = nextReview(first, 'good', first.due, 2);
  assert.equal(second.due, '2027-01-04');
  assert.equal(nextReview(second, 'hard', second.due, 3).stage, 1);
  assert.equal(nextReview({ stage: 7 }, 'good', day, 4).stage, 7);
  assert.throws(() => nextReview(first, 'wrong', day, 5));
  assert.equal(nextCard([deck[0]], new Map([['first', first]]), day, 1), null);
  assert.equal(
    nextCard([deck[0]], new Map([['first', nextReview(first, 'again', day, 2)]]), day, 2),
    deck[0],
  );
});
test('Broken storage cannot load fake cards or invalid dates', () => {
  const data = readProgress(
    {
      deck: 'other',
      records: [
        [1, null],
        ['first', { stage: 5, retry: 0, due: 'broken', last: day }],
      ],
    },
    { basic: deck },
  );
  assert.equal(data.deck, 'basic');
  assert.equal(data.records.size, 0);
});
