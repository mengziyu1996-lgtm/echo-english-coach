// Desktop requests stay inside the WebView2 host and its private stdin/stdout pipe.
const host = location.origin === 'https://echo.english.example' ? window.chrome?.webview : null;
export const isDesktop = Boolean(host);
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
    const timer = setTimeout(cancel, path === 'ask' ? 195000 : 25000);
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
