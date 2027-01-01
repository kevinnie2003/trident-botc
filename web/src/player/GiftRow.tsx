// 扔道具：点了一个人，下面排出能扔的。玩家列表和白天的小镇都用
import { useEffect, useState, type ReactNode } from 'react'
import { throwGift } from '../net/player'
import { fetchGifts, useAccount } from '../net/account'
import { GIFT_GAP_MS, INVITES } from '../net/protocol'
import { HOST_SEAT } from '../account/crowd'
import { GIFT_ITEMS } from '../account/giftItems'
import { GiftIcon } from '../ui/GiftArt'
import { rounded } from '../ui/kit'
import { isEnglish } from '../i18n'

/** 账号能扔的道具，打开网页后只问一次 */
const myGifts = new Map<string, string[]>()
/** 解锁了的道具，扔出去后隔一小会儿才能再扔 */
export function GiftRow({ to, line, none, children }: { to: number; /** 演示房间里不扔 */ none?: boolean; /** 放在道具前面的 */ children?: ReactNode; /** 排成一行左右滑，小镇底下用 */ line?: boolean }) {
  const uid = useAccount((s) => s.user?.id)
  const [mine, setMine] = useState(() => myGifts.get(uid ?? ''))
  useEffect(() => {
    if (!uid || myGifts.has(uid)) return
    let alive = true
    fetchGifts().then((list) => { myGifts.set(uid, list); if (alive) setMine(list) }).catch(() => { /* 读不到就只有免费的 */ })
    return () => { alive = false }
  }, [uid])
  const [wait, setWait] = useState(false)
  useEffect(() => {
    if (!wait) return
    const timer = window.setTimeout(() => setWait(false), GIFT_GAP_MS)
    return () => window.clearTimeout(timer)
  }, [wait])
  return (
    <div className={line ? 'scroll-hidden' : undefined} style={line ? { display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -16px', padding: '0 16px' } : { display: 'grid', gridTemplateColumns: `repeat(${isEnglish ? 2 : 3}, minmax(0, 1fr))`, gap: 8, padding: '2px 12px 10px' }}>
      {children}
      {(none ? [] : GIFT_ITEMS).filter((x) => (!x.unlock || mine?.includes(x.id)) && (to !== HOST_SEAT || !INVITES.includes(x.id))).map((x) => (
        <button key={x.id} disabled={wait} onClick={() => { if (throwGift(to, x.id)) setWait(true) }} style={{
          ...rounded(14, 800), minWidth: 0, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, ...(line ? { flexShrink: 0, padding: '0 14px' } : null), borderRadius: 12, background: 'var(--panel2)', color: 'var(--ink)', opacity: wait ? 0.45 : 1,
        }}><GiftIcon what={x.id} size={24} />{x.name()}</button>
      ))}
    </div>
  )
}
