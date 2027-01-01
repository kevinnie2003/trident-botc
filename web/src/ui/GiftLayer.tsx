// 有人扔了道具（net/gifts.ts）：说书人看着它从一个座位飞到另一个座位；玩家看着它砸在被扔的人身上（花拿在手里），被扔的人画得大。
// 被扔的人没穿装扮：他自己整个屏幕糊上一个，别人只看到顶上一行字。
// 盖在页面上，不挡点按。所有人都看得到同一件事，不会泄露什么
import { createPortal } from 'react-dom'
import { Fragment, useEffect, useMemo, useLayoutEffect, useState } from 'react'
import { GIFT_FLY as FLY, GIFT_MS, giftMs, SPELLS, useGifts } from '../net/gifts'
import { type Gift, type GiftKind, INVITE_MS, INVITES } from '../net/protocol'
import { t } from '../i18n'
import { rounded } from './kit'
import { GiftIcon, GiftSplat } from './GiftArt'
import { GIFT_CSS } from './giftCss'
import { dressed, HOST_SEAT } from '../account/crowd'
import { LazyDucks, LazyFireworks, LazyGiftTarget, LazyPairScene } from '../account/LazyAvatar'

const giftSaid: Record<GiftKind, string> = { bucket: t('水桶##句中'), egg: t('鸡蛋##句中'), tomato: t('番茄##句中'), flower: t('鲜花##句中'), pie: t('奶油派##句中'), confetti: t('彩带##句中'), pillow: t('枕头##句中'),
  bomb: t('炸弹##句中'), crown: t('王冠##句中'),
  frog: t('青蛙药水##句中'), shrink: t('缩小药水##句中'), bighead: t('大头药水##句中'), ball: t('弹力球##句中'), boomerang: t('回旋镖##句中'), meteor: t('陨石##句中'), fireworks: '', ducks: '', highfive: '', cheers: '', duel: '' }
/** 对方按的那个字 */
const reply: Partial<Record<GiftKind, string>> = { highfive: t('击掌'), cheers: t('干杯'), duel: t('决斗') }
function lineText(g: Gift, me: number, nameOf: Names): string {
  const a = nameOf(g.from), b = nameOf(g.to), what = giftSaid[g.what]
  switch (g.what) {
    case 'highfive': return g.met ? t('{a} 和 {b} 击掌', { a, b }) : g.to === me ? t('{a} 邀请你击掌', { a }) : t('{a} 邀请 {b} 击掌', { a, b })
    case 'cheers': return g.met ? t('{a} 和 {b} 干杯', { a, b }) : g.to === me ? t('{a} 邀请你干杯', { a }) : t('{a} 邀请 {b} 干杯', { a, b })
    case 'duel': return g.met ? t('{a} 和 {b} 决斗', { a, b }) : g.to === me ? t('{a} 邀请你决斗', { a }) : t('{a} 邀请 {b} 决斗', { a, b })
    case 'fireworks': return g.to === me ? t('{a} 为你放烟花', { a }) : t('{a} 为 {b} 放烟花', { a, b })
    case 'ducks': return g.to === me ? t('{a} 给你送来一队小鸭子', { a }) : t('{a} 给 {b} 送来一队小鸭子', { a, b })
    case 'boomerang': if (g.also?.length) return t('{a} 向 {b} 扔出回旋镖，砸中自己', { a, b })
  }
  if (g.also?.length) return t('{a} 扔出弹力球，弹到 {c}', { a, c: [g.to, ...g.also].map((n) => t('{n}号', { n: n + 1 })).join(t('、')) })
  if (g.what === 'flower' || g.what === 'crown') return g.to === me ? t('{a} 向你送上{what}', { a, what }) : t('{a} 向 {b} 送上{what}', { a, b, what })
  return g.to === me ? t('{a} 向你扔出{what}', { a, what }) : t('{a} 向 {b} 扔出{what}', { a, b, what })
}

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
      <div style={{ ...at(size), /* 药水的雾很快散开，露出变成的样子 */ animation: SPELLS.includes(gift.what) ? `gift-puff 850ms ${FLY - 80}ms ease-out both` : `gift-land ${GIFT_MS - FLY}ms ${FLY - 40}ms ease-out both`, filter: 'drop-shadow(0 3px 5px rgba(0,0,0,.25))' }}><GiftSplat what={gift.what} size={size} /></div>
    </>
  )
}

