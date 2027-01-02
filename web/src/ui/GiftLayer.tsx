// 有人扔了道具（net/gifts.ts）：只在小镇里演，看着它从一个人那里飞过去砸在另一个人身上，只盖住那个小人，不弹字，自己被扔也一样。
// 画在小镇那一层、裁到小镇的范围：顶栏、按钮、盖在上面的角色页都挡不住（用户 2027-01-01 要的，以前道具盖着板子看不清）。
// 说书人的屏幕上只有一行字。不挡点按。所有人都看得到同一件事，不会泄露什么
import { Fragment, useEffect, useMemo, useLayoutEffect, useState } from 'react'
import { GIFT_FLY as FLY, GIFT_MS, giftMs, SPELLS, useGifts } from '../net/gifts'
import { type Gift, type GiftKind, INVITE_MS, INVITES } from '../net/protocol'
import { t } from '../i18n'
import { rounded } from './kit'
import { GiftIcon, GiftSplat } from './GiftArt'
import { GIFT_CSS } from './giftCss'
import { HOST_SEAT } from '../account/crowd'
import { LazyDucks, LazyFireworks, LazyPairScene } from '../account/LazyAvatar'

const giftSaid: Record<GiftKind, string> = { bucket: t('水桶##句中'), egg: t('鸡蛋##句中'), tomato: t('番茄##句中'), flower: t('鲜花##句中'), pie: t('奶油派##句中'), confetti: t('彩带##句中'), pillow: t('枕头##句中'),
  bomb: t('炸弹##句中'), crown: t('王冠##句中'),
  frog: t('青蛙药水##句中'), shrink: t('缩小药水##句中'), bighead: t('大头药水##句中'), ball: t('弹力球##句中'), boomerang: t('回旋镖##句中'), meteor: t('陨石##句中'), cappuccino: t('卡布奇诺##句中'), fireworks: '', ducks: '', highfive: '', cheers: '', duel: '' }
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
function Throw({ gift, from, to: mid, size: full }: { gift: Gift; from: { x: number; y: number }; to: Spot; size: number }) {
  // 咖啡杯只扣在头上，露出脸和身子
  const cup = gift.what === 'cappuccino', size = cup ? full * 0.72 : full, to = cup ? { ...mid, y: mid.y - mid.r * 0.56 } : mid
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
  const big = hitSize(to), hit = big * 1.25, dx = innerWidth * 0.45, dy = -to.y - big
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

/** 小镇在屏幕上从哪到哪 */
type Stage = { top: number; bottom: number }

function Flying({ gift, me, stage, avatarOf, deadOf }: { gift: Gift; me: number; stage: Stage; avatarOf: Avatars; deadOf: (seat: number) => boolean }) {
  const what = gift.what
  // 扔出来那一刻座位在哪；之后滑动了也不追
  const [spots, setSpots] = useState<{ from: Spot | null; to: Spot | null; also: (Spot | null)[]; /** 所有看得到的人的正中间 */ mid: Spot | null } | null>(null)
  useLayoutEffect(() => {
    // 被别的页面盖住、滑到外面的人不算
    const seen = (seat: number) => { const p = seatAt(seat); return p && document.elementFromPoint(p.x, p.y)?.closest(`[data-seat="${seat}"]`) ? p : null }
    const all = [...document.querySelectorAll<HTMLElement>('[data-seat]')].map((el) => Number(el.dataset.seat)).filter((n) => n !== HOST_SEAT).map(seen).filter((p) => !!p), xs = all.map((p) => p.x), ys = all.map((p) => p.y)
    setSpots({ from: seen(gift.from), to: seen(gift.to), also: (gift.also ?? []).map(seen), mid: all.length > 1 ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, r: all[0].r } : null })
  }, [gift])
  if (!spots) return null
  const n = parseInt(gift.id.slice(0, 4), 16) || 0, { mid, from, to } = spots
  // 铺满小镇的；手机设了减少动态效果的不画
  if (what === 'fireworks' || what === 'ducks' || gift.met) {
    if (calm() || !mid) return null
    if (what === 'fireworks') return <div style={{ position: 'absolute', left: 0, right: 0, top: stage.top, height: stage.bottom - stage.top }}><LazyFireworks w={innerWidth} h={stage.bottom - stage.top} from={from ? { ...from, y: from.y - stage.top } : undefined} /></div>
    if (what === 'ducks') return <LazyDucks w={innerWidth} y={to ? to.y + to.r * 0.55 : innerHeight * 0.72} size={Math.min(64, innerWidth * 0.14)} />
    const size = Math.min(170, innerWidth * 0.34), pal = (seat: number) => ({ avatar: avatarOf(seat), dead: deadOf(seat), spell: useGifts.getState().spells.get(seat) })
    return <div style={{ position: 'absolute', left: mid.x, top: mid.y, transform: 'translate(-50%, -50%)' }}><div style={{ animation: `gift-who ${giftMs(what)}ms ease-out both`, filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.4))' }}><LazyPairScene what={what} a={pal(gift.from)} b={pal(gift.to)} size={size} win={gift.win === gift.to ? 1 : 0} /></div></div>
  }
  // 邀请：被邀请的人看底下的按钮
  if (!to || (INVITES.includes(what) && gift.to === me)) return null
  if (!calm()) {
    if (what === 'meteor') return <Meteor to={to} />
    if (what === 'ball' || what === 'boomerang') {
      const start = from ?? { x: innerWidth / 2, y: innerHeight, r: 60 }
      return <Bounce what={what} stops={[start, to, ...(what === 'boomerang' ? [start] : spots.also.filter((p) => !!p))]} end={what === 'ball' || !!gift.also?.length} />
    }
  }
  return <Throw gift={gift} from={from ?? { x: innerWidth * (n % 2 ? 0.9 : 0.1), y: innerHeight }} to={to} size={hitSize(to)} />
}

