import { isDesktop } from './bridge.js';

let seq = 0;
export function renderVoice(text) {
  if (!isDesktop || !text || text.length > 240) return Promise.resolve(null);
  const host = window.chrome.webview;
  const prefix = 'echo:voice:' + ++seq + ':';
  return new Promise((resolve) => {
    function finish(blob) {
      clearTimeout(timer);
      host.removeEventListener('message', receive);
      resolve(blob);
    }
    function receive({ data }) {
      if (typeof data !== 'string' || !data.startsWith(prefix)) return;
      try {
        const wave = atob(data.slice(prefix.length));
        if (!wave.startsWith('RIFF') || wave.slice(8, 12) !== 'WAVE' || wave.length <= 44)
          return finish(null);
        const bytes = new Uint8Array(wave.length);
        for (let i = 0; i < wave.length; i++) bytes[i] = wave.charCodeAt(i);
        finish(new Blob([bytes], { type: 'audio/wav' }));
      } catch {
        finish(null);
      }
    }
    const timer = setTimeout(() => finish(null), 10000);
    host.addEventListener('message', receive);
    try {
      host.postMessage(prefix + text);
    } catch {
      finish(null);
    }
  });
}

let narration,
  serial = 0;
export function stopSpeaking() {
  serial++;
  window.speechSynthesis?.cancel();
  if (narration) {
    narration.pause();
    URL.revokeObjectURL(narration.src);
    narration = null;
  }
}

// Spoken phrases and reading passages share a single playback channel.
export async function pronounce(text, { localOnly = false, rate = 0.9, onEnd = () => {} } = {}) {
  stopSpeaking();
  const ticket = serial;
  const done = (error) => {
    if (ticket !== serial) return;
    stopSpeaking();
    onEnd(error);
  };
  if (isDesktop && text.length <= 240) {
    const wave = await renderVoice(text);
    if (ticket !== serial) return;
    if (wave) {
      const audio = (narration = new Audio(URL.createObjectURL(wave)));
      audio.playbackRate = rate;
      audio.onended = () => done();
      audio.onerror = () => done('failed');
      audio.play().catch(() => done('failed'));
      return;
    }
  }
  const voices = window.speechSynthesis?.getVoices().filter((v) => /^en\b/i.test(v.lang)) || [];
  const voice =
    voices.find((v) => v.localService && v.lang === 'en-US') ||
    voices.find((v) => v.localService) ||
    (!localOnly && (voices.find((v) => v.lang === 'en-US') || voices[0]));
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance || (localOnly && !voice))
    return done('missing');
  const sample = new SpeechSynthesisUtterance(text);
  sample.voice = voice || null;
  sample.lang = voice?.lang || 'en-US';
  sample.rate = rate;
  sample.onend = () => done();
  sample.onerror = (e) => done(e.error);
  speechSynthesis.speak(sample);
}
