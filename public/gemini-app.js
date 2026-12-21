import { lessons, levels } from './lessons.js';
import { conferenceLive } from './conference.js';

// The handoff intentionally has no transcript, secret or account parameter.
export function practiceText(scene, level, mode) {
  if (!Object.hasOwn(lessons, scene) || !Object.hasOwn(levels, level)) throw new Error('练习设置无效');
  const lesson = lessons[scene];
  if (scene === 'conference' && mode === 'listen') return conferenceLive(level);
  if (mode === 'listen')
    return [
      'Give me an English listening exercise at level ' + level + '. Topic: ' + lesson.name + '.',
      'Tell a short story in two to four sentences. Ask one question in English and wait for me.',
      'If I ask, repeat the story more slowly. After I answer, explain the key phrase in Chinese.',
    ].join(' ');
  return [
    'Let’s practise ' + level + ' English. Play the role of ' + lesson.role + '.',
    'Start with “' + lesson.opening + '” Then wait for my reply.',
    'Keep each turn short. Ask one question at a time. If I get stuck, give a brief hint in Chinese.',
  ].join(' ');
}

export async function openOfficial({ launch, copy, text }) {
  let copied = false;
  if (copy) {
    try {
      await copy(text);
      copied = true;
    } catch {
      return { result: 'copyFailed', copied: false };
    }
  }
  try {
    return { result: await launch('open'), copied };
  } catch {
    return { result: 'failed', copied };
  }
}
export function appMessage(status, copied = false) {
  const outcome =
    {
      available: '已检测到 Windows 版 Gemini',
      checking: '正在检查 Gemini…',
      opening: '正在唤醒 Gemini…',
      focused: '已唤醒 Gemini。',
      launched: '已请求启动 Gemini。',
      missing: '未找到 Gemini，请先安装 Windows 官方版。',
      untrusted: '无法验证 Google 发布者，请检查官方应用安装。',
      failed: '未能唤醒应用，请从 Windows 开始菜单打开 Gemini。',
      unavailable: '请用 Windows 桌面版 Echo 打开 Gemini。',
      copyFailed: '复制失败。已选中指令，请按 Ctrl + C，再点「唤醒 Gemini」。',
    }[status] || '请重试。';
  return copied ? '已复制指令。' + outcome : outcome;
}
