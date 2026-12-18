import { $, node, button, show, modal, toast } from './ui.js';
import { validModelId } from './model-id.js';

const storage = 'echo.modelPreferences.v1';
const ids = ['codex', 'claude', 'gemini', 'ollama'];
const names = {
  ollama: 'Ollama',
  auto: '自动调度',
  codex: 'Codex',
  claude: 'Claude Code',
  gemini: 'Gemini',
};
const aliases = { sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku' };
const custom = ':custom';
const label = (id) => (Object.hasOwn(aliases, id) ? aliases[id] : id);
const missing = '默认模型';
export function providerLabel(provider, model) {
  return model && model !== missing ? provider + ' · ' + label(model) : provider;
}

export function preferences() {
  let raw;
  try {
    raw = JSON.parse(localStorage.getItem(storage));
  } catch {}
  const route = ids.includes(raw?.route) ? raw.route : 'auto';
  const models = {};
  for (const id of ids)
    if (raw?.models?.[id] && validModelId(id, raw.models[id])) models[id] = raw.models[id];
  return { route, models, live: raw?.live && validModelId('live', raw.live) ? raw.live : '' };
}
function save(state) {
  try {
    localStorage.setItem(
      storage,
      JSON.stringify({ route: state.route, models: state.models, live: state.live }),
    );
    return true;
  } catch {
    return false;
  }
}
export function routeTitle(route, models) {
  if (route === 'auto') return '模型 · 自动';
  if (route === 'ollama') return models.ollama ? '本地 · ' + models.ollama : '本地 · Ollama';
  return models[route] ? label(models[route]) : '模型 · ' + names[route];
}
function options(select, id, items, defaultName, current) {
  const choices = [...new Set([...(items || []), current])].filter(
    (v) => v && v !== custom && validModelId(id, v),
  );
  select.replaceChildren(
    new Option(defaultName && defaultName !== missing ? '默认 · ' + label(defaultName) : '默认模型', ''),
  );
  for (const model of choices) select.add(new Option(label(model), model));
  select.add(new Option('手动输入模型 ID…', custom));
  select.value = current || '';
}
function quota(pool) {
  if (!pool) return '正在读取额度…';
  if (pool.id === 'ollama')
    return (
      { ready: '本地运行 · 仅此电脑', empty: '本机暂无模型', missing: '请启动 Ollama' }[pool.status] ||
      '本地服务不可用'
    );
  if (pool.cooldown > Date.now()) return '冷却至 ' + new Date(pool.cooldown).toLocaleTimeString();
  if (pool.windows?.length) {
    return pool.windows
      .map(
        (w) =>
          (w.label === 'weekly' ? '本周' : w.label) +
          ' 剩余 ' +
          (w.remaining > 0 && w.remaining < 0.01 ? '<1' : Math.round(w.remaining * 100)) +
          '%',
      )
      .join(' · ');
  }
  return (
    {
      ready: pool.id === 'claude' ? '已登录，余量未知' : '已安装，余量未知',
      missing: '未安装',
      auth: '需要登录',
      unknown: '暂未读到额度',
    }[pool.status] || '余量未知'
  );
}
export function openModels({ api, state, onApply }) {
  let selected = state.route;
  const root = node('div', 'modelPanel');
  const rows = {};
  const explanation = node(
    'p',
    'modelHelp',
    '自动调度只在三路云端服务间切换。选择 Ollama 后，文字练习仅使用本机模型，Gemini Live 仍单独联网。',
  );
  const refresh = button('刷新列表', () => load(true), 'link', 'restart');
  refresh.id = 'refreshModels';
  const head = node('div', 'between modelIntro');
  const hint = node('small', '', '文字练习 · 选择入口和模型');
  head.append(hint, refresh);
  root.append(head);
  const saveButton = button('保存选择', commit, 'primary', 'check');
  saveButton.id = 'saveModels';
  const footer = node('div', 'modelBottom');
  const reset = button(
    '恢复默认',
    () => {
      for (const id of ids) {
        const row = rows[id];
        row.select.value = '';
        row.input.value = '';
        row.input.hidden = true;
      }
      choose('auto');
    },
    'link',
    'restart',
  );
  footer.append(reset, saveButton);
  const feedback = node('div', 'modelError');
  feedback.setAttribute('role', 'alert');
  function choose(route) {
    selected = route;
    for (const [id, row] of Object.entries(rows)) {
      row.box.classList.toggle('selected', id === route);
      row.button.setAttribute('aria-pressed', String(id === route));
    }
    feedback.textContent = '';
    saveButton.textContent = route === 'auto' ? '保存自动调度' : '使用 ' + names[route];
  }
  for (const id of ['auto', ...ids]) {
    const box = node('div', 'modelRow');
    const pick = button('', () => choose(id), 'route modelPick');
    pick.dataset.provider = id;
    const title = node('span', 'modelTitle', names[id]);
    const info = node('small', 'modelQuota', id === 'auto' ? '按余量选择，失败时切换' : quota());
    pick.append(node('i', 'modelDot'), title, info);
    const row = (rows[id] = { box, button: pick, info });
    box.append(pick);
    if (id !== 'auto') {
      const field = node('div', 'modelField');
      const select = (row.select = node('select'));
      select.id = 'model-' + id;
      select.setAttribute('aria-label', names[id] + ' 模型');
      const input = (row.input = node('input'));
      input.placeholder = '输入 ' + names[id] + ' 模型 ID';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.maxLength = 96;
      input.setAttribute('aria-label', names[id] + ' 自定义模型 ID');
      input.hidden = true;
      row.items = id === 'claude' ? Object.keys(aliases) : [];
      options(select, id, row.items, '', state.models[id]);
      select.onchange = () => {
        choose(id);
        input.hidden = select.value !== custom;
        if (!input.hidden) input.focus();
      };
      input.oninput = () => choose(id);
      input.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) commit();
      };
      field.append(select, input);
      box.append(field);
    }
    root.append(box);
  }
  root.append(explanation, feedback, footer);
  choose(selected);
  show('模型与额度', root);
  function commit() {
    const models = {};
    for (const id of ids) {
      const row = rows[id];
      const manual = row.select.value === custom;
      const value = manual ? row.input.value.trim() : row.select.value;
      if (
        (manual && !value) ||
        !validModelId(id === 'gemini' && row.pool?.cli === 'agy' ? 'agy' : id, value)
      ) {
        feedback.textContent = '请检查 ' + names[id] + ' 模型 ID，或选择默认模型。';
        (manual ? row.input : row.select).focus();
        return;
      }
      if (value) models[id] = value;
    }
    state.models = models;
    state.route = selected;
    const persisted = save(state);
    onApply();
    modal.close();
    toast(
      persisted
        ? selected === 'auto'
          ? '已保存，按余量自动调度'
          : '已选择 ' + providerLabel(names[selected], models[selected])
        : '设置只在本次运行中生效。',
    );
  }
  async function load(force = false) {
    refresh.disabled = true;
    refresh.lastChild.textContent = '读取中…';
    const redraw = (id) => {
      const row = rows[id];
      options(row.select, id, row.items, row.pool?.model, row.select.value);
    };
    const status = api('status', { refresh: force })
      .then((data) => {
        if (!root.isConnected) return;
        rows.auto.info.textContent = data.next ? '下一轮优先 ' + names[data.next] : '暂无可用入口';
        for (const pool of data.pools) {
          const row = rows[pool.id];
          if (!row) continue;
          row.pool = pool;
          row.info.textContent = quota(pool);
          row.info.title = [
            pool.cli,
            ...pool.windows
              .filter((w) => w.resetAt)
              .map((w) => w.label + ' 重置于 ' + new Date(w.resetAt).toLocaleString()),
          ].join(' · ');
          redraw(pool.id);
        }
      })
      .catch(() => {
        for (const id of ids) rows[id].info.textContent = '额度暂不可用';
      });
    const catalog = api('models', { refresh: force })
      .then((data) => {
        if (!root.isConnected) return;
        for (const id of ids) {
          const row = rows[id];
          if (data[id]?.length) row.items = data[id];
          redraw(id);
        }
      })
      .catch(() => {
        hint.textContent = '列表暂不可用，可手动输入模型 ID';
      });
    await Promise.all([status, catalog]);
    if (!root.isConnected) return;
    refresh.disabled = false;
    refresh.lastChild.textContent = '刷新列表';
  }
  load();
}

