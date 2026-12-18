const endpoint =
  'wss://generativelanguage.googleapis.com/ws/' +
  'google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const networkError = '无法连接 Gemini Live，请检查网络后重试。';
const tokenError = '无法获取 Gemini Live 临时令牌，请检查 API 密钥、项目额度和网络。';

function serviceError(code, detail) {
  if (code === 429 || /quota|resource_exhausted|rate limit/i.test(detail)) {
    return 'Gemini Live 项目额度或并发数已达上限，请稍后再试。';
  }
  if (/inactiv|timeout/i.test(detail)) return '语音会话因长时间没有输入而结束。';
  if (code === 1008 || /auth|denied|invalid_argument|model/i.test(detail)) {
    return 'Gemini Live 拒绝了会话，请检查模型、API 项目权限和临时令牌。';
  }
  return 'Gemini Live 连接已断开，请重新开始。';
}

// One instance per conversation. Call start() directly from a user gesture.
export function createLive({ getToken, instruction, opening, onState, onText, onLevel, onEnd }) {
  let context, microphone, input, capture, meter, frame, socket, timer;
  let started = false,
    ended = false,
    ready = false,
    muted = false;
  let epoch = 0,
    nextPlay = 0,
    state;
  const sources = new Set();
  const decoder = new TextDecoder();
  let settle;
  const connected = new Promise((resolve) => {
    settle = resolve;
  });

  function updateState() {
    const next = !ready ? 'connecting' : muted ? 'muted' : sources.size ? 'speaking' : 'listening';
    if (!ended && state !== next) onState((state = next));
  }

  function clearPlayback() {
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources.clear();
    nextPlay = 0;
    updateState();
  }

  function finish(reason = '') {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    globalThis.removeEventListener('pagehide', stop);
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (capture) {
      capture.port.onmessage = null;
      capture.port.close();
      capture.disconnect();
    }
    input?.disconnect();
    microphone?.getTracks().forEach((track) => track.stop());
    clearPlayback();
    if (context && context.state !== 'closed') context.close().catch(() => {});
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close(1000);
    }
    settle();
    onLevel(0);
    onEnd(reason);
  }

  function stop() {
    finish();
  }

  function send(message) {
    if (ended || socket?.readyState !== WebSocket.OPEN) return;
    try {
      if (socket.bufferedAmount > 128 * 1024) {
        return finish('语音上传延迟过高，请检查网络后重新连接。');
      }
      socket.send(JSON.stringify(message));
    } catch {
      finish(networkError);
    }
  }

  function syncMic() {
    microphone?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    capture?.port.postMessage({ enabled: ready && !muted, epoch: ++epoch });
    updateState();
  }

  function mute(value) {
    if (ended || muted === Boolean(value)) return;
    muted = Boolean(value);
    syncMic();
    if (ready && muted) send({ realtimeInput: { audioStreamEnd: true } });
  }

  function play(base64) {
    const bytes = atob(base64);
    if (!bytes.length || bytes.length % 2) return;
    const buffer = context.createBuffer(1, bytes.length / 2, 24000);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const n = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
      samples[i] = (n >= 32768 ? n - 65536 : n) / 32768;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.connect(meter);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
      updateState();
    };
    if (nextPlay < context.currentTime) nextPlay = context.currentTime + 0.035;
    source.start(nextPlay);
    nextPlay += buffer.duration;
    sources.add(source);
    updateState();
  }

  function receive({ data }) {
    if (ended) return;
    try {
      const message = JSON.parse(typeof data === 'string' ? data : decoder.decode(data));
      if (message.error) return finish(serviceError(message.error.code, message.error.message));
      if (message.goAway) return finish('Gemini Live 会话即将到期，请重新开始。');
      if (message.setupComplete && !ready) {
        clearTimeout(timer);
        ready = true;
        send({ realtimeInput: { text: opening } });
        if (ended) return;
        syncMic();
        settle();
      }
      const content = message.serverContent;
      if (!ready || !content) return;
      if (content.interrupted) clearPlayback();
      if (content.inputTranscription?.text) onText('user', content.inputTranscription.text);
      if (content.outputTranscription?.text) onText('coach', content.outputTranscription.text);
      if (!content.interrupted) {
        for (const { inlineData } of content.modelTurn?.parts ?? []) {
          if (inlineData?.data && inlineData.mimeType?.startsWith('audio/pcm')) play(inlineData.data);
        }
      }
    } catch {
      finish('无法读取 Gemini Live 的语音数据，请重新连接。');
    }
  }

  async function connect() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !globalThis.AudioContext ||
      !globalThis.AudioWorkletNode
    ) {
      return finish('请更新 WebView2 运行环境并检查麦克风权限。');
    }
    timer = setTimeout(() => finish('麦克风启动超时，请确认已允许 Echo 使用麦克风。'), 60000);
    context = new AudioContext({ latencyHint: 'interactive' });
    await Promise.all([
      context.resume(),
      context.audioWorklet.addModule(new URL('./capture.js', import.meta.url)),
      navigator.mediaDevices
        .getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        .then((stream) => {
          // Permission may arrive after Stop or after another startup step failed.
          if (ended) return stream.getTracks().forEach((track) => track.stop());
          microphone = stream;
          for (const track of stream.getAudioTracks()) {
            track.onended = () => finish('麦克风已断开，请检查设备或权限。');
          }
        }),
    ]);
    if (ended) return;
    clearTimeout(timer);
    timer = setTimeout(() => finish('连接 Gemini Live 超时，请检查网络后重试。'), 30000);
    capture = new AudioWorkletNode(context, 'echo-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    });
    capture.onprocessorerror = () => finish('麦克风音频处理失败，请重新连接。');
    capture.port.onmessage = ({ data }) => {
      if (ended || !ready || muted || data.epoch !== epoch) return;
      const base64 = btoa(String.fromCharCode(...new Uint8Array(data.pcm)));
      send({ realtimeInput: { audio: { data: base64, mimeType: 'audio/pcm;rate=16000' } } });
    };
    input = context.createMediaStreamSource(microphone);
    input.connect(capture);
    capture.connect(context.destination); // The worklet outputs silence.
    meter = context.createAnalyser();
    input.connect(meter); // Disconnected analyser output prevents feedback.
    const level = new Float32Array((meter.fftSize = 512));
    function measure() {
      if (ended) return;
      frame = requestAnimationFrame(measure);
      if (!ready) return;
      meter.getFloatTimeDomainData(level);
      let energy = 0;
      for (const value of level) energy += value * value;
      onLevel(Math.min(1, Math.sqrt(energy / level.length) * 6));
    }
    measure();

    let credentials;
    try {
      credentials = await getToken();
    } catch (error) {
      return finish(error?.publicMessage || tokenError);
    }
    if (ended) return;
    const { token, model } = credentials ?? {};
    if (!token || !model) return finish(tokenError);
    try {
      socket = new WebSocket(endpoint + '?access_token=' + encodeURIComponent(token));
    } catch {
      return finish(networkError);
    }
    socket.binaryType = 'arraybuffer';
    socket.onopen = () =>
      send({
        setup: {
          model: 'models/' + model.replace(/^models\//, ''),
          generationConfig: { responseModalities: ['AUDIO'] },
          systemInstruction: { parts: [{ text: instruction }] },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      });
    socket.onmessage = receive;
    socket.onerror = () => finish(networkError);
    socket.onclose = (event) => finish(serviceError(event.code, event.reason));
  }

  function start() {
    if (!started && !ended) {
      started = true;
      globalThis.addEventListener('pagehide', stop);
      updateState();
      connect().catch((error) =>
        finish(
          error.name === 'NotAllowedError'
            ? '请允许 Echo 使用麦克风，再开始语音练习。'
            : '无法启动音频，请检查麦克风和系统音频设备是否可用。',
        ),
      );
    }
    return connected;
  }

  return { start, stop, mute };
}