type Spot = { x: number; y: number; r: number }
const box = (p: Spot, s: number): React.CSSProperties => ({ position: 'absolute', left: p.x - s / 2, top: p.y - s / 2, width: s, height: s })
const hitSize = (p: Spot) => Math.max(56, Math.min(104, p.r * 1.05))

/** 弹来弹去：弹力球一个接一个，回旋镖砸完飞回去。stops 是依次到的地方，最后一站不砸人时 end 是 false */
function Bounce({ what, stops, end }: { what: GiftKind; stops: Spot[]; end: boolean }) {
  const hop = 560, spin = what === 'boomerang' ? 280 : 560
  return stops.slice(1).map((p, i) => {
    const a = stops[i], s = Math.min(44, hitSize(p) * 0.55), hit = hitSize(p) * 0.9
    return (
      <Fragment key={i}>
        <div style={{ ...box(p, s), opacity: 0, '--dx': `${a.x - p.x}px`, '--dy': `${a.y - p.y}px`, animation: `gift-hop ${hop}ms ${i * hop}ms linear` } as React.CSSProperties}><div style={{ animation: `gift-spin ${spin}ms linear infinite` }}><GiftIcon what={what} size={s} /></div></div>
        {end || i < stops.length - 2 ? <div style={{ ...box(p, hit), opacity: 0, animation: `gift-puff 800ms ${(i + 1) * hop - 40}ms ease-out both` }}><GiftSplat what={what} size={hit} /></div> : null}
      </Fragment>
    )
  })
}

/** 陨石斜着掉下来，砸中时旁边的人都震一下 */
function Meteor({ to }: { to: Spot }) {
  const big = hitSize(to), hit = big * 1.7, dx = innerWidth * 0.45, dy = -to.y - big
  useEffect(() => {
    const timer = window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>('[data-seat]').forEach((el) => {
        const b = el.getBoundingClientRect(), far = Math.hypot(b.left + b.width / 2 - to.x, b.top + b.height / 2 - to.y), k = Math.max(3, 20 - far / 22)
        el.nextElementSibling?.animate([{ translate: '0 0' }, { translate: `${k / 3}px ${-k}px` }, { translate: `${-k / 3}px 0` }, { translate: `0 ${-k / 2}px` }, { translate: '0 0' }], { duration: 620, delay: far * 0.5, easing: 'ease-out' })
      })
    }, FLY)
    return () => clearTimeout(timer)
  }, [to])
  return (
    <>
      <div style={{ ...box(to, big * 1.1), '--dx': `${-dx}px`, '--dy': `${dy}px`, animation: `gift-drop ${FLY}ms cubic-bezier(.5,0,.9,.6) both, gift-hide 1ms ${FLY}ms forwards` } as React.CSSProperties}><GiftIcon what="meteor" size={big * 1.1} /></div>
      <div style={{ ...box({ ...to, y: to.y + big * 0.1 }, hit), animation: `gift-land ${GIFT_MS - FLY}ms ${FLY - 40}ms ease-out both` }}><GiftSplat what="meteor" size={hit} /></div>
    </>
  )
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** 决斗打到这时分出胜负，字也这时才变 */
const DUEL_END = 2_700
const Line = ({ gift, text, nameOf }: { gift: Gift; text: string; nameOf: Names }) => {
  const [won, setWon] = useState(false), duel = gift.what === 'duel' && !!gift.met
  useEffect(() => { if (!duel) return; const timer = window.setTimeout(() => setWon(true), DUEL_END); return () => clearTimeout(timer) }, [duel])
  return (
  <div className="st-raised" style={{
    ...rounded(14, 800), display: 'flex', alignItems: 'center', gap: 7, padding: '5px 13px 5px 8px', borderRadius: 999, background: 'var(--paper)', color: 'var(--ink)',
    boxShadow: '0 4px 14px rgba(0,0,0,.18)', animation: `gift-line ${duel ? giftMs('duel') : GIFT_MS}ms ease-out both`, maxWidth: '92vw', whiteSpace: 'nowrap',
  }}><GiftIcon what={gift.what} size={22} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{won ? t('{a} 赢得决斗', { a: nameOf(gift.win ?? gift.from) }) : text}</span></div>
  )
}