export function livePicker({ api, state, getBoot }) {
  const select = $('#liveModel'),
    input = $('#liveCustom'),
    key = $('#liveKey'),
    fetchButton = $('#loadLiveModels'),
    note = $('#liveModelHint');
  let available = [],
    pending,
    initial = true;
  function refresh() {
    const current = initial ? state.live : select.value;
    initial = false;
    options(select, 'live', available, getBoot().model || 'gemini-live-1', current);
  }
  function value() {
    return select.value === custom ? input.value.trim() : select.value;
  }
  function store() {
    const model = value();
    if ((select.value === custom && !model) || !validModelId('live', model)) {
      note.textContent = '请输入以 gemini- 开头的实时语音模型 ID。';
      return false;
    }
    if (state.live !== model) {
      state.live = model;
      note.textContent = save(state) ? '已保存语音模型。' : '语音模型仅本次生效。';
    }
    return true;
  }
  select.onchange = () => {
    input.hidden = select.value !== custom;
    if (!input.hidden) {
      input.focus();
      note.textContent = '请使用支持双向音频的模型。';
    } else {
      input.value = '';
      note.textContent = '';
      store();
    }
  };
  input.onchange = store;
  input.oninput = () => {
    note.textContent = '';
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && store()) input.blur();
  };
  fetchButton.onclick = async () => {
    if (pending) return;
    if (!key.value.trim() && !getBoot().configured) {
      note.textContent = '请先填写 Gemini API 密钥。';
      key.focus();
      return;
    }
    pending = new AbortController();
    const signal = pending.signal;
    fetchButton.disabled = true;
    note.textContent = '正在向 Google 查询实时模型…';
    try {
      const result = await api('liveModels', key.value.trim() ? { key: key.value.trim() } : {}, signal);
      if (signal.aborted) return;
      available = result.live;
      refresh();
      note.textContent = available.length
        ? '已读取 ' + available.length + ' 个实时模型。'
        : '未列出实时模型，可以手动输入 ID。';
    } catch (e) {
      if (!signal.aborted) note.textContent = e.publicMessage || '暂时无法读取模型。';
    } finally {
      if (!signal.aborted) {
        pending = null;
        fetchButton.disabled = false;
      }
    }
  };
  function cancel() {
    pending?.abort();
    pending = null;
    fetchButton.disabled = false;
    note.textContent = '';
  }
  refresh();
  return {
    refresh,
    cancel,
    confirm() {
      cancel();
      if (!store()) {
        input.focus();
        return false;
      }
      return true;
    },
  };
}
