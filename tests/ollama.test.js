import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createCoach, validate, parseAnswer, rank } from '../src/index.js';
import { createOllama } from '../src/ollama.js';
import { validModelId } from '../public/model-id.js';

const request = { route: 'ollama', mode: 'word', word: 'adapt', meaning: '适应' };
const result = {
  example: 'Many animals adapt to cold weather.',
  zh: '很多动物会适应寒冷的天气。',
  tip: 'adapt to 表示适应。',
};
const defaultModel = 'example/test:8b-q4_0';
const installed = {
  name: defaultModel,
  capabilities: ['completion', 'thinking'],
  details: { format: 'gguf' },
};
const unexpected = async () => {
  throw Error('Unexpected CLI call');
};

function fake({ tags = [installed], show = installed, answer = result, redirect, stall } = {}) {
  const calls = [];
  const local = createOllama({
    request(options, receive) {
      const req = new EventEmitter();
      req.end = (body) => {
        const data = body ? JSON.parse(body.toString()) : null;
        const path = options.path;
        calls.push({ options, data, path });
        if (stall) {
          const timer = setTimeout(() => req.emit('error', Error('test stalled')), 500);
          options.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              req.emit('error', Error('private'));
            },
            { once: true },
          );
          return;
        }
        const payload =
          path === '/api/tags'
            ? { models: tags }
            : path === '/api/show'
              ? show
              : { done: true, message: { content: JSON.stringify(answer) } };
        const res = Readable.from([Buffer.from(JSON.stringify(payload))]);
        res.statusCode = path === redirect ? 307 : 200;
        receive(res);
      };
      return req;
    },
  });
  const coach = createCoach({ tools: {}, models: {}, probe: unexpected, run: unexpected, local });
  return { coach, local, calls };
}

test('Local retelling constrains the reply to the available sentence indices without CLI calls', async () => {
  const answer = {
    points: [
      { idea: '原定周五见面', hit: true, line: 0 },
      { idea: '改到了周四', hit: false, line: 1 },
    ],
    feedback: '再听第二句，注意实际见面时间的变化。',
  };
  const { coach, calls } = fake({ answer });
  const req = {
    mode: 'retell',
    route: 'ollama',
    models: { ollama: defaultModel },
    summary: '本来是周五。',
  };
  for (const count of [2, 3, 5, 6]) {
    const lines = [
      "We'd planned to meet on Friday.",
      "Now it's Thursday.",
      ...Array(count - 2).fill('Please confirm.'),
    ];
    const reply = await coach.ask({ ...req, lines });
    assert.deepEqual(reply, { ...answer, provider: 'ollama', model: defaultModel, skipped: [] });
    const { format, model } = calls.at(-1).data;
    assert.equal(model, defaultModel);
    assert.deepEqual(format.required, ['points', 'feedback']);
    const points = format.properties.points;
    assert.equal(points.maxItems, Math.min(4, count));
    assert.equal(points.minItems, 2);
    assert.deepEqual(
      points.items.properties.line.enum,
      lines.map((_, i) => i),
    );
    assert.equal(points.items.properties.hit.type, 'boolean');
  }
});

test('Ollama model IDs accept local namespaces, tags and quantization, never remote tags or URLs', () => {
  for (const model of [
    '',
    'tiny:latest',
    'test/Model:8b-v2.1_Q4-K',
    defaultModel,
    'hf.co/owner/repo:Q5',
  ])
    assert.ok(validModelId('ollama', model), model);
  for (const model of [
    '../large',
    '--remote',
    'tiny:cloud',
    'tiny:10b-cloud',
    'cloud/large',
    'gpt:34b:latest',
    'tiny:sk-secret',
    'http://bad',
    'other file',
    'a\\b',
    'a//b',
    'tag/../b',
    '/model',
  ])
    assert.equal(validModelId('ollama', model), false, model);
});

test('Ollama only enumerates local chat models, and automatic scheduling never consumes them', async () => {
  const { local } = fake({
    tags: [
      installed,
      installed,
      { name: 'alias', remote_host: 'cloud' },
      { name: 'another', remote_model: 'elsewhere' },
      { name: 'embedding', capabilities: ['embedding'] },
      { name: 'tiny:cloud' },
    ],
  });
  assert.deepEqual(await local.inspect(), { models: [defaultModel], status: 'ready' });
  const pool = { status: 'missing', windows: [] };
  const coach = createCoach({
    local,
    models: {},
    tools: {},
    probe: async () => ({ codex: pool, gemini: pool, claude: pool }),
    run: unexpected,
  });
  const { pools, next } = await coach.status();
  const provider = pools.find((p) => p.id === 'ollama');
  assert.equal(provider.local, true);
  assert.equal(provider.model, defaultModel);
  assert.equal(next, null);
  assert.deepEqual(rank(pools, 'auto'), []);
  assert.deepEqual(rank(pools, 'ollama'), ['ollama']);
  await assert.rejects(coach.ask({ ...request, route: 'auto' }), { code: 'unavailable' });
});

