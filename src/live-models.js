import { CoachError } from './providers.js';
import { validModelId } from '../public/model-id.js';

// The Models API describes capabilities, not which turns a project can afford.
// Query it only on request. Never follow redirects with the user's API key.
export async function listLiveModels(key, request = fetch) {
  if (typeof key !== 'string' || !key.trim() || key.length >= 512 || /[\r\n]/.test(key))
    throw new CoachError('key', '请先填写 Gemini API 密钥。');
  key = key.trim();
  const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
  url.searchParams.set('pageSize', '1000');
  const signal = AbortSignal.timeout(12000);
  const ids = new Set();
  const pages = new Set();
  for (let page = 0; page < 4; page++) {
    let response, data;
    try {
      response = await request(url.href, {
        method: 'GET',
        headers: { 'x-goog-api-key': key },
        redirect: 'error',
        signal,
      });
      if (response.ok) data = await response.json();
    } catch {
      throw new CoachError('live', '读取 Live 模型失败，请检查网络后重试。');
    }
    if (response.status === 429) throw new CoachError('quota', 'Google 请求过于频繁，请稍后再试。');
    if (!response.ok) throw new CoachError('live', '无法查询 Live 模型，请检查 API 密钥和项目权限。');
    if (!Array.isArray(data?.models)) throw new CoachError('live', 'Google 没有返回有效的模型列表。');
    for (const model of data.models) {
      const methods = model?.supportedGenerationMethods;
      const name = model?.name;
      if (
        Array.isArray(methods) &&
        methods.some((method) => typeof method === 'string' && /^bidiGenerateContent$/i.test(method)) &&
        typeof name === 'string' &&
        name.startsWith('models/gemini-') &&
        validModelId('live', name.slice(7)) &&
        !name.includes(key)
      )
        ids.add(name.slice('models/'.length));
    }
    const token = data.nextPageToken;
    if (!token) break;
    if (typeof token !== 'string' || token.length > 4096 || token.includes(key) || pages.has(token))
      break;
    pages.add(token);
    url.searchParams.set('pageToken', token);
  }
  return { live: [...ids] };
}
