// Compare spoken words locally. Ignore punctuation, case, common contractions
// and numeric spellings. Keep the alignment so missing words stay in context.
const expansions = {
  "it's": 'it is',
  "here's": 'here is',
  "there's": 'there is',
  "she's": 'she is',
  "he's": 'he is',
  "that's": 'that is',
  "what's": 'what is',
  "where's": 'where is',
  "let's": 'let us',
  "i'm": 'i am',
  "we're": 'we are',
  "you're": 'you are',
  "they're": 'they are',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',
  "couldn't": 'could not',
  "shouldn't": 'should not',
  "wouldn't": 'would not',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "won't": 'will not',
  "can't": 'cannot',
  "hasn't": 'has not',
  "haven't": 'have not',
  "hadn't": 'had not',
};
function numberWords(s) {
  const ones =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
      ' ',
    );
  const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const n = Number(s);
  return n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
}
function words(s) {
  const tokens =
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[’‘]/g, "'")
      .replace(/\b\d{1,2}\b/g, numberWords)
      .replace(/\bcan\s+not\b/g, 'cannot')
      .match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
  return tokens.flatMap((x) =>
    (Object.hasOwn(expansions, x)
      ? expansions[x]
      : x.replace(/'ll$/, ' will').replace(/'ve$/, ' have')
    ).split(' '),
  );
}
export function compare(reference, heard) {
  const a = words(reference),
    b = words(heard);
  const dist = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => i + j),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dist[i][j] = Math.min(
        dist[i - 1][j] + 1,
        dist[i][j - 1] + 1,
        dist[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
  const aligned = [];
  let i = a.length,
    j = b.length;
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) {
      aligned.unshift({ op: 'same', word: a[--i] });
      j--;
    } else if (i && j && dist[i][j] === dist[i - 1][j - 1] + 1)
      aligned.unshift({ op: 'different', word: a[--i], typed: b[--j] });
    else if (i && dist[i][j] === dist[i - 1][j] + 1) aligned.unshift({ op: 'missing', word: a[--i] });
    else aligned.unshift({ op: 'extra', typed: b[--j] });
  }
  return { aligned, correct: dist[a.length][b.length] === 0 };
}
