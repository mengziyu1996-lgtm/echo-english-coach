import { button, mark, node, speak } from './ui.js';
import { extractListenWords } from './listen-lexicon.js';
import { reviewWords } from './key-gaps.js';

export function listenWords(lines, playLine, beforeSpeak) {
  const words = extractListenWords(lines);
  if (!words.length) return null;
  const section = node('section', 'listenWords');
  const head = node('div', 'listenWordHead');
  head.append(node('h3', '', '听辨词块'), node('span', '', '点英文听发音，再回听原句'));
  section.append(head);
  for (const { text, meaning, line, tip } of words) {
    const row = node('div', 'listenWord');
    const say = button(
      text,
      () => {
        beforeSpeak?.();
        speak(text);
      },
      'listenWordSay',
      'sound',
    );
    say.lang = 'en';
    say.title = '单独朗读';
    const replay = button('第 ' + (line + 1) + ' 句', () => playLine(line), 'link', 'restart');
    replay.title = '回听原句';
    const actions = node('div', 'listenWordActions');
    actions.append(replay, mark(text, meaning));
    const definition = node('div', 'listenWordMeaning');
    definition.append(say, node('span', '', meaning));
    const matches = reviewWords(text);
    if (matches.length) {
      const add = button(
        '加入复习',
        () => {
          const detail = { words: matches };
          document.dispatchEvent(new CustomEvent('echo-listening-words', { detail }));
          if (detail.matched?.length) {
            add.disabled = true;
            add.textContent = '已加入';
          }
        },
        'link reviewHear',
      );
      add.title = '把 ' + matches.join('、') + ' 加入听音选义';
      definition.append(add);
    }
    row.append(definition, actions, node('p', '', tip));
    section.append(row);
  }
  return section;
}
