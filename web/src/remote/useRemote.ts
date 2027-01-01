// 玩家页、AI 说书读线上局的状态
import { useEffect, useMemo, useState } from 'react'
import { usePlayer } from '../net/player'
import { inside, placeOf, PLACES, roaming, type Place } from '../net/remote'
import type { RoomInfo } from '../net/protocol'

/** 中转现在几点。到 until 之前每 200 毫秒走一次，到了就停 */
export function useClock(until?: number, offset = 0): number {
  const [now, setNow] = useState(() => Date.now() + offset)
  useEffect(() => {
    setNow(Date.now() + offset)
    if (!until || Date.now() + offset >= until) return
    const timer = window.setInterval(() => {
      const t = Date.now() + offset
      setNow(t)
      if (t >= until) window.clearInterval(timer)
    }, 200)
    return () => window.clearInterval(timer)
  }, [until, offset])
  return now
}
export function usePlayerClock(until?: number) { return useClock(until, usePlayer((s) => s.clockOffset)) }

/** 我在哪，广场是 null */
export function useMyPlace(): Place | null {
  const room = usePlayer((s) => s.room), me = usePlayer((s) => s.seat), now = usePlayerClock(room?.remote?.recall)
  return room && me >= 0 ? placeOf(room, me, now) : null
}
/** 不在广场的人在哪 */
export function useAway(room: RoomInfo | null, now: number): Record<number, Place> | undefined {
  return useMemo(() => {
    if (!room?.remote?.at || !roaming(room)) return undefined
    return Object.fromEntries(PLACES.flatMap((p) => inside(room, p, now).map((i) => [i, p])))
  }, [room, now])
}
