import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync, gunzipSync } from 'node:zlib';
import { mergeProgress } from '../public/progress-merge.js';
import { CoachError } from './providers.js';

const execute = promisify(execFile);
const invokeGh = (args, options) => execute(binary(), args, options);
const repoName = 'echo-english-progress';
const fileName = 'progress.json.gz';
const maxContent = 1_000_000;
const maxJson = 16 * 1024 * 1024;
const shaPattern = /^[a-f0-9]{40}$/;
const loginError = '请用 gh auth login 登录 github.com 后再同步。';
const remoteError = '无法验证远端进度文件，已停止同步。';
const repoError = '同步仓库必须是当前账号名下独立的私有仓库。';
const conflictError = '另一台设备正在更新进度，请稍后重试。';
const fail = (message) => {
  throw new CoachError('sync', message);
};

function binary() {
  const windows = process.platform === 'win32';
  const dirs = (process.env.PATH || '').split(delimiter).map((s) => s.replace(/^"|"$/g, ''));
  if (windows) dirs.push(join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI'));
  const path = dirs
    .filter(isAbsolute)
    .map((dir) => join(dir, windows ? 'gh.exe' : 'gh'))
    .find((p) => statSync(p, { throwIfNoEntry: false })?.isFile());
  return path || fail('请安装 GitHub CLI 并登录 github.com 后再同步。');
}

// Only the account selected in gh should be used, even from a shell with CI tokens.
async function runGh({ method, path, body, signal }, gh) {
  const env = {
    ...process.env,
    GH_HOST: 'github.com',
    GH_PROMPT_DISABLED: '1',
    GH_NO_UPDATE_NOTIFIER: '1',
    GH_NO_EXTENSION_UPDATE_NOTIFIER: '1',
    NO_COLOR: '1',
  };
  for (const key of Object.keys(env)) {
    if (/^(GH_TOKEN|GITHUB_TOKEN|GH_DEBUG|GH_FORCE_TTY)$/i.test(key)) delete env[key];
  }
  const args = ['api', '--hostname', 'github.com', '--method', method, '--include', path];
  if (body) args.push('--input', '-');
  const pending = gh(args, {
    env,
    signal,
    shell: false,
    windowsHide: true,
    timeout: 20_000,
    maxBuffer: 2_000_000,
    encoding: 'utf8',
  });
  pending.child.stdin?.on('error', () => {}).end(body ? JSON.stringify(body) : undefined);
  let output;
  try {
    output = (await pending).stdout;
  } catch (error) {
    // gh exits nonzero for HTTP errors. Never expose its raw output, even on auth errors.
    const failure =
      /^HTTP\/\S+ ([45]\d\d)\b/.exec(error.stdout) || /\(HTTP ([45]\d\d)\)\s*$/.exec(error.stderr);
    if (error.code === 1 && failure) return { status: Number(failure[1]) };
    if (error.code === 4) fail(loginError);
    throw error;
  }
  const match = /^HTTP\/\S+ (\d{3})\b[\s\S]*?\r?\n\r?\n/.exec(output);
  if (!match) fail('无法识别 GitHub CLI 响应，请检查版本后重试。');
  return { status: Number(match[1]), data: JSON.parse(output.slice(match[0].length)) };
}

function checkRepository(repo, owner, expectedId) {
  if (
    repo?.private !== true ||
    repo.fork !== false ||
    repo.owner?.login !== owner ||
    repo.name !== repoName ||
    !Number.isSafeInteger(repo.id) ||
    repo.id <= 0 ||
    (expectedId && repo.id !== expectedId) ||
    (repo.visibility && repo.visibility !== 'private') ||
    repo.archived ||
    repo.disabled ||
    !repo.default_branch
  )
    fail(repoError);
  return repo;
}

function checkFile(file) {
  if (
    file?.type !== 'file' ||
    file.path !== fileName ||
    file.name !== fileName ||
    !shaPattern.test(file.sha) ||
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size >= maxContent ||
    file.target ||
    file.submodule_git_url
  )
    fail(remoteError);
}

function unpack(file) {
  checkFile(file);
  if (file.encoding !== 'base64' || typeof file.content !== 'string') fail(remoteError);
  const encoded = file.content.replace(/[\r\n]/g, '');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length !== file.size || bytes.toString('base64') !== encoded) fail(remoteError);
  try {
    const json = gunzipSync(bytes, { maxOutputLength: maxJson });
    const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
    if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) return snapshot;
  } catch {}
  fail(remoteError);
}