function Flying({ gift, me, avatarOf, deadOf }: { gift: Gift; me: number; avatarOf?: Avatars; deadOf?: (seat: number) => boolean }) {
  const avatar = avatarOf?.(gift.to), what = gift.what
  // 扔出来那一刻座位在哪；之后滑动了也不追
  const [spots, setSpots] = useState<{ from: Spot | null; to: Spot | null; also: (Spot | null)[]; /** 所有看得到的人的正中间 */ mid: Spot | null } | null>(null)
  useLayoutEffect(() => {
    // 说书人的魔典、玩家的小镇上看得到这个人，就从扔的人那里飞过去砸在他身上；被别的页面盖住不算
    const seen = (seat: number) => { const p = seatAt(seat); return p && (me === HOST_SEAT || document.elementFromPoint(p.x, p.y)?.closest(`[data-seat="${seat}"]`)) ? p : null }
    const all = [...document.querySelectorAll<HTMLElement>('[data-seat]')].map((el) => Number(el.dataset.seat)).filter((n) => n !== HOST_SEAT).map(seen).filter((p) => !!p), xs = all.map((p) => p.x), ys = all.map((p) => p.y)
    setSpots({ from: seen(gift.from), to: seen(gift.to), also: (gift.also ?? []).map(seen), mid: all.length > 1 ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, r: all[0].r } : null })
  }, [gift, me])
  const n = parseInt(gift.id.slice(0, 4), 16) || 0
  const mine = gift.to === me || gift.from === me, whole = what === 'fireworks' || what === 'ducks'
  // 铺满场面的：说书人那边只有一行字，不挡他的屏幕；不在小镇上的人，跟自己有关才画；手机设了减少动态效果的不画
  if (whole || gift.met) {
    if (!spots || me === HOST_SEAT || calm() || !(spots.mid || mine)) return null
    if (what === 'fireworks') return <LazyFireworks w={innerWidth} h={innerHeight} from={spots.from ?? undefined} />
    if (what === 'ducks') return <LazyDucks w={innerWidth} y={spots.to ? spots.to.y + spots.to.r * 0.55 : innerHeight * 0.72} size={Math.min(64, innerWidth * 0.14)} />
    const size = Math.min(170, innerWidth * 0.34), pal = (seat: number) => ({ avatar: avatarOf?.(seat), dead: deadOf?.(seat), spell: useGifts.getState().spells.get(seat) }), mid = spots.mid ?? { x: innerWidth / 2, y: innerHeight * 0.45 }
    return <div style={{ position: 'absolute', left: mid.x, top: mid.y, transform: 'translate(-50%, -50%)' }}><div style={{ animation: `gift-who ${giftMs(what)}ms ease-out both`, filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.4))' }}><LazyPairScene what={what} a={pal(gift.from)} b={pal(gift.to)} size={size} win={gift.win === gift.to ? 1 : 0} /></div></div>
  }
  // 邀请：被邀请的人看底下的按钮
  if (INVITES.includes(what) && (gift.to === me || !spots?.to)) return null
  // 会弹的、陨石：看得到小镇就在小镇里演，被砸的人也一样看
  if (spots?.to && me !== HOST_SEAT && !calm()) {
    if (what === 'meteor') return <Meteor to={spots.to} />
    if (what === 'ball' || what === 'boomerang') {
      const from = spots.from ?? { x: innerWidth / 2, y: innerHeight, r: 60 }
      return <Bounce what={what} stops={[from, spots.to, ...(what === 'boomerang' ? [from] : spots.also.filter((p) => !!p))]} end={what === 'ball' || !!gift.also?.length} />
    }
  }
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

