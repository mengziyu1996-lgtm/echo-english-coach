import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createCoach, parseAnswer, promptFor, validate } from '../src/index.js';
import { createOllama } from '../src/ollama.js';

const request = { mode: 'daily', scene: 'hotel', level: 'A2', day: '2028-02-29' };
const pack = {
  lines: [
    ['Your room is ready now.', '您的房间已经收拾好了。'],
    ['You can leave your bags here.', '您可以把包放在这里。'],
    ['We will take them upstairs for you.', '我们会帮您送上楼。'],
  ],
  question: '谁会把行李送上楼？',
  options: ['客人自己', '朋友', '酒店员工'],
  answer: 2,
  why: '员工说 “We will take them upstairs” 表明会帮客人送行李。',
  reading: {
    title: 'A Quiet Room',
    lines: [
      ['Ann chose a room by the garden.', '安选了一间靠花园的房间。'],
      ['It was quiet in the evening.', '晚上很安静。'],
      ['She slept well there.', '她在那里睡得很好。'],
    ],
    question: '安的房间在哪里？',
    options: ['花园旁', '电梯旁', '车站旁'],
    answer: 0,
    why: '文中 “by the garden” 的意思是花园旁。',
  },
  writing: { title: '预约接机', task: '给酒店发英文邮件，告知航班时间，询问是否有接机服务。' },
  conversation: { text: 'How long will you be staying?', hint: 'Just two nights.' },
};
const outline = [
  ['说明现状', '房间已经准备好'],
  ['提出建议', '把包留在前台'],
  ['承诺服务', '员工会将行李送上楼'],
];

test('Daily prompts change with the calendar and level without including personal drafts or dialogue', () => {
  const req = validate({
    ...request,
    avoid: ['Good morning.'],
    dialog: [{ role: 'user', text: 'private conversation' }],
    text: 'private draft',
  });
  const prompt = promptFor(req);
  assert.match(prompt, /2028-02-29/);
  assert.match(prompt, /Hotel check-in/);
  assert.match(prompt, /CEFR A2/);
  assert.match(prompt, /Good morning/);
  assert.doesNotMatch(prompt, /private/);
  assert.notEqual(prompt.replace(req.day, '2028-03-01'), promptFor({ ...req, day: '2028-03-01' }));
  for (const day of [undefined, null, ['2028-02-29'], '2027-02-29', '2028-13-01', '2028-03-01\nnext'])
    assert.throws(() => validate({ ...request, day }), { code: 'invalid' });
});

test('Academic conference prompts work in daily and on-demand listening modes', () => {
  const data = { ...request, scene: 'conference', level: 'B1' };
  const daily = promptFor(validate(data));
  assert.match(daily, /US academic conference/i);
  assert.match(daily, /2028-02-29/);
  assert.match(daily, /natural spoken American English/i);
  assert.match(promptFor(validate({ ...data, mode: 'listen' })), /US academic conference/i);
  for (const mode of ['listen', 'daily']) {
    assert.match(promptFor(validate({ ...data, mode })), /"outline"/);
    assert.doesNotMatch(promptFor(validate({ ...request, mode })), /"outline"/);
  }
});

test('Only complete conference guides are attached and malformed guides preserve the underlying quiz', () => {
  for (const mode of ['listen', 'daily']) {
    const parse = (value, scene = 'conference') =>
      parseAnswer(JSON.stringify({ ...pack, outline: value }), { ...request, mode, scene });
    const base = parse(undefined);
    assert.deepEqual(parse(outline), { ...base, outline });
    assert.deepEqual(parse(outline, 'hotel'), base);
    for (const invalid of [
      null,
      false,
      [],
      outline.slice(1),
      ...[
        null,
        [],
        [1, '要点'],
        ['说明', '中'.repeat(31)],
        ['说明', '英文<script>'],
        ['解释', 'A rationale'],
        ['解释', '正确答案是乙'],
        ['解释', '1. 引入问题'],
      ].map((row) => [row, ...outline.slice(1)]),
    ])
      assert.deepEqual(parse(invalid), base);
  }
});

test('Reading keeps written abbreviations and figures while TTS expands titles', () => {
  const data = structuredClone(pack);
  data.lines[0][0] = 'Dr. Lee, your room is ready now.';
  data.reading.lines[0][0] = 'Mr. Lee chose room 12 by the garden.';
  const result = parseAnswer(JSON.stringify(data), request);
  assert.equal(result.lines[0][0], 'Doctor Lee, your room is ready now.');
  assert.equal(result.reading.lines[0][0], data.reading.lines[0][0]);
  for (const bad of ['<script>Hi.</script>', 'Dr. Lee\narrived.', '中文句子。']) {
    data.reading.lines[0][0] = bad;
    assert.throws(() => parseAnswer(JSON.stringify(data), request), { code: 'format' });
  }
});

