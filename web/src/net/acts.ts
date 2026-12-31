// 白天当众做的动作：谁正在做哪个。中转广播来一个就放进来，做完自己拿掉。不存、不记进记录
import { create } from 'zustand'

export const ACT_MS = 6_000
export const useActs = create<{ acts: ReadonlyMap<number, string> }>(() => ({ acts: new Map() }))
const timers = new Map<number, number>()
const put = (seat: number, move?: string) => useActs.setState((s) => { const m = new Map(s.acts); if (move) m.set(seat, move); else m.delete(seat); return { acts: m } })

export function showAct(seat: number, move: string) {
  if (document.visibilityState !== 'visible') return
  window.clearTimeout(timers.get(seat))
  put(seat, move)
  timers.set(seat, window.setTimeout(() => put(seat), ACT_MS))
}
