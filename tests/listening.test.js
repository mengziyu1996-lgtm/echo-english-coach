import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hash } from 'node:crypto';
import { get } from 'node:http';
import { bank } from '../public/listening-bank.js';
import { compare } from '../public/dictation.js';
import { lessons, levels, parseAnswer } from '../src/index.js';
import { serve } from '../src/server.js';

const clips = Object.entries(bank).flatMap(([scene, passages]) =>
  passages.flatMap(({ level, lines }) =>
    lines.map(([text], index) => ({ text, name: scene + '-' + level + '-' + index + '.mp3' })),
  ),
);
const readClip = (name) => readFile(new URL('../public/audio/' + name, import.meta.url));

test('Every scene has one complete listening quiz per CEFR level', () => {
  assert.deepEqual(Object.keys(bank).sort(), Object.keys(lessons).sort());
  const questions = new Set();
  for (const [scene, passages] of Object.entries(bank)) {
    assert.deepEqual(passages.map((item) => item.level).sort(), Object.keys(levels).sort(), scene);
    for (const passage of passages) {
      const req = { mode: 'listen', scene, level: passage.level };
      assert.deepEqual(parseAnswer(JSON.stringify(passage), req), passage);
      assert.ok(!questions.has(passage.question), 'Duplicate question: ' + passage.question);
      questions.add(passage.question);
    }
  }
});

test('Every sentence has a nonempty MP3, with no recording reused for different text', async () => {
  const heard = new Map();
  const missing = [];
  for (const { name, text } of clips) {
    let data;
    try {
      data = await readClip(name);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      missing.push(name);
      continue;
    }
    assert.ok(data.length > 1024, name + ' is empty or truncated');
    // A clip may begin with either an ID3 tag or an MPEG Layer III frame.
    assert.ok(data.toString('ascii', 0, 3) === 'ID3' || (data.readUInt16BE() & 0xffe6) === 0xffe2, name);
    const digest = hash('sha256', data);
    if (heard.has(digest)) assert.equal(heard.get(digest), text, name);
    heard.set(digest, text);
  }
  assert.deepEqual(missing, [], 'Missing recordings: ' + missing.join(', '));
});

async function audioServer(t) {
  const { server, url, close } = await serve({ coach: {}, key: '', port: 0 });
  t.after(() => {
    close();
    server.closeAllConnections();
  });
  // Keep the raw path so traversal tests reach the server without URL normalization.
  return (path, headers = {}) =>
    new Promise((resolve, reject) => {
      get(url, { path, headers }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, data: Buffer.concat(chunks) }),
        );
      }).on('error', reject);
    });
}

test('Full, partial, open-ended, clipped and unsatisfiable audio byte ranges', async (t) => {
  const request = await audioServer(t);
  const path = '/audio/cafe-B1-0.mp3';
  const audio = await readClip('cafe-B1-0.mp3');
  const full = await request(path);
  assert.equal(full.status, 200);
  assert.equal(full.headers['content-type'], 'audio/mpeg');
  assert.equal(full.headers['accept-ranges'], 'bytes');
  assert.match(full.headers['content-security-policy'], /media-src 'self'/);
  assert.deepEqual(full.data, audio);
  const n = audio.length;
  for (const [range, from, to] of [
    ['0-0', 0, 0],
    ['17-45', 17, 45],
    ['100-', 100, n - 1],
    ['30-' + n, 30, n - 1],
  ]) {
    const part = await request(path, { range: 'bytes=' + range });
    assert.equal(part.status, 206);
    assert.equal(part.headers['content-range'], 'bytes ' + from + '-' + to + '/' + n);
    assert.equal(Number(part.headers['content-length']), to - from + 1);
    assert.deepEqual(part.data, audio.subarray(from, to + 1));
  }
  for (const range of [n + '-', '12-8']) {
    const invalid = await request(path, { range: 'bytes=' + range });
    assert.equal(invalid.status, 416);
    assert.equal(invalid.headers['content-range'], 'bytes */' + n);
    assert.equal(invalid.data.length, 0);
  }
});

test('Audio paths reject traversal, unknown clips and foreign origins', async (t) => {
  const request = await audioServer(t);
  for (const name of [
    '../index.html',
    '../../.env',
    '%2e%2e%2f.env',
    'cafe-B1-0.mp3/../.env',
    'cafe-B1-0.mp3.js',
    'cafe-B1-9.mp3',
    'cafe-B1-0.mp3%00',
  ]) {
    const result = await request('/audio/' + name, { range: 'bytes=0-5' });
    assert.equal(result.status, 404, name);
  }
  assert.equal(
    (await request('/audio/cafe-B1-0.mp3', { origin: 'https://foreign.example' })).status,
    403,
  );
});

test('Dictation accepts common contractions, written numbers, accents and punctuation', () => {
  for (const [spoken, typed] of [
    ['I’m glad we’ve met.', 'i am glad WE HAVE met!'],
    ['Here’s your key.', 'Here is your key'],
    ['There’s a bus.', 'There is a bus'],
    ["We won't be there until twelve.", 'we will not be there until １２'],
    ["I can't find twenty-one copies.", 'I can  not find 21 copies'],
    ['Thanks for sending your résumé.', 'Thanks for sending your resume'],
    ['The constructor works.', 'the constructor works'],
  ])
    assert.ok(compare(spoken, typed).correct, spoken);
  assert.equal(compare("I can't go.", 'I can go').correct, false);
  assert.equal(compare('Room twelve.', 'Room 20').correct, false);
});

test('Dictation aligns missing, changed and extra words without shifting the rest', () => {
  const result = compare('We need a large tea today', 'we need large coffee today please');
  assert.equal(result.correct, false);
  assert.deepEqual(result.aligned, [
    { op: 'same', word: 'we' },
    { op: 'same', word: 'need' },
    { op: 'missing', word: 'a' },
    { op: 'same', word: 'large' },
    { op: 'different', word: 'tea', typed: 'coffee' },
    { op: 'same', word: 'today' },
    { op: 'extra', typed: 'please' },
  ]);
  assert.deepEqual(compare('Tea', '').aligned, [{ op: 'missing', word: 'tea' }]);
  assert.deepEqual(compare('', 'Tea').aligned, [{ op: 'extra', typed: 'tea' }]);
  const repeated = compare('Very, very cold.', 'very cold');
  assert.equal(repeated.correct, false);
  assert.deepEqual(
    repeated.aligned.filter(({ op }) => op !== 'same'),
    [{ op: 'missing', word: 'very' }],
  );
  assert.deepEqual(repeated.aligned.at(-1), { op: 'same', word: 'cold' });
});
