// 靠成就、战绩解锁了但还没在装扮页看过的装扮：“我的”里装扮按钮上的小红点（用户 2026-12-31 要的）。
// 记在这台设备上，打开装扮页就算看过；战绩用“我的”页面本来就读的那份，不另外请求
import { create } from 'zustand'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { ALL_PARTS, partItems } from './look'
import { lookRecord, unlockProgress, type LookRecord } from './lookUnlock'

const KEY = 'LooksSeen'
/** “部位.编号”。抽卡抽到的当场就看到了，不算 */
export const openedLooks = (r: LookRecord): string[] =>
  ALL_PARTS.flatMap((s) => partItems(s).filter((x) => x.unlock && x.unlock.by !== 'draw' && unlockProgress(x.unlock, r).done).map((x) => `${s}.${x.id}`))

function seen(uid: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { uid?: string; ids?: unknown } | null
    return v?.uid === uid && Array.isArray(v.ids) ? v.ids as string[] : []
  } catch { return [] }
}

/** uid 这个账号有没有没看过的 */
export const useFreshLooks = create<{ uid: string; any: boolean }>(() => ({ uid: '', any: false }))

const freshOf = (uid: string, all: string[]) => { const old = new Set(seen(uid)); return all.filter((x) => !old.has(x)) }
/** “我的”读到战绩了：算一下有没有新的 */
export function checkLooks(uid: string, plays: PlayRecord[], hosted: HostedGame[]) {
  useFreshLooks.setState({ uid, any: freshOf(uid, openedLooks(lookRecord(plays, hosted))).length > 0 })
}
/** 打开了装扮页：都算看过，返回这次新的有哪些 */
export function seeLooks(uid: string, r: LookRecord): Set<string> {
  const all = openedLooks(r), fresh = freshOf(uid, all)
  if (fresh.length) try { localStorage.setItem(KEY, JSON.stringify({ uid, ids: [...new Set([...seen(uid), ...all])] })) } catch { /* 存不了就下次还亮 */ }
  useFreshLooks.setState({ uid, any: false })
  return new Set(fresh)
}
