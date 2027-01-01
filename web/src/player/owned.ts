// 账号有哪些要解锁的道具、动作。打开网页后各问一次，抽到、兑换了新的再问
import { useEffect, useState } from 'react'
import { fetchGifts, fetchMoves, ownedCache as known, useAccount } from '../net/account'

const ASK = { gifts: fetchGifts, moves: fetchMoves }
/** 没登录、还没读到、读不到时是 undefined，只有免费的能用 */
export function useOwned(kind: keyof typeof ASK): string[] | undefined {
  const uid = useAccount((s) => s.user?.id), key = `${kind}:${uid}`
  const [, again] = useState(0)
  useEffect(() => {
    if (!uid || known.has(key)) return
    let alive = true
    ASK[kind]().then((list) => { known.set(key, list); if (alive) again((n) => n + 1) }).catch(() => { /* 下次打开再问 */ })
    return () => { alive = false }
  }, [uid, key, kind])
  return uid ? known.get(key) : undefined
}
