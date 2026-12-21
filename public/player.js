// A passage has individually addressable sentences. Native media playback keeps
// pitch stable when changing speed. Desktop speech is rendered in memory.
import { isDesktop } from './bridge.js';
import { renderVoice, stopSpeaking } from './voice.js';
export function makePlayer({ onState, onChange, onError, onWave }) {
  // WebView2 loads its voice list asynchronously on the first query.
  window.speechSynthesis?.getVoices();
  let rendering,
    localUrls = [];
  let lines = [],
    clips = [],
    index = 0,
    rate = 1,
    repeat = false,
    single = false,
    playing = false,
    completed = false;
  let turn = 0,
    loadId = 0,
    frame = 0,
    delay = 0,
    utterance,
    decoder,
    pendingSpeech = 0;
  const durations = () =>
    clips.map((c, i) =>
      Number.isFinite(c?.duration) && c.duration > 0
        ? c.duration
        : Math.max(1, lines[i][0].split(/\s+/).length * 0.41),
    );
  function state() {
    const lengths = durations();
    const total = lengths.reduce((a, b) => a + b, 0);
    const time = clips[index]?.currentTime || 0;
    const part = lengths[index] || 1;
    const progress = completed
      ? 1
      : Math.min(
          1,
          (lengths.slice(0, index).reduce((a, b) => a + b, 0) +
            (clips[index] ? time : pendingSpeech * part)) /
            Math.max(0.1, total),
        );
    onState({ index, rate, playing, repeat, single, progress, total, completed, tts: !clips[index] });
  }
  function tick() {
    state();
    if (playing) frame = requestAnimationFrame(tick);
  }
  function stop(reset = false) {
    ++turn;
    playing = false;
    clearTimeout(delay);
    cancelAnimationFrame(frame);
    const clip = clips[index];
    if (clip) {
      clip.pause();
      clip.onended = clip.onerror = null;
      if (reset) clip.currentTime = 0;
    }
    pendingSpeech = 0;
    if (utterance) {
      utterance.onend = utterance.onerror = null;
      utterance = null;
      window.speechSynthesis?.cancel();
    }
    if (reset) completed = false;
    state();
  }
  function finish(stamp, one, last) {
    if (turn !== stamp) return;
    const target = repeat ? index : one || single || index === last ? -1 : index + 1;
    cancelAnimationFrame(frame);
    if (target >= 0 && target < lines.length) {
      delay = setTimeout(
        () => {
          if (stamp === turn) play(target, true, one, last);
        },
        repeat ? 570 : 120,
      );
    } else {
      stop();
      completed = index === lines.length - 1;
      state();
    }
  }
  function fallback(stamp, one, last) {
    if (turn !== stamp) return;
    clips[index] = null;
    const fail = () => {
      if (stamp !== turn) return;
      stop();
      onError('无法使用英语语音。请在 Chrome 或 Edge 中打开，检查系统英语语音包，或切回内置音频。');
    };
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return fail();
    const text = lines[index][0];
    const u = (utterance = new SpeechSynthesisUtterance(text));
    const english = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
    u.voice =
      english.find((v) => v.localService && v.lang === 'en-US') ||
      english.find((v) => v.localService) ||
      english[0] ||
      null;
    u.lang = u.voice?.lang || 'en-US';
    u.rate = rate;
    u.onboundary = (e) => {
      if (stamp === turn) pendingSpeech = e.charIndex / text.length;
    };
    u.onend = () => finish(stamp, one, last);
    u.onerror = fail;
    speechSynthesis.speak(u);
  }
  function play(i = index, restart = false, one = false, last = -1) {
    if (!lines[i]) return;
    const change = i !== index;
    stop(change || restart);
    stopSpeaking();
    completed = false;
    playing = true;
    const stamp = turn;
    index = i;
    const clip = clips[i];
    if (change) onChange(i);
    if (rendering) {
      state();
      rendering.then(() => {
        if (stamp === turn) play(i, true, one, last);
      });
      return;
    }
    if (clip) {
      if (restart || change || clip.ended) clip.currentTime = 0;
      clip.playbackRate = rate;
      const fail = () => {
        if (turn !== stamp || !clips[i]) return;
        clip.onerror = clip.onended = null;
        clip.pause();
        fallback(stamp, one, last);
      };
      clip.onerror = fail;
      clip.onended = () => finish(stamp, one, last);
      clip.play().catch(fail);
    } else fallback(stamp, one, last);
    tick();
  }
  async function readWave(files, id) {
    try {
      decoder ||= new OfflineAudioContext(1, 1, 16000);
      const waves = await Promise.all(
        files.map(async (url) => {
          const r = url instanceof Blob ? url : await fetch(url);
          if (r.ok === false) throw Error();
          const b = await decoder.decodeAudioData(await r.arrayBuffer());
          return b.getChannelData(0);
        }),
      );
      if (id !== loadId) return;
      const size = waves.reduce((n, a) => n + a.length, 0);
      const peaks = Array(108).fill(0);
      let offset = 0;
      for (const samples of waves) {
        for (let n = 0; n < samples.length; n += 5) {
          const bin = Math.floor(((offset + n) * peaks.length) / size);
          peaks[bin] = Math.max(peaks[bin], Math.abs(samples[n]));
        }
        offset += samples.length;
      }
      const max = Math.max(0.001, ...peaks);
      onWave(peaks.map((x) => Math.sqrt(x / max)));
      state();
    } catch {
      /* A simple progress bar is used when no offline wave is available. */
    }
  }
  function load(lesson, audioName) {
    stop(true);
    const id = ++loadId;
    localUrls.forEach((url) => URL.revokeObjectURL(url));
    localUrls = [];
    rendering = null;
    index = 0;
    lines = lesson.lines;
    repeat = false;
    const makeAudio = (url) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = url;
      audio.onloadedmetadata = () => {
        if (id === loadId) state();
      };
      return audio;
    };
    clips = lines.map(() => null);
    onWave(null);
    if (audioName) {
      const urls = lines.map((_, n) => '/audio/' + audioName + '-' + n + '.mp3');
      clips = urls.map(makeAudio);
      readWave(urls, id);
    } else if (isDesktop) {
      rendering = Promise.all(lines.map(([en]) => renderVoice(en)))
        .then((waves) => {
          if (id !== loadId || waves.some((w) => !w)) return;
          localUrls = waves.map((w) => URL.createObjectURL(w));
          clips = localUrls.map(makeAudio);
          readWave(waves, id);
        })
        .catch(() => {})
        .finally(() => {
          if (id === loadId) {
            rendering = null;
            state();
          }
        });
    }
    state();
  }
  return {
    load,
    play,
    stop,
    get index() {
      return index;
    },
    get playing() {
      return playing;
    },
    toggle() {
      if (playing) stop();
      else if (completed) play(single || repeat ? index : 0, true);
      else play();
    },
    setRate(value) {
      rate = value;
      if (clips[index]) clips[index].playbackRate = value;
      else if (playing) play(index, true);
      state();
    },
    setSingle(value) {
      stop(true);
      index = 0;
      single = value;
      repeat = false;
      state();
    },
    loop() {
      repeat = !repeat;
      state();
      if (repeat && !playing) play(index, true);
    },
  };
}
