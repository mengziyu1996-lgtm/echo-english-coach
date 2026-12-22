import { node, button, show, toast, modal } from './ui.js';
import { readSnapshot, applySnapshot } from './progress-merge.js';

const settings = 'echo.sync.v1';
const login = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,38}$/i.test(value);
const timestamp = (n) =>
  new Date(n).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
export function initSync({ api, onSyncFlush, setSyncStatus }) {
  let owner = '',
    candidate = '',
    last = 0,
    error = '',
    pending = false,
    dirty = false,
    timer,
    checking = false;
  try {
    const config = JSON.parse(localStorage.getItem(settings));
    if (login(config?.owner)) {
      owner = config.owner;
      last = Number.isSafeInteger(config.last) ? config.last : 0;
    }
  } catch {}
  let finishing = false;
  const control = button('', open, 'syncControl');
  control.id = 'githubSync';
  control.setAttribute('aria-haspopup', 'dialog');
  const panel = node('div', 'syncPanel');
  function render() {
    setSyncStatus(
      pending || (!error && dirty) ? 'waiting' : error ? 'failed' : owner && last ? 'saved' : 'off',
    );
    const status = pending
      ? '正在同步…'
      : error
        ? '同步未完成'
        : !owner
          ? '未开启'
          : dirty
            ? '等待同步'
            : last
              ? '已同步 · ' + timestamp(last)
              : '待同步';
    control.replaceChildren(node('b', '', 'GitHub 同步'), node('span', '', status + '  ›'));
    control.classList.toggle('syncIssue', !!error);
    const detail = node('section', 'syncDetail');
    const label = node(
      'strong',
      '',
      checking
        ? '正在检查 GitHub CLI…'
        : owner
          ? status
          : candidate
            ? '已登录 @' + candidate
            : '连接 GitHub CLI',
    );
    label.setAttribute('role', 'status');
    detail.append(
      label,
      node(
        'div',
        '',
        owner || candidate
          ? (owner || candidate) + '/echo-english-progress'
          : '在两台电脑上用 gh auth login 登录同一个 GitHub 账号。',
      ),
    );
    if (owner && last && (error || pending || dirty))
      detail.append(node('small', '', '上次成功同步 · ' + timestamp(last)));
    if (error) {
      const note = node('p', 'syncError', error);
      note.setAttribute('role', 'alert');
      detail.append(note);
    }
    panel.replaceChildren(
      detail,
      node(
        'p',
        '',
        '通过个人私有仓库合并单词、复习曲线、每日计划、学习打卡和内置阅读题成绩。首次连接会按需创建仓库。',
      ),
      node(
        'p',
        '',
        '听力分析只同步练习标识、类别和结果。复述原文、录音、凭据、对话、作文、收藏、每日题目和模型设置不参与同步。',
      ),
      node(
        'small',
        '',
        owner
          ? '启动时和学习后自动同步。离线时保存在本机，联网后重试。关闭同步会保留本机和仓库里的进度。'
          : '另一台电脑也需要在「打卡」中开启同步。',
      ),
    );
    const actions = node('div', 'syncActions');
    if (owner) {
      const disable = button('关闭同步', disconnect, 'link');
      disable.disabled = pending;
      disable.id = 'syncDisable';
      actions.append(disable);
    }
    const confirm = button(
      pending ? '同步中…' : owner ? '立即同步' : candidate ? '开启同步' : '检查登录',
      () => {
        if (!owner && !candidate) return checkAccount();
        void sync(!owner, true);
      },
      'primary',
    );
    confirm.disabled = pending || checking;
    confirm.id = 'syncNow';
    actions.append(confirm);
    panel.append(actions);
  }
  function open() {
    render();
    show('GitHub 同步', panel);
    modal.scrollTop = 0;
    if (!owner && !pending) void checkAccount();
  }
  async function checkAccount() {
    if (checking) return;
    checking = true;
    candidate = '';
    error = '';
    render();
    try {
      const result = await api('syncAccount');
      if (!login(result?.owner)) throw new Error();
      candidate = result.owner;
    } catch (e) {
      error = e.publicMessage || '无法确认登录账号，请检查 GitHub CLI。';
    } finally {
      checking = false;
      render();
    }
  }
  function disconnect() {
    if (pending) return;
    try {
      localStorage.removeItem(settings);
    } catch {
      return toast('无法保存设置，请检查本机存储。');
    }
    clearTimeout(timer);
    last = 0;
    dirty = false;
    owner = candidate = error = '';
    render();
    toast('已关闭此电脑的同步，学习记录已保留。');
  }
  function schedule(delay = 12000) {
    if (!owner || pending) return;
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), delay);
  }
  async function sync(create = false, manual = false) {
    const account = owner || candidate;
    if (pending || checking || !account || (!owner && !create)) return;
    clearTimeout(timer);
    pending = true;
    error = '';
    dirty = false;
    render();
    try {
      const snapshot = readSnapshot(localStorage);
      const response = await api('sync', { owner: account, create, snapshot });
      if (response?.owner !== account || !response.snapshot) throw new Error();
      const applied = applySnapshot(localStorage, response.snapshot);
      if (applied.changed) document.dispatchEvent(new Event('echo-sync-applied'));
      const when = Date.now();
      localStorage.setItem(settings, JSON.stringify({ owner: account, last: when }));
      last = when;
      owner = account;
      dirty = applied.dirty;
      if (manual) toast(dirty ? '已合并，两次同步之间的新进度稍后上传。' : '学习进度已同步');
    } catch (e) {
      error = e.publicMessage || '进度未同步，请检查本机记录格式和可用空间。';
      if (manual || create) toast(error);
    } finally {
      pending = false;
      render();
      if (dirty && !error) schedule(finishing ? 0 : 12000);
    }
  }
  function start(initialOwner) {
    if (!owner && login(initialOwner)) candidate = initialOwner;
    if (owner || candidate) void sync(!owner);
  }
  onSyncFlush(() => {
    finishing = true;
    if (!pending && dirty && owner) void sync();
    else render();
  });
  document.addEventListener('echo-sync-change', () => {
    if ((!owner && !pending) || dirty) return;
    dirty = true;
    render();
    // Batch sustained practice into occasional commits even during long sessions.
    schedule(Math.max(12000, last + 30000 - Date.now()));
  });
  window.addEventListener('online', () => schedule(1000));
  window.addEventListener('focus', () => {
    if (Date.now() - last > 60000) schedule(1500);
  });
  setInterval(() => {
    if (!document.hidden && owner && !pending && Date.now() - last >= 240000) void sync();
  }, 300000);
  render();
  return { control, start };
}
