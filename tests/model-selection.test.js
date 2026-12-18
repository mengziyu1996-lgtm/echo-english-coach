import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoach, validateModelId, validate, promptFor } from '../src/index.js';
import { command, classify } from '../src/providers.js';
import { validModelId } from '../public/model-id.js';

const dialog = [{ role: 'user', text: 'I like tea.' }];
const chat = JSON.stringify({ reply: 'Hot or iced?', model: 'invented' });
const tools = { codex: 'codex', claude: 'claude', agy: 'agy' };
const ready = { status: 'ready', windows: [] };
const options = {
  tools,
  local: { inspect: async () => ({ models: [], status: 'missing' }) },
  models: { claude: 'sonnet', codex: '', gemini: 'gemini-4-carbon-low' },
  probe: async () => ({ codex: ready, claude: ready, gemini: ready }),
};

test('Model IDs use one safe argument and the Live and agy routes require Gemini models', () => {
  for (const [id, model] of [
    ['claude', 'sonnet[1m]'],
    ['claude', 'claude-sonnet-4-6'],
    ['codex', 'gpt-5.5'],
    ['gemini', 'gemini-3.1-pro-preview'],
    ['legacy', 'auto'],
    ['live', 'gemini-audio-2.5-preview'],
  ]) {
    assert.equal(validateModelId(id, model), model);
    assert.equal(validateModelId(id, ''), '');
    if (id === 'live') continue;
    const { args } = command(id, model, 'test');
    assert.equal(args[args.indexOf('--model') + 1], model);
  }
  for (const [id, model] of [
    ['other', ''],
    ['codex', 'other[1m]'],
    ['live', 'claude-sonnet-4-6'],
    ['live', 'gemini-'],
    ['live', 'auto'],
    ['agy', 'auto'],
    ['gemini', 'claude-3'],
    ['claude', '[1m]'],
    ['claude', 'opus[1m][1m]'],
  ]) {
    assert.equal(validModelId(id, model), false);
    assert.throws(() => validateModelId(id, model), { code: 'invalid' });
  }
  assert.throws(() => command('gemini', 'auto', ''), { code: 'model' });
  assert.throws(() => command('codex', '--help', ''), { code: 'model' });
});

test('Unsafe overrides, unknown routes and malformed values fail before probing or running a CLI', async () => {
  let calls = 0;
  const unexpected = async () => {
    calls++;
  };
  const coach = createCoach({ ...options, run: unexpected, probe: unexpected });
  const unsafe = [
    5,
    undefined,
    null,
    {},
    [],
    'a'.repeat(97),
    '/root',
    '-h',
    '--model',
    'gpt\n',
    'gpt --flag',
    'gpt\0',
    'gpt\\x',
    'pkg/model',
    'gpt;echo',
    'gpt..x',
    'gpt\t5',
    'sk-test',
    'AIzaExample',
    'github_pat_example',
    'ghp_test',
    'gpt-5 & whoami',
  ];
  for (const models of [
    null,
    [],
    'codex',
    new Date(),
    { live: 'gemini-live-1' },
    { agy: 'gemini-pro' },
    JSON.parse('{"__proto__":"x"}'),
    { gemini: 'auto' },
    ...unsafe.map((codex) => ({ codex })),
  ]) {
    await assert.rejects(coach.ask({ dialog, models }), { code: 'invalid' });
  }
  assert.equal(calls, 0);
  const badDefault = createCoach({
    ...options,
    models: { codex: 'sk-not-a-real-key' },
    run: async ({ model }) => {
      assert.equal(model, 'gpt-5.5');
      return chat;
    },
  });
  assert.doesNotMatch(JSON.stringify(await badDefault.status()), /sk-not-a-real-key/);
  await assert.rejects(badDefault.ask({ dialog, route: 'codex' }), /默认模型配置无效/);
  const result = await badDefault.ask({ dialog, route: 'codex', models: { codex: 'gpt-5.5' } });
  assert.equal(result.model, 'gpt-5.5');
});

test('A request snapshots its own models, including defaults, without adding them to the prompt', async () => {
  const coach = createCoach({ ...options, run: async () => chat });
  const models = { claude: 'haiku' };
  const request = { dialog, route: 'claude', models };
  assert.doesNotMatch(promptFor(validate(request)), /haiku/);
  const first = coach.ask(request);
  models.claude = 'opus';
  const second = coach.ask(request);
  assert.equal((await first).model, 'haiku');
  assert.equal((await second).model, 'opus');
  assert.equal((await coach.ask({ ...request, models: { claude: '' } })).model, 'sonnet');
  assert.equal((await coach.ask({ dialog, route: 'codex' })).model, '默认模型');
  assert.equal((await coach.status()).pools.find((x) => x.id === 'claude').model, 'sonnet');
});

test('Listening, writing, review and chat all pass the selected ID to the actual CLI', async () => {
  const used = [];
  const coach = createCoach({
    ...options,
    tools: { ...tools, gemini: 'gemini' },
    run: async ({ id, model }) => {
      used.push([id, model]);
      return JSON.stringify({
        lines: [
          ['The tea is hot.', '茶是热的。'],
          ['Let it cool.', '放凉些。'],
        ],
        options: ['热', '冷', '冰'],
        question: '茶怎么样？',
        answer: 0,
        why: '听到 hot 即热。',
        reply: 'Hot or iced?',
        summary: '表达清楚。',
        drill: '再写一句。',
        polished: 'I like tea.',
        items: [{ original: 'tea', better: 'tea', why: '准确。' }],
      });
    },
  });
  for (const mode of ['listen', 'write', 'review', 'chat']) {
    const response = await coach.ask({
      mode,
      dialog,
      text: 'I like tea.',
      route: 'gemini',
      models: { gemini: 'auto' },
    });
    assert.equal(response.model, 'auto');
    assert.equal(response.provider, 'gemini');
  }
  assert.deepEqual(used, Array(4).fill(['legacy', 'auto']));
});

test('Fallback uses each route’s own model. A bad model never blocks a corrected selection', async () => {
  const used = [];
  const coach = createCoach({
    ...options,
    run: async ({ id, model }) => {
      used.push([id, model]);
      if (model === 'gemini-old') throw classify('The model gemini-old is not supported.');
      return chat;
    },
  });
  const answer = await coach.ask({ dialog, models: { gemini: 'gemini-old', claude: 'opus' } });
  assert.equal(answer.model, 'opus');
  assert.equal(answer.provider, 'claude');
  assert.deepEqual(
    answer.skipped.map(({ id }) => id),
    ['gemini'],
  );
  await coach.ask({ dialog, route: 'gemini', models: { gemini: 'gemini-new' } });
  assert.deepEqual(used, [
    ['gemini', 'gemini-old'],
    ['claude', 'opus'],
    ['gemini', 'gemini-new'],
  ]);
});

test('Changing model cannot bypass quota and login cooldown or trigger manual-provider fallback', async () => {
  for (const reason of ['429 quota exceeded', 'not logged in']) {
    const calls = [];
    const coach = createCoach({
      ...options,
      run: async ({ model }) => {
        calls.push(model);
        throw classify(reason);
      },
    });
    for (const claude of ['opus', 'haiku']) {
      await assert.rejects(coach.ask({ dialog, route: 'claude', models: { claude } }), {
        code: 'unavailable',
      });
    }
    assert.deepEqual(calls, ['opus']);
  }
});
