import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createCoach, CoachError, validateModelId } from './index.js';
import { readCatalog } from './catalog.js';
import { findTools } from './providers.js';
import { listLiveModels } from './live-models.js';

const assets = new Set([
  'index.html',
  'style.css',
  'app.js',
  'bridge.js',
  'models.js',
  'model-id.js',
  'models.css',
  'gemini-app.css',
  'gemini-app.js',
  'vocabulary.js',
  'vocab-engine.js',
  'review-curve.js',
  'review-curve.css',
  'word-schedule.js',
  'word-schedule.css',
  'word-plan.js',
  'word-plan.css',
  'progress-merge.js',
  'progress-sync.js',
  'progress-sync.css',
  'word-bank.js',
  'word-examples.js',
  'vocabulary.css',
  'checkin.js',
  'days.js',
  'daily.js',
  'daily-panel.js',
  'conference.js',
  'logic.js',
  'voice.js',
  'listen-lexicon.js',
  'listen-words.js',
  'listen-words.css',
  'key-gaps.js',
  'listen-skills.js',
  'listen-practice.js',
  'listen-practice.css',
  'ear-words.js',
  'ear-words.css',
  'checkin.css',
  'modules.css',
  'reading.css',
  'reading.js',
  'writing.css',
  'writing.js',
  'review-book.css',
  'review-book.js',
  'listening.js',
  'listening.css',
  'player.js',
  'listening-bank.js',
  'dictation.js',
  'ui.js',
  'lessons.js',
  'art.js',
  'live.js',
  'capture.js',
  'logo.svg',
  'word-art.svg',
]);
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' };
const harden = {
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self' wss://generativelanguage.googleapis.com; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

// Cache CLI IDs only. Live listings use the supplied project key afresh.
export function createCatalog(load = () => readCatalog(findTools())) {
  let pending,
    cached,
    expiry = 0;
  return async (refresh = false) => {
    if (!refresh && cached && Date.now() < expiry) return cached;
    pending ||= Promise.resolve()
      .then(load)
      .then((data) => {
        cached = data;
        expiry = Date.now() + 300000;
        return data;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}
export function liveOptions(body, key, model) {
  if (
    Object.hasOwn(body, 'key') &&
    (typeof body.key !== 'string' || body.key.length >= 512 || !body.key.trim())
  )
    throw new CoachError('invalid', '请输入有效的密钥。');
  const selected = Object.hasOwn(body, 'model') ? validateModelId('live', body.model) : '';
  return { key: body.key?.trim() || key, model: selected || model };
}

export async function mintToken(key, model, request = fetch) {
  if (!key) throw new CoachError('key', '还没有配置 Gemini API 密钥');
  let res;
  try {
    res = await request('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        uses: 1,
        newSessionExpireTime: new Date(Date.now() + 60000).toISOString(),
        expireTime: new Date(Date.now() + 30 * 60000).toISOString(),
      }),
    });
  } catch {
    throw new CoachError('live', '连接 Google 失败，请检查网络。');
  }
  if (res.status === 429) throw new CoachError('quota', 'Gemini Live 项目已限流，请稍后再试。');
  if (!res.ok)
    throw new CoachError(
      'live',
      '无法创建 Live 会话，请检查 API 密钥和项目权限（' + res.status + '）。',
    );
  const data = await res.json().catch(() => null);
  if (!data?.name || typeof data.name !== 'string' || data.name === key)
    throw new CoachError('live', 'Google 没有返回临时令牌。');
  return { token: data.name, model };
}
async function readBody(req) {
  const chunks = [];
  let length = 0;
  for await (const part of req) {
    length += part.length;
    if (length > 160000) throw new CoachError('invalid', '请求过长');
    chunks.push(part);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {}
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new CoachError('invalid', '请求格式有误');
  return data;
}
export async function serve({
  coach = createCoach(),
  port = 0,
  boot = {},
  key = process.env.ECHO_LIVE_KEY || process.env.GEMINI_API_KEY || '',
  model = process.env.ECHO_LIVE_MODEL || 'gemini-live-1',
  mint = mintToken,
  catalog = createCatalog(),
  liveModels = listLiveModels,
} = {}) {
  let origin,
    busy = false,
    tokenBusy = false,
    seed = boot;
  const server = createServer(async (req, res) => {
    const respond = (status, content, mime = 'application/json') => {
      if (res.destroyed) return;
      res.writeHead(status, { ...harden, 'Content-Type': mime + '; charset=utf-8' });
      res.end(mime === 'application/json' ? JSON.stringify(content) : content);
    };
    const deny = () => respond(403, { error: '请从 Echo 的本机页面打开。' });
    const path = req.url.split('?')[0];
    if ('http://' + req.headers.host !== origin || (req.headers.origin && req.headers.origin !== origin))
      return deny();
    try {
      if (req.method === 'GET') {
        const name = path === '/' ? 'index.html' : path.slice(1);
        if (
          /^audio\/(cafe|meeting|friend|hotel|interview|free|conference)-(A1|A2|B1|B2|C1)-[0-9]\.(mp3|wav)$/.test(
            name,
          )
        ) {
          const audio = await readFile(new URL('../public/' + name, import.meta.url)).catch(() => null);
          if (!audio) return respond(404, { error: '没有这条音频' });
          const headers = {
            ...harden,
            'Cache-Control': 'private, max-age=3600',
            'Accept-Ranges': 'bytes',
            'Content-Type': name.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav',
          };
          const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
          if (!range) {
            res.writeHead(200, { ...headers, 'Content-Length': audio.length });
            return res.end(audio);
          }
          const start = Number(range[1]),
            end = Math.min(audio.length - 1, Number(range[2] || audio.length - 1));
          if (start > end) {
            res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + audio.length });
            return res.end();
          }
          res.writeHead(206, {
            ...headers,
            'Content-Length': end - start + 1,
            'Content-Range': 'bytes ' + start + '-' + end + '/' + audio.length,
          });
          return res.end(audio.subarray(start, end + 1));
        }
        if (!assets.has(name)) return respond(404, { error: '没有这个页面' });
        return respond(
          200,
          await readFile(new URL('../public/' + name, import.meta.url)),
          types[name.split('.').pop()],
        );
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['x-echo'] !== '1' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json'
      )
        return deny();
      const body = await readBody(req);
      if (path === '/api/boot') {
        const initial = seed;
        seed = {};
        return respond(200, { configured: Boolean(key), model, initial });
      }
      if (path === '/api/status') return respond(200, await coach.status(body.refresh === true));
      if (path === '/api/models') return respond(200, await catalog(body.refresh === true));
      if (path === '/api/token' || path === '/api/liveModels') {
        if (tokenBusy) return respond(429, { error: '正在连接，请稍候' });
        tokenBusy = true;
        try {
          const selected = liveOptions(body, key, model);
          return respond(
            200,
            path === '/api/liveModels'
              ? await liveModels(selected.key)
              : await mint(selected.key, selected.model),
          );
        } finally {
          tokenBusy = false;
        }
      }
      if (path === '/api/ask') {
        if (busy) return respond(409, { error: '另一个窗口正在对练，请稍后再试。' });
        busy = true;
        const abort = new AbortController();
        res.once('close', () => {
          if (!res.writableEnded) abort.abort();
        });
        try {
          return respond(200, await coach.ask(body, { signal: abort.signal }));
        } finally {
          busy = false;
        }
      }
      respond(404, { error: '没有这个接口' });
    } catch (e) {
      respond(e.code === 'invalid' ? 400 : 502, {
        error: e.publicMessage || '本机服务暂时无法响应，请重试。',
      });
    }
  });
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      origin = 'http://127.0.0.1:' + server.address().port;
      resolve();
    });
  });
  return { server, url: origin, close: () => server.close() };
}
