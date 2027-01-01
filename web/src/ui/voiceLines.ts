// 录好了音的句子（public/voice/）。录音脚本 tools/voice/ 也读这份清单，所以这里不能引用别的文件。
// 加了、改了句子要重录（见 tools/voice/README.md），ui/voiceLines.test.ts 会查有没有漏录

const SEATS = 20
const upTo = (n: number, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => i + from)
const seat = (f: (n: number) => string) => upTo(SEATS).map(f)

/** 全部句子，和界面上 t() 的中文一个字都不差 */
export const LINES: readonly string[] = [
  // AI 说书的播报（aist/ui/voice.ts）
  ...upTo(20).flatMap((n) => [`入夜，第${n}夜`, `天亮，第${n}天`]), '即将天亮', // i18n-ignore
  ...seat((n) => `昨晚${n}号死亡`), ...seat((n) => `${n}号死亡`), '昨晚是平安夜', ...seat((n) => `${n}号复活`), // i18n-ignore
  '开始提名', '继续提名', ...upTo(SEATS).flatMap((a) => seat((b) => `${a}号提名${b}号`)), ...seat((n) => `${n}号提名说书人`), ...seat((n) => `请${n}号发言`), '请说书人发言', // i18n-ignore
  '开始投票', ...upTo(25, 0).map((n) => `一共${n}票`), '登上处决台', '投票结束，票数保密', // i18n-ignore
  ...seat((n) => `${n}号被处决`), ...seat((n) => `${n}号被处决，没有死亡`), '说书人被处决', '今天无人被处决', // i18n-ignore
  ...seat((n) => `${n}号发动能力`), ...seat((n) => `${n}号已选择`), '说书人公告', '说书人更正', // i18n-ignore
  ...seat((n) => `${n}号中途加入`), ...seat((n) => `是否流放${n}号`), ...seat((n) => `${n}号被流放`), ...seat((n) => `${n}号未被流放`), // i18n-ignore
  '是否启用小提琴手', '启用小提琴手', '未启用小提琴手', '小提琴手对决', // i18n-ignore
  '善良阵营获胜', '邪恶阵营获胜', '语音播报已开启', // i18n-ignore
  // 说书人点票、提醒（panels/VotingView.tsx）
  ...upTo(25, 0).map((n) => `${n}票`), '票数够了', '提名阶段，请不要对话', // i18n-ignore
]

/** 句子对应的文件名：按字算的，清单怎么排都不变 */
export function clipName(line: string): string {
  let a = 0x811c9dc5, b = 0x1000193
  for (const c of line) { const k = c.codePointAt(0)!; a = Math.imul(a ^ k, 0x01000193); b = Math.imul(b ^ k, 0x5bd1e995) }
  return ((a >>> 0) % 0x1000000).toString(36).padStart(5, '0') + ((b >>> 0) % 0x1000000).toString(36).padStart(5, '0')
}
