// Desktop requests stay inside the WebView2 host and its private stdin/stdout pipe.
const host = location.origin === 'https://echo.english.example' ? window.chrome?.webview : null;
export const isDesktop = Boolean(host);
export function onSyncFlush(callback) {
  host?.addEventListener('message', ({ data }) => {
    if (data === 'echo:sync:flush') callback();
  });
}
export function setSyncStatus(status) {
  if (['waiting', 'saved', 'failed', 'off'].includes(status)) host?.postMessage('echo:sync:' + status);
}
// Unlike the SDK requests below, these two verbs stay inside the native window.
// Never route a launch through HTTP or the Node worker.
export function bindGeminiWake(callback) {
  if (!host) return;
  host.addEventListener('message', (e) => {
    if (e.data === 'echo:gemini:wake') callback();
  });
  host.postMessage('echo:gemini:ready');
}
export function geminiApp(action) {
  if (!host || !['open', 'check'].includes(action)) return Promise.resolve('unavailable');
  return new Promise((resolve) => {
    const prefix = 'echo:gemini:' + action + ':';
    function finish(status) {
      clearTimeout(timer);
      host.removeEventListener('message', receive);
      resolve(status);
    }
    function receive({ data }) {
      if (typeof data === 'string' && data.startsWith(prefix)) finish(data.slice(prefix.length));
    }
    const timer = setTimeout(() => finish('failed'), 12000);
    host.addEventListener('message', receive);
    try {
      host.postMessage('echo:gemini:' + action);
    } catch {
      finish('failed');
    }
  });
}
const pending = new Map();
let seq = 0;
const failure = (text) => Object.assign(new Error(text), { publicMessage: text });
const offline = '后台服务不可用。请检查 Node.js 22.14 或更高版本，然后重启 Echo。内置课程仍可使用。';
if (host) {
  host.addEventListener('message', (e) => {
    const msg = e.data;
    if (msg?.offline) {
      for (const [, f] of pending) f({ ok: false, error: offline });
    } else pending.get(msg?.id)?.(msg);
  });
}
export function desktopRequest(path, data, signal) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const finish = (msg) => {
      pending.delete(id);
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (msg.ok) resolve(msg.result);
      else reject(failure(msg.error || '请求失败。'));
    };
    function cancel() {
      host.postMessage({ id, path: 'cancel' });
      finish({ ok: false, error: signal?.aborted ? '已取消。' : '后台响应超时，请重试。' });
    }
    const timer = setTimeout(cancel, path === 'ask' ? 195000 : path === 'sync' ? 120000 : 25000);
    if (signal?.aborted) return cancel();
    pending.set(id, finish);
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      host.postMessage({ id, path, data });
    } catch {
      finish({ ok: false, error: offline });
    }
  });
}