test('Local word coaching uses only fixed loopback, no tools, no CLI probe or fallback, exact structured output', async () => {
  const { coach, calls } = fake();
  const answer = await coach.ask(request);
  assert.deepEqual(answer, { ...result, provider: 'ollama', model: defaultModel, skipped: [] });
  assert.deepEqual(
    calls.map((c) => c.path),
    ['/api/tags', '/api/show', '/api/chat'],
  );
  for (const { options } of calls) {
    assert.equal(options.hostname, '127.0.0.1');
    assert.equal(options.port, 11434);
    assert.equal(options.agent, false);
    assert.equal(options.headers.Authorization, undefined);
  }
  const body = calls.at(-1).data;
  assert.equal(body.model, defaultModel);
  assert.equal(body.stream, false);
  assert.equal(body.think, false);
  assert.equal(body.tools, undefined);
  assert.deepEqual(body.format.required, ['example', 'zh', 'tip']);
  assert.match(body.messages[0].content, /adapt/);
  assert.match(body.messages[0].content, /适应/);
  assert.equal(calls[1].data.model, defaultModel);
  assert.doesNotMatch(JSON.stringify(calls[1].data), /adapt/);
});

test('All other modes use a verified local model with per-task schemas', async () => {
  const chat = { reply: 'Tea or coffee?', zh: '茶还是咖啡？' };
  const review = {
    summary: '清楚。',
    items: [{ original: 'tea', better: 'tea', why: '正确。' }],
    drill: '再练一句。',
  };
  const listen = {
    lines: [
      ['Tea is hot.', '茶很热。'],
      ['Please wait.', '请稍等。'],
    ],
    question: '茶怎么样？',
    options: ['冷', '热', '甜'],
    answer: 1,
    why: '听到了 hot（热）。',
  };
  for (const [mode, answer] of [
    ['chat', chat],
    ['review', review],
    ['listen', listen],
    ['write', { ...review, polished: 'I like tea.' }],
  ]) {
    const { coach, calls } = fake({ answer, tags: [{ name: 'small:latest' }, installed] });
    const res = await coach.ask({
      route: 'ollama',
      models: { ollama: defaultModel },
      mode,
      dialog: [{ role: 'user', text: 'I like tea.' }],
      text: 'I like tea.',
    });
    assert.equal(res.provider, 'ollama');
    assert.equal(res.model, defaultModel);
    assert.ok(Object.keys(answer).every((k) => calls.at(-1).data.format.required.includes(k)));
  }
});

test('Uninstalled, nonlocal, non-chat models and redirects fail without submitting exercise content', async () => {
  for (const options of [
    { tags: [] },
    { tags: [{ name: 'another' }] },
    { show: { ...installed, remote_host: 'hidden' } },
    { show: { ...installed, remote_model: 'hidden' } },
    { show: { ...installed, capabilities: ['embedding'] } },
    { redirect: '/api/tags' },
    { redirect: '/api/show' },
  ]) {
    const { coach, calls } = fake(options);
    await assert.rejects(coach.ask({ ...request, models: { ollama: defaultModel } }), /Ollama/);
    assert.ok(!calls.some((c) => c.path === '/api/chat'));
  }
  const { coach, calls } = fake({ redirect: '/api/chat' });
  await assert.rejects(coach.ask(request), { code: 'failed' });
  assert.equal(calls.length, 3);
});

test('Local timeouts and cancellations are bounded and redacted', async () => {
  const { local, calls, coach } = fake({ stall: true });
  const controller = new AbortController();
  const response = coach.ask(request, { signal: controller.signal });
  controller.abort();
  await assert.rejects(response, { code: 'aborted' });
  const limited = createCoach({ tools: {}, local, probe: unexpected, localTimeout: 10 });
  await assert.rejects(limited.ask(request), { code: 'timeout' });
  assert.equal(calls.length, 2);
});

test('Vocabulary checks enforce real word boundaries, Chinese feedback and valid dictionary data', async () => {
  const data = validate(request);
  for (const bad of [
    { word: 'a1' },
    { word: 'a\nb' },
    { word: 'a<script>' },
    { meaning: 'a'.repeat(501) },
  ])
    assert.throws(() => validate({ ...request, ...bad }), { code: 'invalid' });
  for (const bad of [
    { example: 'They adapted to it.' },
    { example: 'See maladapt.' },
    { tip: '' },
    { zh: 'English only' },
    { example: '<script>adapt' },
  ]) {
    assert.throws(() => parseAnswer(JSON.stringify({ ...result, ...bad }), data), { code: 'format' });
  }
  const coach = createCoach({
    tools: {},
    models: {},
    probe: async () => ({
      codex: { status: 'ready', windows: [] },
      claude: { status: 'missing', windows: [] },
      gemini: { status: 'missing', windows: [] },
    }),
    run: async ({ prompt }) => {
      assert.match(prompt, /adapt/);
      return JSON.stringify(result);
    },
  });
  assert.equal((await coach.ask({ ...request, route: 'codex' })).example, result.example);
});
