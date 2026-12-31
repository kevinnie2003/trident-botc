// 有人扔了道具（net/gifts.ts）：说书人看着它从一个座位飞到另一个座位；玩家看着它砸在被扔的人身上（花拿在手里），被扔的人画得大。
// 被扔的人没穿装扮：他自己整个屏幕糊上一个，别人只看到顶上一行字。
// 盖在页面上，不挡点按。所有人都看得到同一件事，不会泄露什么
import { createPortal } from 'react-dom'
import { useLayoutEffect, useState } from 'react'
import { GIFT_MS, useGifts } from '../net/gifts'
import type { Gift, GiftKind } from '../net/protocol'
import { t } from '../i18n'
import { rounded } from './kit'
import { GiftIcon, GiftSplat } from './GiftArt'
import { GIFT_CSS } from './giftCss'
import { dressed, HOST_SEAT } from '../account/crowd'
import { LazyGiftTarget } from '../account/LazyAvatar'

const giftSaid: Record<GiftKind, string> = { bucket: t('水桶##句中'), egg: t('鸡蛋##句中'), tomato: t('番茄##句中'), flower: t('鲜花##句中'), snow: t('雪球##句中'), pie: t('奶油派##句中'), water: t('水球##句中'), confetti: t('彩带##句中'), pillow: t('枕头##句中'), coin: t('金币##句中'),
  melon: t('西瓜##句中'), banana: t('香蕉皮##句中'), fish: t('咸鱼##句中'), bomb: t('炸弹##句中'), crown: t('王冠##句中') }
function lineText(g: Gift, me: number, nameOf: Names): string {
  const a = nameOf(g.from), b = nameOf(g.to), what = giftSaid[g.what]
  if (g.what === 'flower' || g.what === 'crown') return g.to === me ? t('{a} 向你送上{what}', { a, what }) : t('{a} 向 {b} 送上{what}', { a, b, what })
  return g.to === me ? t('{a} 向你扔出{what}', { a, what }) : t('{a} 向 {b} 扔出{what}', { a, b, what })
}

const FLY = 620

type Names = (seat: number) => string
type Avatars = (seat: number) => string | undefined

/** 座位在屏幕上的正中，没画出来、滑到外面了是 null */
function seatAt(seat: number): { x: number; y: number; r: number } | null {
  const el = document.querySelector<HTMLElement>(`[data-seat="${seat}"]`)
  if (!el || getComputedStyle(el).visibility === 'hidden') return null
  const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2
  return b.width && x > 0 && y > 40 && x < innerWidth && y < innerHeight - 20 ? { x, y, r: Math.min(b.width, b.height) } : null
}

/** 飞过去、落下来 */
function Throw({ gift, from, to, size }: { gift: Gift; from: { x: number; y: number }; to: { x: number; y: number }; size: number }) {
  const small = Math.min(56, size * 0.6), at = (s: number): React.CSSProperties => ({ position: 'absolute', left: to.x - s / 2, top: to.y - s / 2, width: s, height: s })
  return (
    <>
      <div style={{ ...at(small), '--dx': `${from.x - to.x}px`, '--dy': `${from.y - to.y}px`, animation: `gift-fly ${FLY}ms cubic-bezier(.3,.1,.6,1) both, gift-hide 1ms ${FLY}ms forwards` } as React.CSSProperties}><GiftIcon what={gift.what} size={small} /></div>
      <div style={{ ...at(size), animation: `gift-land ${GIFT_MS - FLY}ms ${FLY - 40}ms ease-out both`, filter: 'drop-shadow(0 3px 5px rgba(0,0,0,.25))' }}><GiftSplat what={gift.what} size={size} /></div>
    </>
  )
}