/** 有人邀请自己击掌、干杯、决斗：点了就一起做，不点几秒后自己消失 */
/** 自己的座位底下最近的那排按钮离屏幕底多远：邀请条停在它上面，不盖住按钮（AI 说书多一排） */
function aboveButtons(me: number): number | undefined {
  const seat = document.querySelector(`[data-seat="${me}"]`)?.getBoundingClientRect().bottom
  if (seat === undefined) return undefined
  const tops = [...document.querySelectorAll('button:not([data-seat])')].map((b) => b.getBoundingClientRect()).filter((r) => r.width && r.top >= seat - 4 && r.top < innerHeight).map((r) => r.top)
  return tops.length ? innerHeight - Math.min(...tops) + 6 : undefined
}
function Asks({ me, nameOf, onAnswer }: { me: number; nameOf: Names; onAnswer: (id: string) => void }) {
  const mine = useGifts((s) => s.asks.filter((g) => g.to === me).at(-1)), id = mine?.id
  const bottom = useMemo(() => (id ? aboveButtons(me) : undefined), [id, me])
  if (!mine) return null
  return createPortal(
    <div role="status" key={mine.id} className="st-raised" style={{ position: 'fixed', zIndex: 2851, left: 0, right: 0, margin: '0 auto', width: 'max-content', bottom: bottom ?? 'calc(env(safe-area-inset-bottom) + 156px)', maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 12px', borderRadius: 18, background: 'var(--paper)', color: 'var(--ink)', boxShadow: '0 6px 22px rgba(0,0,0,.28)', animation: `gift-ask ${INVITE_MS}ms ease-out both` }}>
      <style>{GIFT_CSS}</style>
      <GiftIcon what={mine.what} size={32} />
      <span style={{ ...rounded(15.5, 800), minWidth: 0, lineHeight: 1.25 }}>{lineText(mine, me, nameOf)}</span>
      <button onClick={() => onAnswer(mine.id)} style={{ ...rounded(16, 900), flexShrink: 0, height: 44, padding: '0 20px', borderRadius: 13, background: 'var(--ink)', color: 'var(--paper)' }}>{reply[mine.what]}</button>
    </div>,
    document.body,
  )
}

/** me：玩家页自己坐几号，说书人是 21（HOST_SEAT），旁观是 -1 */
export function GiftLayer({ me, nameOf, avatarOf, deadOf, onAnswer }: { me: number; nameOf: Names; /** 玩家页给：画被扔的人 */ avatarOf?: Avatars; deadOf?: (seat: number) => boolean; /** 玩家页给：回应邀请 */ onAnswer?: (id: string) => void }) {
  const list = useGifts((s) => s.list)
  const flying = !list.length ? null : createPortal(
    <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 2850, pointerEvents: 'none', overflow: 'hidden' }}>
      <style>{GIFT_CSS}</style>
      {/* 扔给说书人的，他自己只看到顶上一行字，不挡他的屏幕（用户 2026-12-31 要的） */}
      {list.filter((g) => me !== HOST_SEAT || g.to !== HOST_SEAT).map((g) => <Flying key={g.id} gift={g} me={me} avatarOf={avatarOf} deadOf={deadOf} />)}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 10px)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        {list.filter((g) => g.met || g.to !== me || !INVITES.includes(g.what)).slice(-3).map((g) => (
          <Line key={g.id} gift={g} text={lineText(g, me, nameOf)} nameOf={nameOf} />
        ))}
      </div>
    </div>,
    document.body,
  )
  return <>{flying}{onAnswer && me >= 0 ? <Asks me={me} nameOf={nameOf} onAnswer={onAnswer} /> : null}</>
}
