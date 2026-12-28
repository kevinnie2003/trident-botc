/**
 * 玩家评选的 MVP 是谁（座位从 0 开始）：票最多的当选，平票并列；最多的也只有 1 票就没有 MVP（2026-12-28 用户定的，以前 4 个人各 1 票会 4 个人都当选）。
 * 以前存下的结果里当选的人是按旧规则写的，所以显示、记战绩都从票数现算，不看存着的 winners
 */
export function mvpWinners(counts: readonly number[]): number[] {
  const top = Math.max(0, ...counts)
  return top >= 2 ? counts.flatMap((c, i) => (c === top ? [i] : [])) : []
}