function pack(json) {
  if (Buffer.byteLength(json) > maxJson) fail('学习记录过大，无法同步。');
  const bytes = gzipSync(json);
  if (bytes.length >= maxContent) fail('压缩后的进度达到 1 MB，已停止同步。');
  return bytes.toString('base64');
}

export function createGitHubSync({
  gh = invokeGh,
  run = (req) => runGh(req, gh),
  merge = mergeProgress,
} = {}) {
  async function request(signal, method, path, body, allowed = []) {
    if (signal?.aborted) fail('同步已取消。');
    let result;
    try {
      result = await run({ method, path, body, signal });
    } catch (e) {
      if (signal?.aborted) fail('同步已取消。');
      if (e instanceof CoachError) throw e;
      fail('无法连接 GitHub，请检查网络和 GitHub CLI 登录状态。');
    }
    if (signal?.aborted) fail('同步已取消。');
    const status = result?.status;
    if (status === 401) fail(loginError);
    if (status === 403) fail('GitHub 拒绝了请求，请检查私有仓库权限或稍后重试。');
    if (status !== 200 && status !== 201 && !allowed.includes(status))
      fail('GitHub 请求失败，请检查私有仓库和网络后重试。');
    return result;
  }

  async function account({ signal } = {}) {
    const { data } = await request(signal, 'GET', 'user');
    const owner = data?.login;
    if (typeof owner !== 'string' || !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(owner))
      fail(loginError);
    return { owner };
  }

  async function sync(snapshot, { owner, create = false, signal } = {}) {
    const verifyAccount = async () => {
      if ((await account({ signal })).owner !== owner)
        fail('GitHub 登录账号与绑定账号不一致，已停止同步。');
    };
    await verifyAccount();
    const base = `repos/${owner}/${repoName}`;
    const get = async (path) => (await request(signal, 'GET', base + path)).data;
    const combine = (remote) => {
      try {
        return merge(snapshot, remote);
      } catch {
        fail('学习记录格式不兼容或已损坏，已停止同步。');
      }
    };
    const local = combine(null);
    let result = await request(signal, 'GET', base, undefined, [404]);
    if (result.status === 404) {
      if (create !== true) fail('找不到私有同步仓库，请检查账号和仓库权限。');
      await verifyAccount();
      result = await request(
        signal,
        'POST',
        'user/repos',
        { name: repoName, private: true, auto_init: false },
        [422],
      );
      if (result.status === 422) result = await request(signal, 'GET', base);
    }
    let repo = checkRepository(result.data, owner);
    let seenFile = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const branches = await get('/branches?per_page=2');
      if (
        !Array.isArray(branches) ||
        branches.length > 1 ||
        (branches.length &&
          (branches[0]?.name !== repo.default_branch || !shaPattern.test(branches[0]?.commit?.sha)))
      )
        fail('同名仓库包含其他分支，已停止同步。');
      let remote = null;
      let sha;
      if (branches.length) {
        const ref = '?ref=' + branches[0].commit.sha;
        const files = await get('/contents' + ref);
        if (!Array.isArray(files) || files.length !== 1 || files[0]?.path !== fileName)
          fail('同名仓库含有其他内容，已停止同步。');
        checkFile(files[0]);
        const file = await get('/contents/' + fileName + ref);
        if (files[0].sha !== file?.sha) fail(remoteError);
        remote = unpack(file);
        sha = file.sha;
        seenFile = true;
      } else if (seenFile || create !== true) {
        fail('远端进度文件缺失，已停止同步。');
      }
      const merged = remote ? combine(remote) : local;
      const json = JSON.stringify(merged);
      if (remote && json === JSON.stringify(remote)) return { owner, snapshot: merged };
      const content = pack(json);
      await verifyAccount();
      const current = checkRepository(await get(''), owner, repo.id);
      if (current.default_branch !== repo.default_branch) fail(repoError);
      const write = await request(
        signal,
        'PUT',
        base + '/contents/' + fileName,
        {
          message: 'Sync Echo progress',
          content,
          ...(sha ? { sha, branch: repo.default_branch } : {}),
        },
        [409, 422],
      );
      if (write.status === 200 || write.status === 201) return { owner, snapshot: merged };
      repo = checkRepository(await get(''), owner, repo.id);
    }
    fail(conflictError);
  }

  return { account, sync };
}
