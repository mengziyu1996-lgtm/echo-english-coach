import { localDay, moveDay } from './days.js';
import { levels, lessons } from './lessons.js';

const settingsKey = 'echo.daily.settings.v1';
const storageKey = 'echo.daily.v1';
const scenes = Object.keys(lessons);
const everyday = scenes.filter((s) => s !== 'conference');
const text = (value) => typeof value === 'string' && value.trim() && value.length <= 1500;
const exercise = (e) =>
  Array.isArray(e?.lines) &&
  e.lines.length >= 2 &&
  e.lines.length <= 6 &&
  e.lines.every((p) => Array.isArray(p) && p.length === 2 && p.every(text)) &&
  text(e.question) &&
  text(e.why) &&
  Array.isArray(e.options) &&
  e.options.length === 3 &&
  e.options.every(text) &&
  [0, 1, 2].includes(e.answer);

function validPack(item) {
  return (
    item &&
    /^\d{4}-\d\d-\d\d$/.test(item.day) &&
    moveDay(item.day, 0) === item.day &&
    scenes.includes(item.scene) &&
    Object.hasOwn(levels, item.level) &&
    ['codex', 'gemini', 'claude', 'ollama'].includes(item.provider) &&
    text(item.model) &&
    exercise(item) &&
    exercise(item.reading) &&
    text(item.reading.title) &&
    text(item.writing?.title) &&
    text(item.writing?.task) &&
    text(item.conversation?.text) &&
    text(item.conversation?.hint)
  );
}

// Rotate by civil date, not by elapsed hours, including on daylight saving days.
export function sceneFor(day, track = 'everyday') {
  if (track === 'conference') return 'conference';
  const index = Date.parse(day + 'T00:00:00Z') / 86400000;
  return everyday[((index % everyday.length) + everyday.length) % everyday.length];
}

// Both native and web transports allow only one coach request at a time.
// Cancelled queued requests never reach a provider.
export function queueCoach(send) {
  let tail = Promise.resolve();
  return (data, signal) => {
    const result = tail.then(() => {
      signal?.throwIfAborted();
      return send(data, signal);
    });
    tail = result.catch(() => {});
    if (!signal) return result;
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      result.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
    });
  };
}

export function createDaily({
  ask,
  enabledByDefault,
  getFocus = () => [],
  getRoute,
  today = localDay,
  store = () => window.localStorage,
  lock = (fn) => (globalThis.navigator?.locks ? navigator.locks.request(storageKey, fn) : fn()),
}) {
  function read(key) {
    try {
      return JSON.parse(store().getItem(key));
    } catch {
      return null;
    }
  }
  function save(key, value) {
    try {
      store().setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  const prefs = read(settingsKey);
  let enabled = typeof prefs?.enabled === 'boolean' ? prefs.enabled : enabledByDefault;
  let level = Object.hasOwn(levels, prefs?.level) ? prefs.level : 'B1';
  let track = prefs?.track === 'everyday' ? 'everyday' : 'conference';
  const listeners = new Set();
  let state = { day: today(), status: enabled ? 'idle' : 'off', pack: null, level, enabled, track };
  let pending;
  function publish(change) {
    state = { ...state, ...change, level, enabled, track };
    for (const fn of listeners) fn(state);
  }
  function configure(on, difficulty = level, course = track) {
    if (!Object.hasOwn(levels, difficulty) || !['everyday', 'conference'].includes(course)) return false;
    level = difficulty;
    track = course;
    enabled = on;
    const saved = save(settingsKey, { enabled, level, track });
    if (!enabled && pending) {
      pending.token.abort();
      pending = null;
    }
    publish({
      status: state.pack ? 'ready' : !enabled ? 'off' : state.status === 'off' ? 'idle' : state.status,
    });
    return saved;
  }
  async function generate(day, token, retry) {
    const { signal } = token;
    if (signal.aborted) return;
    const cache = read(storageKey);
    const history = Array.isArray(cache?.packs) ? cache.packs.filter(validPack).slice(0, 7) : [];
    const existing = history.find((p) => p.day === day);
    if (existing) return publish({ pack: existing, status: 'ready' });
    if (!enabled && !retry) return publish({ status: 'off' });
    // Mark attempts before the request. A refresh, a second window or a
    // network error must not silently spend another day's worth of quota.
    if (!retry && cache?.attempt === day) {
      return publish({ status: 'failed', error: '今天已尝试更新，未保存完整练习。可以手动重试。' });
    }
    const marked = save(storageKey, { packs: history, attempt: day });
    if (!marked && !retry) {
      return publish({
        status: 'failed',
        error: '无法保存到本机，已暂停自动出题。手动生成的练习仅本次有效。',
      });
    }
    const route = getRoute();
    const scene = sceneFor(day, track);
    const difficulty = level;
    const avoid = history
      .filter((p) => p.day !== day)
      .slice(0, 5)
      .map((p) => p.lines[0][0]);
    publish({ status: 'loading', route, difficulty });
    if (signal.aborted) return;
    const focus = getFocus();
    const result = await ask(
      { mode: 'daily', route, scene, level: difficulty, day, avoid, ...(focus.length && { focus }) },
      signal,
    );
    if (signal.aborted) return;
    const pack = { ...result, day, scene, level: difficulty };
    if (!validPack(pack)) throw Error('Invalid daily lesson');
    const saved = save(storageKey, { packs: [pack, ...history].slice(0, 7), attempt: day });
    if (today() === day) publish({ pack, status: 'ready', volatile: !saved });
  }
  function refresh(retry = false) {
    const day = today();
    if (pending?.day === day) return pending.promise;
    if (state.day === day && (state.pack || (!retry && state.status === 'failed'))) return;
    pending?.token.abort();
    const token = new AbortController();
    const active = (pending = { day, token });
    active.promise = Promise.resolve()
      .then(() => lock(() => generate(day, token, retry)))
      .catch((err) => {
        if (!token.signal.aborted)
          publish({
            status: 'failed',
            error: err.publicMessage || '未能生成完整的练习，请检查所选模型后重试。',
          });
      })
      .finally(() => {
        if (pending !== active) return;
        pending = null;
        if (today() !== day) return refresh();
      });
    publish({ day, pack: null, status: enabled || retry ? 'idle' : 'off', error: '', volatile: false });
    return active.promise;
  }
  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    configure,
    refresh,
    close() {
      pending?.token.abort();
      pending = null;
    },
  };
}
