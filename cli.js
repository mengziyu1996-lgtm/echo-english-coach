#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { createCoach, lessons, levels, ids, names, first, validateModelId } from './src/index.js';
import { serve, createCatalog } from './src/server.js';

const dotEnv = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(dotEnv)) process.loadEnvFile(dotEnv);
const args = process.argv.slice(2);
const command = args[0] || 'web';
const coach = createCoach();
const catalog = createCatalog();
async function showModels(overrides = {}) {
  const lists = await catalog(true);
  for (const id of ['codex', 'claude', 'gemini', 'ollama']) {
    console.log(
      names[id] +
        (overrides[id] ? ' · ' + overrides[id] : '') +
        '\n  ' +
        (lists[id].join('   ') || '未读取到列表，可手填模型 ID'),
    );
  }
}
let web;
function browser(url) {
  const [bin, ...params] =
    process.platform === 'win32'
      ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
      : process.platform === 'darwin'
        ? ['open', url]
        : ['xdg-open', url];
  const child = spawn(bin, params, { stdio: 'ignore', detached: true, windowsHide: true, shell: false });
  child.on('error', () => console.log('请手动在浏览器打开上面的本机链接。'));
  child.unref();
}
async function launch(boot = {}) {
  const port = Number(process.env.ECHO_PORT || 41731);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('ECHO_PORT 端口设置有误');
  if (web) web.close();
  try {
    web = await serve({ coach, port, boot });
  } catch (err) {
    if (err.code !== 'EADDRINUSE') throw err;
    console.log('常用端口正在使用，本次改用临时地址，收藏将分开保存。');
    web = await serve({ coach, port: 0, boot });
  }
  console.log('\n  Echo  ·  英语陪练   ' + web.url + '\n  保持此窗口打开，按 Ctrl+C 退出。\n');
  if (!args.includes('--no-open')) browser(web.url);
}
async function doctor() {
  const { pools, next } = await coach.status(true);
  for (const p of pools) {
    const label = p.windows
      .map(
        (w) =>
          (w.label === 'weekly' ? '本周' : w.label) + ' 剩余 ' + Math.round(100 * w.remaining) + '%',
      )
      .join('  ');
    console.log(
      p.name.padEnd(12),
      (p.id === 'ollama'
        ? { ready: '本地可用', missing: '请启动 Ollama', empty: '暂无本地模型' }[p.status]
        : '') ||
        label ||
        { auth: '请登录', ready: '可调用，余量未返回', unknown: '未获取到额度', missing: '未安装' }[
          p.status
        ],
      ' · ' + p.cli + ' · ' + p.model,
    );
  }
  console.log('自动调度优先使用 ' + (names[next] || '（暂无可用入口）'));
  console.log(
    'Gemini Live  ' +
      (process.env.ECHO_LIVE_KEY || process.env.GEMINI_API_KEY
        ? '已配置密钥，尚未验证'
        : '可在口语页面临时输入 API 密钥'),
  );
}
function print(answer) {
  for (const x of answer.skipped) console.log('切换入口 · ' + names[x.id] + ' ' + x.reason);
  if (answer.summary) {
    console.log('\n复盘 · ' + names[answer.provider] + '\n' + answer.summary);
    for (const row of answer.items) console.log(row.original + ' → ' + row.better + '\n' + row.why);
    console.log('再练一句 · ' + answer.drill);
  } else {
    if (answer.fix) console.log('换个说法 · ' + answer.fix + '\n' + answer.tip);
    console.log('\nEcho · ' + names[answer.provider] + '   ' + answer.text + '\n' + answer.zh);
  }
}
async function chat() {
  const models = {};
  let scene = 'cafe',
    level = 'B1',
    route = 'auto',
    dialog = [first(scene)];
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const intro = () =>
    console.log(
      '\n' +
        lessons[scene].title +
        ' · ' +
        level +
        ' · ' +
        (names[route] || '自动') +
        '\n' +
        lessons[scene].goal +
        '\nEcho   ' +
        dialog.at(-1).text,
    );
  function help() {
    console.log(
      '/models 列表，/model claude opus 指定模型，/model claude default 恢复默认，/use auto 自动调度',
    );
    console.log(
      '输入英语开始练习。/listen 听力，/hint 提示，/live 语音，/review 复盘，/quota 额度，/reset 重来，/quit 退出',
    );
    console.log(
      '/scene ' +
        Object.entries(lessons)
          .map(([k, s]) => k + '(' + s.title + ')')
          .join(' '),
    );
    console.log(
      '/level ' + Object.keys(levels).join(' | ') + '     /use auto | gemini | claude | codex | ollama',
    );
  }
  help();
  intro();
  try {
    while (!rl.closed) {
      const text = (await rl.question('\nYou › ')).trim();
      if (!text) continue;
      const [verb, param, model, extra] = text.split(/\s+/);
      if (verb === '/quit' || verb === '/exit') break;
      if (verb === '/quota') {
        await doctor();
        continue;
      }
      if (verb === '/listen') {
        await launch({ scene, level, route, models: { ...models } });
        continue;
      }
      if (verb === '/live') {
        await launch({
          scene,
          level,
          route,
          models: { ...models },
          dialog: dialog.slice(-24),
          live: true,
        });
        console.log('请在浏览器继续口语练习和复盘。网页内的新对话不会同步回此终端。');
        continue;
      }
      if (verb === '/hint') {
        console.log(dialog.at(-1).hint || lessons[scene].reply);
        continue;
      }
      if (verb === '/models' || (verb === '/model' && !param)) {
        await showModels(models);
        continue;
      }
      if (verb === '/model' && ids.includes(param) && model && !extra) {
        try {
          if (model === 'default') delete models[param];
          else models[param] = validateModelId(param, model);
          route = param;
          console.log('使用 ' + names[param] + ' · ' + (models[param] || '默认模型'));
        } catch (e) {
          console.error(e.publicMessage || '请检查模型 ID');
        }
        continue;
      }
      if (verb === '/use' && ['auto', ...ids].includes(param)) {
        route = param;
        console.log('使用 ' + (names[route] || '自动调度'));
        continue;
      }
      if (verb === '/level' && Object.hasOwn(levels, param?.toUpperCase())) {
        level = param.toUpperCase();
        console.log(level);
        continue;
      }
      if (verb === '/reset' || (verb === '/scene' && Object.hasOwn(lessons, param))) {
        scene = verb === '/scene' ? param : scene;
        dialog = [first(scene)];
        intro();
        continue;
      }
      if (verb.startsWith('/') && verb !== '/review') {
        help();
        continue;
      }
      const mode = verb === '/review' ? 'review' : 'chat';
      const context = mode === 'chat' ? [...dialog, { role: 'user', text }] : dialog;
      try {
        const result = await coach.ask({ scene, level, mode, route, models, dialog: context });
        print(result);
        if (mode === 'chat') dialog = [...context, { ...result, role: 'coach' }].slice(-24);
      } catch (err) {
        console.error(err.publicMessage || '暂时无法连接。');
      }
    }
  } finally {
    rl.close();
    web?.close();
  }
}
async function main() {
  if (command === 'models') return showModels();
  if (command === 'doctor' || command === 'quota') return doctor();
  if (command === 'chat') return chat();
  if (command === 'listen' || command === 'live' || command === 'web' || command === '--no-open')
    return launch({ live: command === 'live' });
  if (command === 'ask' && args.length > 1)
    return print(
      await coach.ask({ dialog: [first('cafe'), { role: 'user', text: args.slice(1).join(' ') }] }),
    );
  console.log(
    'node cli.js [listen | web | chat | live | doctor | models | ask "your sentence"] [--no-open]',
  );
}
main().catch((e) => {
  console.error(e.publicMessage || e.message);
  process.exitCode = 1;
});
