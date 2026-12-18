import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import vm from 'node:vm';
import { createLive } from '../public/live.js';

test('worklet resamples 44.1/48 kHz, emits PCM16LE and drops partial frames on mute', async () => {
  const source = await readFile(new URL('../public/capture.js', import.meta.url), 'utf8');
  for (const sampleRate of [44100, 48000]) {
    const packets = [];
    let capture;
    vm.runInNewContext(source, {
      sampleRate,
      AudioWorkletProcessor: class {
        port = { postMessage: (data) => packets.push(data) };
      },
      registerProcessor: (_, Processor) => {
        capture = new Processor();
      },
    });
    function feed(value, count) {
      for (let i = 0; i < count; i += 128) {
        capture.process([[new Float32Array(Math.min(count - i, 128)).fill(value)]]);
      }
    }
    capture.port.onmessage({ data: { enabled: true, epoch: 1 } });
    feed(0.5, 128);
    capture.port.onmessage({ data: { enabled: false, epoch: 2 } });
    feed(0.5, sampleRate);
    assert.equal(packets.length, 0);
    capture.port.onmessage({ data: { enabled: true, epoch: 3 } });
    feed(-1, sampleRate);
    feed(1, sampleRate / 25);
    assert.equal(packets.length, 26);
    assert.equal(packets[0].epoch, 3);
    assert.equal(packets[0].pcm.byteLength, 1280);
    assert.equal(new DataView(packets[0].pcm).getInt16(0, true), -32768);
    assert.equal(new DataView(packets[25].pcm).getInt16(0, true), 32767);
  }
});

function browser(t, overrides = {}) {
  const track = {
    stop() {
      this.stopped = true;
    },
  };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const f = { stream, track, sent: [], audio: [], states: [], text: [], ends: [] };
  const globals = {
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame() {
      return 1;
    },
    cancelAnimationFrame() {},
    navigator: { mediaDevices: { getUserMedia: overrides.microphone ?? (async () => stream) } },
    AudioContext: class {
      constructor() {
        f.context = this;
      }
      audioWorklet = { addModule: async () => {} };
      async resume() {}
      async close() {
        this.state = 'closed';
      }
      createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
      }
      createAnalyser() {
        return { getFloatTimeDomainData() {} };
      }
      createBuffer(_, n, rate) {
        const samples = new Float32Array(n);
        return { rate, duration: n / rate, getChannelData: () => samples };
      }
      currentTime = 10;
      createBufferSource() {
        const s = {
          connect() {},
          disconnect() {},
          start(at) {
            this.at = at;
          },
          stop() {
            this.stopped = true;
          },
        };
        f.audio.push(s);
        return s;
      }
    },
    AudioWorkletNode: class {
      port = {
        postMessage(data) {
          f.epoch = data.epoch;
        },
        close() {},
      };
      constructor() {
        f.port = this.port;
      }
      connect() {}
      disconnect() {}
    },
    WebSocket: class {
      static OPEN = 1;
      readyState = 1;
      constructor(url) {
        f.url = url;
        f.ws = this;
      }
      send(json) {
        f.sent.push(JSON.parse(json));
      }
      receive(message) {
        this.onmessage({ data: new TextEncoder().encode(JSON.stringify(message)).buffer });
      }
      close(code) {
        f.closed = code;
      }
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => (old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]));
  }
  f.live = createLive({
    getToken: overrides.getToken ?? (async () => ({ token: 'auth_tokens/a+b', model: 'gemini-live-1' })),
    instruction: 'Coach',
    opening: 'Begin',
    onState: (s) => f.states.push(s),
    onText: (...parts) => f.text.push(parts),
    onLevel() {},
    onEnd: (e) => f.ends.push(e),
  });
  return f;
}

test('Live handshake, microphone, transcripts, scheduled playback, interruption and cleanup', async (t) => {
  const f = browser(t);
  const started = f.live.start();
  await tick();
  assert.match(f.url, /BidiGenerateContentConstrained\?access_token=auth_tokens%2Fa%2Bb$/);
  f.ws.onopen();
  assert.equal(f.sent[0].setup.model, 'models/gemini-live-1');
  assert.equal(f.sent[0].setup.systemInstruction.parts[0].text, 'Coach');
  const packet = () => f.port.onmessage({ data: { epoch: f.epoch, pcm: new ArrayBuffer(2) } });
  packet();
  assert.equal(f.sent.length, 1);
  f.ws.receive({ setupComplete: {} });
  await started;
  assert.equal(f.sent[1].realtimeInput.text, 'Begin');
  packet();
  assert.deepEqual(f.sent[2].realtimeInput.audio, { data: 'AAA=', mimeType: 'audio/pcm;rate=16000' });
  const part = { inlineData: { data: 'AIAAQA==', mimeType: 'audio/pcm;rate=24000' } };
  f.ws.receive({
    serverContent: {
      inputTranscription: { text: 'Hi' },
      outputTranscription: { text: 'Hello' },
      modelTurn: { parts: [part, part] },
    },
  });
  assert.deepEqual(f.text, [
    ['user', 'Hi'],
    ['coach', 'Hello'],
  ]);
  assert.equal(f.audio[0].buffer.rate, 24000);
  assert.deepEqual([...f.audio[0].buffer.getChannelData()], [-1, 0.5]);
  assert.equal(f.audio[1].at, f.audio[0].at + 2 / 24000);
  f.ws.receive({ serverContent: { interrupted: true } });
  assert.ok(f.audio.every((a) => a.stopped));
  f.live.mute(true);
  packet();
  assert.equal(f.track.enabled, false);
  assert.equal(f.sent.at(-1).realtimeInput.audioStreamEnd, true);
  f.live.mute(false);
  assert.equal(f.track.enabled, true);
  assert.deepEqual(f.states, ['connecting', 'listening', 'speaking', 'listening', 'muted', 'listening']);
  f.live.stop();
  f.live.stop();
  assert.deepEqual(f.ends, ['']);
  assert.equal(f.context.state, 'closed');
  assert.equal(f.closed, 1000);
  assert.ok(f.track.stopped);
});

test('a late microphone grant after Stop is released without requesting a token', async (t) => {
  let grant;
  const f = browser(t, {
    microphone: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  const started = f.live.start();
  f.live.stop();
  grant(f.stream);
  await started;
  await tick();
  assert.ok(f.track.stopped);
  assert.equal(f.ws, undefined);
  assert.deepEqual(f.ends, ['']);
});

test('token errors end cleanly without exposing provider details', async (t) => {
  const f = browser(t, {
    getToken: async () => {
      throw new Error('private-token');
    },
  });
  await f.live.start();
  assert.ok(f.track.stopped);
  assert.equal(f.ends.length, 1);
  assert.match(f.ends[0], /令牌/);
  assert.doesNotMatch(f.ends[0], /private-token/);
});