const Line = ({ gift, text }: { gift: Gift; text: string }) => (
  <div className="st-raised" style={{
    ...rounded(14, 800), display: 'flex', alignItems: 'center', gap: 7, padding: '5px 13px 5px 8px', borderRadius: 999, background: 'var(--paper)', color: 'var(--ink)',
    boxShadow: '0 4px 14px rgba(0,0,0,.18)', animation: `gift-line ${GIFT_MS}ms ease-out both`, maxWidth: '92vw', whiteSpace: 'nowrap',
  }}><GiftIcon what={gift.what} size={22} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{text}</span></div>
)

function Flying({ gift, me, avatar }: { gift: Gift; me: number; avatar?: string }) {
  // 扔出来那一刻座位在哪；之后滑动了也不追
  const [spots, setSpots] = useState<{ from: ReturnType<typeof seatAt>; to: ReturnType<typeof seatAt> } | null>(null)
  useLayoutEffect(() => {
    // 说书人的魔典、玩家的小镇上看得到这个人，就从扔的人那里飞过去砸在他身上；被别的页面盖住不算
    const seen = (seat: number) => { const p = seatAt(seat); return p && (me === HOST_SEAT || document.elementFromPoint(p.x, p.y)?.closest(`[data-seat="${seat}"]`)) ? p : null }
    setSpots({ from: seen(gift.from), to: seen(gift.to) })
  }, [gift, me])
  const n = parseInt(gift.id.slice(0, 4), 16) || 0
  // 座位画在屏幕上的（说书人）看着它飞过去，不用再画人
  if (dressed(avatar) && spots && (!spots.to || gift.to === me)) {
    const big = gift.to === me, size = big ? Math.min(230, innerWidth * 0.6) : 112
    return (
      <div style={{ position: 'absolute', left: '50%', top: big ? '50%' : 'calc(env(safe-area-inset-top) + 54px)', transform: big ? 'translate(-50%, -54%)' : 'translateX(-50%)' }}>
        <div style={{ animation: `gift-who ${GIFT_MS}ms ease-out both`, filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.35))' }}><LazyGiftTarget avatar={avatar} what={gift.what} size={size} n={n} ms={FLY} /></div>
      </div>
    )
  }
  if (gift.to === me) {
    // 糊在屏幕中间偏上，每次歪一点
    const size = Math.min(230, innerWidth * 0.58)
    const to = { x: innerWidth * (0.36 + (n % 29) / 100), y: innerHeight * (0.3 + (n % 23) / 100) }
    return <Throw gift={gift} from={{ x: innerWidth * (n % 2 ? 0.95 : 0.05), y: innerHeight + 40 }} to={to} size={size} />
  }
  if (!spots?.to) return null
  return <Throw gift={gift} from={spots.from ?? (gift.to === HOST_SEAT ? { x: innerWidth * (n % 2 ? 0.9 : 0.1), y: innerHeight } : { x: innerWidth / 2, y: -40 })} to={spots.to} size={Math.max(56, Math.min(104, spots.to.r * 1.05))} />
}

/** me：玩家页自己坐几号，说书人是 21（HOST_SEAT），旁观是 -1 */
export function GiftLayer({ me, nameOf, avatarOf }: { me: number; nameOf: Names; /** 玩家页给：画被扔的人 */ avatarOf?: Avatars }) {
  const list = useGifts((s) => s.list)
  if (!list.length) return null
  return createPortal(
    <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 2850, pointerEvents: 'none', overflow: 'hidden' }}>
      <style>{GIFT_CSS}</style>
      {/* 扔给说书人的，他自己只看到顶上一行字，不挡他的屏幕（用户 2026-12-31 要的） */}
      {list.filter((g) => me !== HOST_SEAT || g.to !== HOST_SEAT).map((g) => <Flying key={g.id} gift={g} me={me} avatar={avatarOf?.(g.to)} />)}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 10px)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        {list.slice(-3).map((g) => (
          <Line key={g.id} gift={g} text={lineText(g, me, nameOf)} />
        ))}
      </div>
    </div>,
    document.body,
  )
}
