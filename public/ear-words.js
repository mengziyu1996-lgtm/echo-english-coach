import { node, button } from './ui.js';
import { pronounce } from './voice.js';
import { earChoices } from './vocab-engine.js';

// Do not put the headword, a "correct" flag, or an English tooltip in the
// DOM before the learner commits. Keep each prompt and its handlers local.
export function drawEarPrompt({ focus, foot, card, deck, onAnswer, onFallback }) {
  const [word] = card;
  focus.classList.add('earPrompt');
  const controls = node('div', 'earControls');
  const status = node('p', 'earStatus', '听发音，选出对应的中文意思。');
  status.setAttribute('role', 'status');
  const track = node('div', 'earTrack');
  track.setAttribute('aria-hidden', 'true');
  const bar = node('span');
  track.append(bar);
  let started,
    answered = false;
  const useCard = button('改用单词卡', onFallback, 'link');
  useCard.id = 'earUseCard';
  useCard.hidden = true;
  function ended(error) {
    if (!focus.isConnected || answered) return;
    if (error) {
      if (error === 'interrupted' || error === 'canceled') return;
      status.textContent = '暂时无法发音。请检查英语语音包，或先用单词卡。';
      useCard.hidden = false;
      return;
    }
    useCard.hidden = true;
    if (started !== undefined) return;
    started = performance.now();
    status.textContent = '试着在 5 秒内选出词义';
    bar.classList.add('running');
  }
  function play(rate) {
    if (!answered) pronounce(word, { rate, onEnd: ended }).catch(() => ended('failed'));
  }
  bar.onanimationend = () => {
    if (!answered && useCard.hidden) status.textContent = '可以重听，超时不扣分。';
  };
  const replay = button('再听一次', () => play(1), 'primary', 'sound');
  replay.id = 'earReplay';
  const slow = button('慢速 0.75×', () => play(0.75), 'border');
  slow.id = 'earSlow';
  controls.append(replay, slow);
  function answer(choice) {
    if (answered || !focus.isConnected) return;
    answered = true;
    const elapsed = started === undefined ? null : ((performance.now() - started) / 1000).toFixed(1);
    onAnswer({ correct: choice?.word === word, choice, elapsed });
  }
  const options = node('div', 'earChoices');
  options.setAttribute('role', 'group');
  options.setAttribute('aria-label', '选择听到的单词含义');
  for (const [i, choice] of earChoices(card, deck).entries()) {
    const pick = button('', () => answer(choice), 'earChoice');
    pick.append(node('b', '', String(i + 1)), node('span', '', choice.label));
    options.append(pick);
  }
  focus.append(controls, status, track, options, useCard);
  const reveal = button('没听出来，查看答案', () => answer(null), 'border', 'book');
  reveal.id = 'earReveal';
  foot.append(reveal, node('small', '', '按 1–4 选择，按 R 重听'));
  play(1);
}

export function drawEarResult({ focus, foot, result, onNext }) {
  const { correct, choice, elapsed, record, rating } = result;
  const message = correct
    ? '选对了' + (elapsed && Number(elapsed) > 0 ? ' · ' + elapsed + ' 秒' : '')
    : choice
      ? '你选了「' + choice.label + '」 (' + choice.word + ')'
      : '已揭晓答案';
  const feedback = node('p', 'wordFeedback earFeedback' + (correct ? '' : ' miss'), message);
  feedback.setAttribute('role', 'status');
  focus.prepend(feedback);
  const go = button('下一个词', onNext, 'primary', 'right');
  go.id = 'earNext';
  const note =
    rating === 'again'
      ? '已标记为易忘词，稍后再听。'
      : rating === 'hard'
        ? '这个词明天再听。'
        : '下次复习 · ' + record.due;
  foot.append(go, node('small', '', note));
  go.focus({ preventScroll: true });
}
