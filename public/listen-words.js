import { button, mark, node, speak } from './ui.js';
import { extractListenWords } from './listen-lexicon.js';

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
    row.append(definition, actions, node('p', '', tip));
    section.append(row);
  }
  return section;
}
