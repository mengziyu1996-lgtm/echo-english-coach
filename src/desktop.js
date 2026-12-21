import { pathToFileURL } from 'node:url';
import { CoachError, createCoach } from './index.js';
import { mintToken, createCatalog, liveOptions } from './server.js';
import { listLiveModels } from './live-models.js';
import { createGitHubSync } from './github-sync.js';

const maxBytes = 160000;
const maxFrame = 17 * 1024 * 1024;
const generic = '本机服务暂时无法响应，请重试。';

/** Private UTF-8 NDJSON channel to the desktop host. No HTTP listener or .env lookup. */
export function startDesktop({
  input = process.stdin,
  output = process.stdout,
  env = process.env,
  coach,
  request = fetch,
  catalog = createCatalog(),
  syncer = createGitHubSync(),
} = {}) {
  const key = env.ECHO_LIVE_KEY || env.GEMINI_API_KEY || '';
  const model = env.ECHO_LIVE_MODEL || 'gemini-live-1';
  let initial = env.ECHO_START_LIVE === '1' ? { live: true } : {};
  if (env.ECHO_NO_DAILY === '1') initial.daily = false;
  if (/^[a-z0-9][a-z0-9-]{0,38}$/i.test(env.ECHO_CONNECT_OWNER || ''))
    initial.syncOwner = env.ECHO_CONNECT_OWNER;
  const active = new Map();
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    for (const { controller } of active.values()) controller.abort();
    active.clear();
    input.destroy();
  }

  function send(message) {
    if (closed || output.destroyed) return;
    const line = JSON.stringify(message);
    if (!output.write(line + '\n')) input.pause();
  }
  const fail = (id, error) => send({ id, ok: false, error });

  async function dispatch(id, path, data) {
    if (path === 'cancel') {
      const pending = active.get(id);
      if (pending && !pending.controller.signal.aborted) {
        pending.controller.abort();
        fail(id, '已取消请求。');
      }
      return;
    }
    if (active.has(id)) return; // Never start a duplicate or settle the original twice.
    if (path === 'boot') {
      const result = { configured: Boolean(key), model, initial };
      initial = {};
      return send({ id, ok: true, result });
    }
    if (!['status', 'ask', 'token', 'models', 'liveModels', 'syncAccount', 'sync'].includes(path))
      return fail(id, '没有这个接口。');
    if (active.size >= 16) return fail(id, '请求过多，请稍后再试。');
    if (!['status', 'models'].includes(path) && [...active.values()].some((item) => item.path === path))
      return fail(id, path === 'ask' ? '已有练习正在生成，请稍候。' : '正在连接，请稍候。');

    const controller = new AbortController();
    const { signal } = controller;
    active.set(id, { controller, path });
    try {
      let result;
      if (path === 'syncAccount') result = await syncer.account({ signal });
      else if (path === 'sync')
        result = await syncer.sync(data.snapshot, {
          owner: data.owner,
          create: data.create === true,
          signal,
        });
      else if (path === 'models') {
        result = await catalog(data.refresh === true);
      } else if (path === 'token' || path === 'liveModels') {
        const selected = liveOptions(data, key, model);
        const call = (url, options) =>
          request(url, {
            ...options,
            signal: AbortSignal.any([signal, options.signal].filter(Boolean)),
          });
        result =
          path === 'token'
            ? await mintToken(selected.key, selected.model, call)
            : await listLiveModels(selected.key, call);
        if (result.token && result.token === key) return fail(id, generic);
      } else {
        coach ??= createCoach();
        result =
          path === 'ask' ? await coach.ask(data, { signal }) : await coach.status(data.refresh === true);
      }
      if (!signal.aborted) send({ id, ok: true, result });
    } catch (err) {
      if (signal.aborted) return;
      // Never serialize arbitrary exceptions, the request or child-process output.
      const message = err instanceof CoachError ? err.publicMessage : generic;
      const containsKey = [key, data.key].some(
        (k) => typeof k === 'string' && k.trim() && message.includes(k.trim()),
      );
      fail(id, containsKey ? generic : message);
    } finally {
      active.delete(id);
    }
  }

  function handle(line) {
    if (!line) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return fail(0, '请求格式有误。');
    }
    const { id, path, data = {} } = message ?? {};
    if (path !== 'sync' && length > maxBytes) return fail(0, '请求过长。');
    if (!Number.isSafeInteger(id) || id <= 0) return fail(0, '请求编号无效。');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(id, '请求格式有误。');
    void dispatch(id, path, data);
  }

  // Bound each individual frame before parsing it, even if no newline ever arrives.
  let buffer = '';
  let length = 0;
  function receive(chunk) {
    let start = 0;
    while (start < chunk.length && !closed) {
      const end = chunk.indexOf('\n', start);
      const piece = chunk.slice(start, end < 0 ? chunk.length : end);
      length += Buffer.byteLength(piece);
      if (length <= maxFrame) buffer += piece;
      if (end < 0) return;
      if (length > maxFrame) fail(0, '请求过长。');
      else handle(buffer.trim());
      buffer = '';
      length = 0;
      start = end + 1;
    }
  }
  input.on('end', close).on('close', close).on('error', close);
  output
    .on('error', close)
    .on('close', close)
    .on('drain', () => {
      if (!closed) input.resume();
    });
  send({ ready: true });
  input.setEncoding('utf8').on('data', receive);
  return { close };
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url))
  startDesktop();
