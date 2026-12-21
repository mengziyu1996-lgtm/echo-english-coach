# Echo · 英语陪练

[下载 Windows x64 版和完整资源包](https://github.com/mengziyu1996-lgtm/echo-english-coach/releases/latest)

在发布页的 **Assets** 下选择 `Echo.exe`，即可使用自带听力材料的桌面版。`Echo-English.zip` 还包含源码、连续听力 MP3 和 B1 试听。GitHub 自动生成的 Source code 压缩包只提供源码及其内置资源。

双击 **Echo.exe**，或桌面上的 **Echo 英语陪练.exe**。启动后默认进入听力，点击播放就能练。用完直接关窗口。桌面版在自己的窗口内运行，通过进程间管道调用本机 SDK，无需另开浏览器、终端或本地服务器。

## 选择练习

| 顶部入口 | 练法 |
| --- | --- |
| 听力 | 在学术会议里练习听逻辑、做理解题和逐句听写。内置 35 段材料，支持每日出题。 |
| 背单词 | 四本词书共 8,000 词。练习翻卡、听音拼写或搜索词表，按记忆情况安排复习。 |
| 对话 | 选场景和难度，用英语接话。需要时看提示、听朗读或复盘表达。 |
| 阅读 | 阅读分级短文，听读、查看短语释义，答题后对照原文。 |
| 写作 | 选写作题或自定题目，提交自己的英文，查看修改建议和改写。 |
| Gemini Live | 默认唤醒已登录的 Windows 官方 Gemini。也可以切换到「API 通话」在 Echo 内实时对练。 |
| 复习本 | 点句子旁的书签收藏，用闪卡回想并跟读。 |

适用于 64 位 Windows，使用 .NET Framework 4.8 和 Microsoft Edge WebView2 运行环境。智能功能还需 Node.js 22.14 或更新版本，推荐 24。桌面版已包含程序和音频，单独复制 EXE 即可，无需安装 npm 依赖。内置听力、阅读、背词、打卡和复习可离线使用。云端模型、部分额度查询和 Gemini Live 需要联网。

## 今日练习

桌面版默认每天首次启动时，使用右上角所选文字模型生成一套练习。默认方向为「美国学术会议」，从 B1 开始，覆盖跨学科报告、听众追问、图表解读、研究局限和答疑。一次出题同时准备听力、精读短文、写作任务和对话开场。练习内容为教学模拟，研究数据和结论不应作为事实引用。

点听力页「今日练习」旁的设置按钮可调整 A1–C1 难度、切换到「日常与工作」或关闭自动出题。当天已有的练习会保留，更改应用于下次生成。听力页手动选择的难度也会成为下次的出题难度。开发用网页版默认关闭自动出题。

- 使用本机日期。程序开着跨过午夜、电脑唤醒或窗口重新获得焦点时会检查日期。程序关闭期间不运行定时任务。开始练习后，新题到达时可自行切换，避免打断听写和写作。
- 新题会使用所选模型的额度。固定入口只调用该入口。「自动调度」在 Codex、Claude Code、Gemini 三路中按余量选择，失败可能换入口重试。Ollama 只调用本机模型。每日出题发送日期、场景、难度、教学要求和最近最多五段听力的英文首句，不发送个人草稿、收藏或对话。
- 最近七套题保存在本机，方便当天重开及避免重复。生成失败时可先练内置音频，在「今日练习」查看原因并手动重试。当天已有成功或中断的更新记录时，重启不会反复自动请求。点击「AI 出新题」会额外生成一道听力题，不改动当天的整套练习。

## 背单词和打卡

点顶部「背单词」进入日常基础（1,000 词）、高频常用（1,500 词）、进阶核心（2,000 词）或托福学术（3,500 词）。分级参考 ECDICT 词频和标签，详见[词库来源和 MIT 许可](WORD-SOURCES.md)。托福分组供练习使用，未经 ETS 认证。

- **每日计划**默认先复习 60 个旧词，再学 30 个新词。在「背单词 → 调整计划」分别设置 1–8,000 词。复习按到期日跨四本词书排序，今天的到期词不足时按实际数量复习，新词来自当前词书。点「复习」或「新词」可单独练一项，再点一次恢复自动安排。今天的计划结束后仍可从词表或复习曲线额外练习。
- **复习曲线**可查看当前词书未来 7 天或 30 天的到期安排，包含积压词。每个词只显示已确定的下一次复习日期。点日期查看具体单词，点单词看间隔和历史评分。「记住率」按到期词当天第一次评分计算，没复习的日期留空，忘词当天重练不改写首次成绩。旧版保留下次复习日期，记住率和新词进度从升级后开始记录。
- **打卡目标**单独设置，默认每天 10 个词。点「打卡目标」旁的数字或右上角「打卡」，输入 1 到 8,000 之间的整数，或选 10、20、30、50。点「保存目标」后从当天起生效，保留已背词数和历史打卡。
- **背词**。用空格键翻卡，再点「忘了」「模糊」「记住了」，也可以按 1、2、3。忘记的词会在本轮再出现，模糊的词隔天再看，连续记住的词按 1、3、7、14、30、60、90 天的间隔复习。到期的词优先于新词。
- **听音拼写**。听发音后输入单词，按回车核对，再选择记忆程度。单词朗读使用系统英语语音，请先安装英文语音包。查词表支持英文或中文搜索，可筛选易忘、到期和收藏的词。
- **看例句**。每本词书的前 20 个词带离线双语例句。翻卡后可以用当前文字模型生成例句和搭配，仅提交目标词、释义、练习难度和教学要求。
- **打卡规则**。选择记忆程度后计入今天，同一个词每天只计一次。达到目标自动打卡。完成听力答题、阅读答题、写作批改、对话、Live 发言或复习也能在日历中手动打卡。日期以本机时间为准，日历显示连续和累计天数。

## 在两台电脑间同步

Windows 桌面版支持可选的 GitHub 私有仓库同步。默认只保存在本机。两台电脑都需要新版 Echo、Node.js 22.14 或更新版本和 [GitHub CLI](https://cli.github.com/)。

1. 在两台电脑上分别运行 `gh auth login`，选择 github.com，登录同一账号。已登录可跳过。
2. 打开「打卡 → GitHub 同步」，确认显示自己的账号，点击「开启同步」。首次使用会创建个人私有仓库 `echo-english-progress`，只存放 `progress.json.gz`。请保持仓库私有、只有默认分支且不添加其他文件。
3. 在另一台电脑上也开启同步。启动时、学习后和重新联网时自动合并，打开窗口期间定期检查。换电脑前可点「立即同步」，确认显示「已同步」。离线可继续练，关闭程序前会尝试补传，未传完的记录下次打开时再合并。

同步内容包括单词进度和复习日期、每日计划、打卡目标、日历、听力等各模块练习次数和内置阅读题成绩。同一天练同一个词只算一次。多台电脑离线修改同一个词时，优先保留最近学习日和当天较新的评分。旧版缺少逐项明细的历史次数保留较大值。请校准两台电脑的时间。

录音、对话、作文、收藏、模型配置、登录凭据和每日生成的练习不参与进度同步。听力同步完成次数，不续播音频。同步文件为压缩数据，未额外加密，有仓库读取权限的人可以查看。账号不一致或仓库公开时暂停同步。点击「关闭同步」仅停用当前设备的自动同步，保留本机及远端历史。开发用网页版没有同步接口。

## 使用本地 Ollama

先启动 Ollama，确保本机已有可用于对话的模型。点右上角「模型 · 自动」→「Ollama」→ 选择本地模型 →「使用 Ollama」。模型名可带标签，例如 `gemma4:26b`。第一次加载大模型可能需要等待。

本地文字练习只访问本机 `127.0.0.1:11434`，可用于单词例句、听力出题、对话、写作和复盘。应用不会自动下载模型，也不会在本地模型失败时把练习转到云端。打开模型选择窗口会同时查询三路云端 CLI 的模型和额度，不会发送练习内容。「自动调度」仅在三个云端入口间轮换。Gemini 官方应用使用它自己的登录账号，Echo 内的 API 通话使用独立的 Google API 项目。

## 听力优先

每个难度有 7 段材料，覆盖学术会议、咖啡馆、周会、周末、酒店、面试和日常话题。35 段材料分成 109 句，使用 Kokoro 离线合成的 6 种英美英语声线。内置音频、答题、听写和原文对照都可离线使用，无需麦克风、模型登录和 API 密钥。

**学术会议怎么练**。进入「听逻辑」点「听完整段」。先抓住讲者要解释什么、依据是什么、最后怎么说，听完再依次点选打乱的要点。核对后按标记连听相邻两句，留意 though、that said 和 in other words 如何改变或补充前文。模型没有提供有效要点时会用原句译文排序。点击「做理解题」检验主旨、转折或提问意图。答题后可以单听重点词、回听整句并收藏。「听辨词块」优先选会议常用搭配，其余匹配本地词库，词义需结合上下文判断。

可以从内置 B1 开始，听完点「接着听 B2」，再听 C1。三段围绕同一场模拟报告，依次练图表结果、现场质疑和结论的限制。完整包内的 **Echo-Conference.mp3** 可连续播放约 1 分 37 秒。A1 会场变更从 0:00 开始，A2 海报交流从 0:12 开始，B1 报告从 0:29 开始，B2 问答从 0:54 开始，C1 局限从 1:14 开始。

1. **第一遍听大意。** 保持 1.0×，听完整段后选一个答案。解析会提示关键短语，左边标出待复听的题。最后一题之后可查看本组结果。
2. **第二遍听细节。** 切换到「逐句听写」，每次只听一句。按回车核对，读不清的地方可以打开单句循环，或调到 0.8×。差异对照会忽略大小写和句末标点，支持部分缩写和数字。它按英文词序比对，不判断同义改写。
3. **最后对照。** 点「查看原文」，可以只听某一句，单独显示译文，或把句子加入复习本。再关掉原文，恢复原速重听。

本组结果和听写草稿只保留在当前页面中。内置题练完后，可点「AI 出新题」让当前调度入口按场景和难度生成一题。系统会发送场景、难度和最近最多 5 个材料首句以减少重复，不会发送听写草稿。新题使用系统英语语音朗读，音色和发音依系统而定。出题会使用相应模型额度，重复播放无需重新出题。

另附的 **Echo-Listening.mp3** 是约 7 分钟的连续听力，从 A1 逐渐到 C1，各等级内按页面场景顺序排列。A1 从 0:00 开始，A2 从 0:41 开始，B1 从 1:49 开始，B2 从 3:18 开始，C1 从 5:08 开始。

## 使用 Gemini Live

### 官方应用（桌面版默认）

安装并登录 [Windows 版 Gemini](https://gemini.google/desktop/)。请参阅 [Google 的 Windows 版使用说明](https://support.google.com/gemini/answer/18263854?hl=zh-Hans)。

1. 在 Echo 的「对话」页点「唤醒 Gemini」或输入 `/live`。可执行程序参数 `Echo.exe --live` 和完整包内的 `Live.cmd` 也能唤醒官方应用。即使已经配置 API 密钥，这些桌面快捷入口仍会使用官方应用。
2. 想把练习要求带过去，打开「Gemini Live → 官方应用」，选「情景对话」或「听力问答」，设定场景和难度。点「复制练习指令并打开」，在 Gemini 中按 Ctrl + V 粘贴，核对后自行发送。单独唤醒不会改动剪贴板。
3. 实时通话取决于官方客户端和账号是否提供 Live。看到 Live 按钮时请在应用内点它。普通语音输入只负责听写。Echo 无法直接启动官方应用内的通话。结束后回到 Echo 点「练完了，记录本次练习」即可记入当天活动。

Echo 通过固定的 Windows 安装路径和 Google 发布者签名识别 Gemini。已打开时优先唤醒现有窗口。此入口无需 API 密钥，不读取 Google 登录凭据或外部对话，不会自动发送历史记录，也不会自动调用付费 API。未找到应用时可通过页面里的官方链接安装。

### API 通话（可选）

1. 在「Gemini Live」页切换到「API 通话」。需要听力练习时，选「听力问答」。教练先读一段英文再提问，可以用中文或英文回答，或者说 “Could you repeat that?”。选「情景对话」可以继续当前场景的对话。
2. [Gemini Live API](https://aistudio.google.com/docs/live-api) 使用单独的 Google API 项目额度。请先检查项目[用量和价格](https://aistudio.google.com/docs/pricing)。在窗口中临时输入 [Google AI Studio 密钥](https://aistudio.google.com/apikey)，点「开始实时对练」并允许使用麦克风。Echo 将密钥发到 Google 换取一次性令牌，应用不会把输入的密钥保存到磁盘。建议使用耳机。
3. 结束后点「对话复盘」，文字模型会根据转写给出更自然的表达、中文解释和追问。转写可能有误，无法据此准确评判发音。没有 Live 密钥也能在「对话」中逐轮练习，打开自动朗读听回复，使用麦克风听写或英文输入模式下的 Win + H 输入。

想免去每次输入，可在系统中设置用户环境变量 `ECHO_LIVE_KEY`，重新打开程序。已有 `GEMINI_API_KEY` 时也可直接使用。默认模型为 `gemini-live-1`，可用 `ECHO_LIVE_MODEL` 指定支持 BidiGenerateContent 和音频输出的模型。桌面版读取进程环境变量，只有开发用命令行入口会自动读取 .env。

## 自己选择模型

点右上角的 **模型 · 自动** 或当前模型名。在「对话」里输入 `/model` 也能打开同一个窗口。

1. **固定使用一个模型**。在 Codex、Claude Code 或 Gemini 对应的下拉框里选模型，点右下角「使用 …」。选择对之后的对话、听力出题、写作批改和复盘生效，已有内容保留。固定模式下不会自动更换服务。
2. **自动调度**。可以先给三路分别选好模型，再点最上方「自动调度」和「保存自动调度」。每次优先使用当前选中的服务所对应的模型，遇到限额或故障会按调度规则切到其他服务。
3. **刷新或手填**。Codex 和 agy 的列表来自本机 CLI，五分钟内复用查询结果。点「刷新列表」可立即重新查询模型与额度。Claude Code 提供 Sonnet、Opus、Haiku 三个别名。旧版 Gemini CLI 可手填 ID。列出的模型能否调用取决于账号权限。需要更多选择时可用「手动输入模型 ID」，填入服务提供的模型名。请把密钥填在专用密码框里。
4. **Gemini Live**。官方应用使用应用内的模型设置。「API 通话」可在左侧的「语音模型」单独选择。填入密钥后，点「读取列表」会用本次密钥向 Google 查询支持实时通话的模型。也可以直接手填支持音频的 Gemini 模型 ID。获取列表不会开启麦克风或发起通话。

选择保存在本机。点「恢复默认」并保存，可重置各路文字模型和调度方式。语音模型可单独选回「默认」。练习内容、内置音频和收藏不受切换影响。

## 三个云端文字入口

| 入口 | Echo 使用的命令 | 能看到的状态 |
| --- | --- | --- |
| Codex | [codex exec](https://learn.chatgpt.com/docs/non-interactive-mode) | 通过 [App Server](https://learn.chatgpt.com/docs/app-server) 读取账号实际提供的额度周期。登录可用 `codex login`。 |
| Claude Code | [claude -p](https://code.claude.com/docs/en/cli-reference) | 用 `claude auth status` 查看是否登录。该命令未给出剩余百分比，遇到用量错误就暂时跳过。登录可用 `claude auth login`。 |
| Gemini | 独立 `gemini` 或 [Antigravity CLI 的 agy](https://antigravity.google/docs/cli/headless/) | 使用 agy 时仅取 `agy usage --json` 返回的 Gemini 组。使用旧版 gemini 时仅检测安装状态。 |

Google 已经[停止旧版 Gemini CLI 的个人 Google 登录](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals)。当前电脑的 Google 入口实测为 `agy`。Claude 固定走独立 Claude Code。需要 Google 登录时运行 `agy login`，用 `agy models` 检查可选模型。模型名变更时可用环境变量 `ECHO_GEMINI_MODEL`。

默认优先检测独立 gemini，其次是 agy。可用环境变量 `ECHO_GOOGLE_CLI=agy` 或 `ECHO_GOOGLE_CLI=gemini` 固定命令。旧版需要仍受支持的登录或 API 配置和支持 `--admin-policy` 的 CLI，只做过模拟测试。Windows 手动指定路径时，Codex、Claude、agy 请指向实际的 .exe，旧版 Gemini 可指向 JavaScript 入口文件，不要填 .cmd 或 .ps1。

### 自动调度如何工作

- 每次只向一个入口提交对话。对可读额度，按最紧张的周期计算优先级。已登录但无余额数据的入口按中等优先级参与。对最近五次成功用过的入口降低优先级，减少集中消耗。未知状态的入口排在最后。
- 每 90 秒按需更新，遇到已知重置时间会提前更新。缺失、确认未登录、余量为零、处于冷却期的入口会被跳过。限流后暂停该入口五分钟。自动模式下超时、请求失败或回复无法解析时，会将同样的上下文交给下一个可用入口。每个入口最多尝试一次。已发出的请求可能仍计入额度。
- 手动指定时不切换。如对话涉及工作信息，先选允许使用的服务。现有 CLI 的登录、组织策略和账单设置决定用量归属。Echo 不读取登录令牌，不主动登录或切换账号。Google 的实时音频使用单独的 API 项目额度。

## 开发和 SDK

在克隆后的仓库根目录或完整包的 `echo` 目录内运行 `.\desktop\build.ps1` 可生成上一级目录的 Echo.exe。构建脚本下载指定版本的 Microsoft WebView2 SDK 并核对 SHA-256。正式版不包含 Smoke.cs 测试入口。以下命令用于开发，web、listen 和 live 会启动独立的本地网页版。

在包含 `package.json` 的目录打开终端，执行下列命令之一。

```powershell
node cli.js doctor
node cli.js models
node cli.js listen
node cli.js chat
node cli.js web
node cli.js live
node cli.js ask "Could I get a coffee to go?"
node --test
```

终端对话支持 `/scene meeting`、`/level B2`、`/use auto`、`/use codex`、`/use claude`、`/use gemini`、`/quota`、`/hint`、`/live`、`/review`、`/reset` 和 `/quit`。从终端打开 Live 后，在浏览器里继续和复盘。网页的新对话不会写回终端。

终端对话中，`/models` 查看列表，`/model claude opus` 固定使用 Opus，`/model claude default` 恢复配置的默认 Claude 模型，`/use ollama` 切换到本机，`/model ollama gemma4:26b` 指定已安装的模型，`/use auto` 恢复自动调度。终端内的选择只在本轮会话生效。

可以在 Node.js 的 ES 模块中直接使用本地 SDK。会话历史由调用方传入，方便跨入口保持上下文。只有命令行入口自动加载同目录的 .env。每次请求可用 `models` 指定各入口的模型，未指定时使用已有默认配置。返回的 `model` 表示传给 CLI 的模型 ID 或别名，CLI 自行决定版本时显示「默认模型」。

```js
import { createCoach, first } from './src/index.js';

const coach = createCoach();
const pack = await coach.ask({ mode: 'daily', day: '2026-12-21', scene: 'conference', level: 'B1', route: 'auto' });
console.log(pack.lines, pack.outline, pack.reading, pack.writing, pack.conversation);
const card = await coach.ask({mode:'word',route:'ollama',word:'adapt',meaning:'适应',level:'B1'});
console.log(card.example, card.zh, card.tip);
const exercise = await coach.ask({ mode: 'listen', scene: 'hotel', level: 'A2', route: 'auto' });
console.log(exercise.lines, exercise.question, exercise.options, exercise.answer, exercise.why);
const dialog = [first('cafe'), { role: 'user', text: 'Can I get a latte?' }];
const answer = await coach.ask({ scene: 'cafe', level: 'B1', route: 'claude', models: { claude: 'sonnet' }, dialog });
console.log(answer.provider, answer.model, answer.text, answer.tip);
dialog.push({ role: 'coach', text: answer.text });
const review = await coach.ask({ mode: 'review', scene: 'cafe', dialog });
console.log(review.summary, review.items, review.drill);
```

## 数据和故障排查

Echo 的对话保留在当前窗口内，刷新页面会清空。文字请求最多携带最近 24 条消息，每条截取最后 1500 个字符。Echo 内的 API 通话最多带入最近 8 条和练习要求，音频从窗口直连 Google。结束通话不会自动请求复盘。点复盘或继续发送文字后，转写会交给当时选中的文字服务。各 CLI 和在线服务可能按各自设置保存历史或诊断日志。

桌面版的本地复习数据保存在 %LOCALAPPDATA%\EchoEnglish\profile，内置资源释放到同目录的 app 子目录。关闭窗口会结束程序启动的后台进程。请保留 profile 文件夹以保留收藏。开发用网页版的存储与桌面版独立。连接失败可以在完整包的 echo 目录运行 `node cli.js doctor`，核对本机登录、实际命令和网络。Live 失败时请检查 API 项目权限、地区、模型、麦克风权限及是否允许访问 generativelanguage.googleapis.com。