/** 有人邀请自己击掌、干杯、决斗：点了就一起做，不点几秒后自己消失 */
/** 自己的座位底下最近的那排按钮离屏幕底多远：邀请条停在它上面，不盖住按钮（AI 说书多一排） */
function aboveButtons(me: number): number | undefined {
  const seat = document.querySelector(`[data-seat="${me}"]`)?.getBoundingClientRect().bottom
  if (seat === undefined) return undefined
  const tops = [...document.querySelectorAll('button:not([data-seat], [data-seat] *)')].map((b) => b.getBoundingClientRect()).filter((r) => r.width && r.top >= seat - 4 && r.top < innerHeight).map((r) => r.top)
  return tops.length ? innerHeight - Math.min(...tops) + 6 : undefined
}
export function GiftAsks({ me, nameOf, onAnswer }: { me: number; nameOf: Names; onAnswer: (id: string) => void }) {
  const mine = useGifts((s) => s.asks.filter((g) => g.to === me).at(-1)), id = mine?.id
  const bottom = useMemo(() => (id ? aboveButtons(me) : undefined), [id, me])
  if (!mine) return null
  return (
    <div role="status" key={mine.id} className="st-raised" style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, margin: '0 auto', width: 'max-content', bottom: bottom ?? 'calc(env(safe-area-inset-bottom) + 156px)', maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 12px', borderRadius: 18, background: 'var(--paper)', color: 'var(--ink)', boxShadow: '0 6px 22px rgba(0,0,0,.28)', animation: `gift-ask ${INVITE_MS}ms ease-out both` }}>
      <style>{GIFT_CSS}</style>
      <GiftIcon what={mine.what} size={32} />
      <span style={{ ...rounded(15.5, 800), minWidth: 0, lineHeight: 1.25 }}>{lineText(mine, me, nameOf)}</span>
      <button onClick={() => onAnswer(mine.id)} style={{ ...rounded(16, 900), flexShrink: 0, height: 44, padding: '0 20px', borderRadius: 13, background: 'var(--ink)', color: 'var(--paper)' }}>{reply[mine.what]}</button>
    </div>
  )
}

/** 最近一个道具写成一行字 */
export function GiftLine({ me, nameOf, style }: { /** 自己坐几号，说书人是 21（HOST_SEAT），旁观是 -1 */ me: number; nameOf: Names; /** 放在哪 */ style: React.CSSProperties }) {
  const g = useGifts((s) => s.list).filter((x) => x.met || x.to !== me || !INVITES.includes(x.what)).at(-1)
  return g ? (
    <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none', ...style }}>
      <style>{GIFT_CSS}</style>
      <Line key={g.id} gift={g} text={lineText(g, me, nameOf)} nameOf={nameOf} />
    </div>
  ) : null
}

/** 白天的小镇上演的道具，和小镇放在同一层 */
export function GiftLayer({ me, avatarOf, deadOf }: { me: number; avatarOf: Avatars; deadOf: (seat: number) => boolean }) {
  const list = useGifts((s) => s.list), some = list.length > 0, [stage, setStage] = useState<Stage | null>(null)
  useLayoutEffect(() => {
    const b = some ? document.querySelector('[data-gift-stage]')?.getBoundingClientRect() : undefined
    setStage(b ? { top: b.top, bottom: b.bottom } : null)
  }, [some])
  return (
    stage && some ? <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 3, pointerEvents: 'none', clipPath: `inset(${stage.top}px 0 calc(100% - ${stage.bottom}px) 0)` }}>
      <style>{GIFT_CSS}</style>
      {list.map((g) => <Flying key={g.id} gift={g} me={me} stage={stage} avatarOf={avatarOf} deadOf={deadOf} />)}
    </div> : null
  )
}
