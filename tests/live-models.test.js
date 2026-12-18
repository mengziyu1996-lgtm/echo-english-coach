import test from 'node:test';
import assert from 'node:assert/strict';
import { listLiveModels } from '../src/live-models.js';
import { CoachError } from '../src/providers.js';

const key = 'mock-secret';
const model = (name, method = 'bidiGenerateContent') => ({
  name: 'models/' + name,
  supportedGenerationMethods: [method],
});

test('Live discovery uses the authenticated models endpoint, without sending prompts or URL secrets', async () => {
  const requests = [];
  const result = await listLiveModels('  ' + key + '  ', async (url, options) => {
    requests.push({ url: new URL(url), options });
    return Response.json(
      requests.length === 1
        ? {
            models: [
              model('gemini-test-audio'),
              model('gemini-live-fake', 'generateContent'),
              model('other-provider'),
              model('gemini-../unsafe'),
              model('gemini-' + key),
              null,
              { name: 'models/gemini-test', supportedGenerationMethods: 'bidiGenerateContent' },
            ],
            nextPageToken: 'next+page?&a=1',
          }
        : {
            models: [model('gemini-test-audio'), model('gemini-2.0-test', 'BidiGenerateContent')],
          },
    );
  });
  assert.deepEqual(result, { live: ['gemini-test-audio', 'gemini-2.0-test'] });
  assert.equal(requests.length, 2);
  for (const { url, options } of requests) {
    assert.equal(url.origin + url.pathname, 'https://generativelanguage.googleapis.com/v1beta/models');
    assert.equal(url.searchParams.get('pageSize'), '1000');
    assert.ok(!url.href.includes(key));
    assert.equal(options.headers['x-goog-api-key'], key);
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.signal, requests[0].options.signal);
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(requests[0].url.searchParams.get('pageToken'), null);
  assert.equal(requests[1].url.searchParams.get('pageToken'), 'next+page?&a=1');
});

test('Live model listing bounds pagination and does not forward reflected credentials', async () => {
  for (const [next, limit] of [
    [() => key, 1],
    [() => 'stuck', 2],
    [(n) => 'page' + n, 4],
  ]) {
    let count = 0;
    const result = await listLiveModels(key, async () => {
      count++;
      return Response.json({ models: [], nextPageToken: next(count) });
    });
    assert.deepEqual(result, { live: [] });
    assert.equal(count, limit);
  }
});

test('Live model listing fails safely for bad credentials, invalid data, rate limits and network errors', async () => {
  let count = 0;
  for (const invalid of [undefined, '', '  ', 3, 'bad\nheader', 'x'.repeat(512)]) {
    await assert.rejects(
      listLiveModels(invalid, async () => count++),
      { code: 'key' },
    );
  }
  assert.equal(count, 0);
  for (const [request, code] of [
    [async () => new Response(key, { status: 403 }), 'live'],
    [async () => new Response(key, { status: 429 }), 'quota'],
    [async () => new Response(key), 'live'],
    [async () => Response.json({ models: key }), 'live'],
    [
      async () => {
        throw Error(key);
      },
      'live',
    ],
  ]) {
    await assert.rejects(listLiveModels(key, request), (err) => {
      assert.ok(err instanceof CoachError);
      assert.equal(err.code, code);
      assert.ok(!err.publicMessage.includes(key));
      return true;
    });
  }
});