test('Accept the full daily pack, strip model-supplied metadata and reject partial or repeated work', () => {
  const parse = (patch, avoid = []) =>
    parseAnswer(JSON.stringify({ ...pack, ...patch }), { ...request, avoid });
  assert.deepEqual(
    parse({
      provider: 'fake',
      level: 'C1',
      day: 'spoofed',
      writing: { ...pack.writing, extra: 'ignored' },
    }),
    {
      ...pack,
      level: request.level,
    },
  );
  assert.throws(() => parse({}, ['YOUR ROOM IS READY NOW!']), { code: 'format' });
  for (const patch of [
    { lines: [] },
    { answer: '0' },
    { reading: null },
    { reading: { ...pack.reading, title: '标题' } },
    { reading: { ...pack.reading, lines: pack.reading.lines.slice(0, 2) } },
    { reading: { ...pack.reading, lines: [...pack.lines, ...pack.reading.lines] } },
    { reading: { ...pack.reading, answer: 3 } },
    { reading: { ...pack.reading, why: '没有原文依据' } },
    { writing: { title: '任务', task: '写'.repeat(201) } },
    { writing: { title: '任务', task: '写<speak>信件' } },
    { conversation: { text: 'Hello.', hint: 'Hello!' } },
    { conversation: { text: 'Ready?', hint: '准备好' } },
    { conversation: null },
    { other: 'x'.repeat(20000) },
  ])
    assert.throws(() => parse(patch), { code: 'format' });
});

test('Daily tasks use the chosen CLI and model, with cross-provider fallback only on auto', async () => {
  const quota = (remaining) => ({ status: 'ok', windows: [{ remaining }] });
  const models = { gemini: 'gemini-example', claude: 'sonnet', codex: 'gpt-example' };
  const calls = [];
  const coach = createCoach({
    tools: { agy: 'mock', claude: 'mock', codex: 'mock' },
    models: {},
    probe: async () => ({ gemini: quota(1), claude: quota(0.9), codex: quota(0.8) }),
    run: async ({ id, model }) => {
      calls.push(model);
      return JSON.stringify(id === 'codex' ? pack : { ...pack, writing: null });
    },
  });
  await assert.rejects(coach.ask({ ...request, route: 'gemini', models }), { code: 'unavailable' });
  assert.deepEqual(calls, [models.gemini]);
  calls.length = 0;
  const result = await coach.ask({ ...request, route: 'auto', models });
  assert.deepEqual(calls, [models.gemini, models.claude, models.codex]);
  assert.equal(result.provider, 'codex');
  assert.deepEqual(
    result.skipped.map((s) => s.id),
    ['gemini', 'claude'],
  );
});

test('Ollama uses a single structured generation for all four exercises, without invoking the CLIs', async () => {
  const model = 'small:latest';
  const replies = [
    { models: [{ name: model }] },
    { details: { format: 'gguf' } },
    { done: true, message: { content: JSON.stringify(pack) } },
  ];
  const calls = [];
  const local = createOllama({
    request({ path }, receive) {
      const req = new EventEmitter();
      req.end = (body) => {
        calls.push({ path, data: body && JSON.parse(body.toString()) });
        const res = Readable.from([Buffer.from(JSON.stringify(replies.shift()))]);
        res.statusCode = 200;
        receive(res);
      };
      return req;
    },
  });
  const coach = createCoach({ tools: {}, models: {}, local, run: assert.fail, probe: assert.fail });
  const result = await coach.ask({ ...request, route: 'ollama', models: { ollama: model } });
  assert.deepEqual(result, { ...pack, level: request.level, provider: 'ollama', model, skipped: [] });
  assert.deepEqual(
    calls.map((c) => c.path),
    ['/api/tags', '/api/show', '/api/chat'],
  );
  const { format, options } = calls.at(-1).data;
  assert.ok(options.num_predict >= 2048);
  assert.deepEqual(format.required, Object.keys(pack));
  for (const key of ['reading', 'writing', 'conversation'])
    assert.deepEqual(format.properties[key].required, Object.keys(pack[key]));
  for (const mode of ['listen', 'daily']) {
    replies.push(
      { models: [{ name: model }] },
      { details: { format: 'gguf' } },
      { done: true, message: { content: JSON.stringify({ ...pack, outline }) } },
    );
    const result = await coach.ask({ ...request, mode, scene: 'conference', route: 'ollama' });
    assert.deepEqual(result.outline, outline);
    const schema = calls.at(-1).data.format;
    assert.ok(schema.required.includes('outline'));
    assert.equal(schema.properties.outline.items.maxItems, 2);
    assert.equal(schema.properties.reading?.properties.outline, undefined);
  }
});
