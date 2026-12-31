// 对局里的人穿着装扮出场：开局前站在一起、获胜方合影、MVP 登场、AI 说书的提名、被扔道具。没装扮的画一个灰色小人。
// 只用公开的东西（座位、昵称、头像），不按角色、阵营换样子，夜里不画，看不出谁是谁
import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import type { GiftKind } from '../net/protocol'
import { GiftIcon, GiftSplat } from '../ui/GiftArt'
import { crowdLayout, dressed, tagOf, TALL, type CrowdPerson } from './crowd'
import { decodeLook, DEFAULT_LOOK, encodeLook } from './look'
import { Entrance } from './lookEffects'
import { LookFigure, LookScene } from './LookFigure'
import { MoveFigure } from './MoveFigure'

const scenes: Record<string, string> = {}
/** 只有背景的一套，给大画面垫底 */
export const scene = (bg: string) => (scenes[bg] ??= encodeLook({ ...DEFAULT_LOOK, bg }))

/** 一个人的全身，不带背景。没装扮的是灰色小人。moves：做他自己选的动作，宠物能点 */
export const Person = memo(function Person({ avatar, size, live, moves }: { avatar?: string; size: number; live?: boolean; moves?: boolean }) {
  const look = dressed(avatar) ? decodeLook(avatar) : null
  if (moves && look && (look.move !== 'none' || look.pet !== 'none')) return <MoveFigure code={avatar!} size={size} live={live} pets />
  if (look) return <LookFigure bare code={avatar!} size={size} live={live} radius={0} />
  return (
    <svg width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden style={{ display: 'block', flexShrink: 0 }} fill="#a9a5a6" stroke="#8d898a" strokeWidth="2.5">
      <path d="M100 138C74 138 62 158 58 190L52 240Q52 250 62 250H138Q148 250 148 240L142 190C138 158 126 138 100 138Z" />
      <path d="M56 90C54 56 76 46 100 46s46 10 44 44c0 28-18 44-44 44S56 118 56 90Z" />
    </svg>
  )
})

/** 他选的登场特效 */
const enterOf = (avatar?: string) => (dressed(avatar) && decodeLook(avatar)?.enter) || 'none'

/** 名字牌 */
export const crowdTag: CSSProperties = { ...rounded(12, 800), lineHeight: '18px', color: '#fff', background: 'rgba(0,0,0,.58)', borderRadius: 99, padding: '0 5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', boxSizing: 'border-box', position: 'relative' }

/** 量外面的框多大 */
export function useBox() {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, ...box }
}

/** 站在同一个背景前。fill 占满外面剩下的高度，不然按人数要多高给多高；width 给了就不量（画成图片时）；onPick 点一个人；live 特效会动、做动作；arrived 是刚来的座位，演他选的登场特效 */
export function LookCrowd({ people, bg, fill, width, max = 150, live, onPick, arrived, style }: {
  people: CrowdPerson[]; /** 不给就没有底，人直接站在页面上 */ bg?: string; fill?: boolean; width?: number; max?: number; live?: boolean; onPick?: (p: CrowdPerson) => void; arrived?: ReadonlySet<number>; style?: CSSProperties
}) {
  const { ref, w, h } = useBox()
  const { size, rows, height } = crowdLayout(people.length, width ?? w, fill ? h : undefined, max)
  let from = 0
  // 从前排排起，座位号小的在后排
  return (
    <div ref={ref} style={{ position: 'relative', ...(bg ? { borderRadius: 20, overflow: 'hidden', background: '#2b2733' } : null), width, ...(fill ? { flex: 1, minHeight: 0 } : { height, flexShrink: 0 }), ...style }}>
      {bg ? <div style={{ position: 'absolute', inset: 0 }}><LookScene code={scene(bg)} part="bg" /></div> : null}
      {/* 框太矮，人小得看不清就只留背景 */}
      {size < 34 ? null : (
        <div style={{ position: 'absolute', inset: 0, padding: '6px 6px 8px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          {rows.map((n, k) => {
            const row = people.slice(from, from += n)
            return (
              <div key={k} style={{ display: 'flex' }}>
                {row.map((p) => {
                  const label = tagOf(p)
                  const pick = onPick && dressed(p.avatar) ? onPick : undefined
                  const man = <Person avatar={p.avatar} size={size} live={live} moves={live} />
                  const body = <>{live ? <Entrance id={arrived?.has(p.seat) ? enterOf(p.avatar) : 'none'} size={size}>{man}</Entrance> : man}<span style={{ ...crowdTag, marginTop: -4, marginBottom: 8 }}>{label}</span></>
                  // 占满分到的那一格，名字比人宽也写得下
                  const box: CSSProperties = { position: 'relative', flex: 1, minWidth: 0, padding: '0 1px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', animation: width ? undefined : 'st-pop .3s ease-out' }
                  // 点人的按钮垫在下面、铺满一格，宠物的按钮在它上面
                  return (
                    <div key={p.seat} style={box}>
                      {pick ? <button aria-label={label} onClick={() => pick(p)} style={{ position: 'absolute', inset: 0, padding: 0, background: 'none' }} /> : null}
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '100%', pointerEvents: 'none' }}>{body}</div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** MVP 登场：舞台上的全身，下面写名字。并列的站在一起 */
export function MvpStage({ people, title, children }: { people: CrowdPerson[]; title: string; children: ReactNode }) {
  const { ref, w } = useBox()
  const size = Math.floor(Math.min(230, (w - 16) / people.length))
  return (
    <div ref={ref} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#15131c', color: '#fff' }}>
      <div style={{ position: 'absolute', inset: 0 }}><LookScene code={scene('stage')} part="bg" /></div>
      {/* 人站在字上面，脚被压暗的那一截盖住一点 */}
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', minHeight: 200, paddingTop: 14, animation: people.some((p) => enterOf(p.avatar) !== 'none') ? undefined : 'st-rise .6s cubic-bezier(.2,.8,.2,1) both' }}>
        {size > 0 ? people.map((p) => <Entrance key={p.seat} id={enterOf(p.avatar)} size={size}><Person avatar={p.avatar} size={size} live moves /></Entrance>) : null}
      </div>
      <div style={{ position: 'relative', marginTop: -46, padding: '46px 16px 14px', background: 'linear-gradient(to top, rgba(0,0,0,.92) 60%, rgba(0,0,0,0))', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ ...rounded(14, 900), color: '#ffd36b' }}>{title}</div>
        {children}
      </div>
    </div>
  )
}

/** AI 说书的提名：提名的人在左边，被提名的在右边，面对面站着。on 是正在发言的座位；-1 号是说书人 */
export function Duelists({ from, to, on, height = 176 }: { from: CrowdPerson; to: CrowdPerson; on: number; height?: number }) {
  const size = Math.floor((height - 30) / TALL), self = from.seat === to.seat
  const one = (p: CrowdPerson, flip: boolean) => (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', filter: p.seat === on || self ? undefined : 'brightness(.55)', transition: 'filter .3s' }}>
      <div style={{ transform: flip ? 'scaleX(-1)' : undefined }}><Person avatar={p.avatar} size={size} live={p.seat === on} /></div>
      <span style={{ ...crowdTag, marginTop: -4 }}>{p.seat < 0 ? t('说书人') : `${p.seat + 1} ${p.name}`}</span>
    </div>
  )
  return (
    <div style={{ position: 'relative', height, borderRadius: 20, overflow: 'hidden', background: '#2b2733', flexShrink: 0 }}>
      <div style={{ position: 'absolute', inset: 0 }}><LookScene code={scene('grave')} part="bg" /></div>
      <div style={{ position: 'absolute', inset: 0, padding: '6px 10px 8px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
        {one(from, false)}{self ? null : one(to, true)}
      </div>
    </div>
  )
}

/** 被扔了道具的人：鸡蛋、番茄砸在身上，花拿在手里。n 用来让每次砸的地方不一样；ms 飞过来要多久 */
export function GiftTarget({ avatar, what, size, n, ms }: { avatar: string; what: GiftKind; size: number; n: number; ms: number }) {
  const look = decodeLook(avatar)
  if (!look) return null
  const flower = what === 'flower', code = flower ? encodeLook({ ...look, hand: 'none' }) : avatar
  // 手在画面的 (150, 170)；脸和胸口在 (100, 90) 到 (100, 180)
  // 水桶扣在头上
  const at = flower ? { x: 0.75, y: 0.66 } : what === 'bucket' ? { x: 0.5, y: 0.35 } : { x: 0.36 + (n % 29) / 100, y: 0.36 + (n % 23) / 100 }
  const s = size * (flower ? 0.46 : 0.62), icon = Math.max(30, size * 0.34)
  const place = (k: number): CSSProperties => ({ position: 'absolute', left: size * at.x - k / 2, top: size * TALL * at.y - k / 2, width: k, height: k })
  return (
    <div style={{ position: 'relative', width: size, height: size * TALL }}>
      <Person avatar={code} size={size} live />
      <div style={{ ...place(flower ? s : icon), '--dx': `${n % 2 ? size * 1.3 : -size * 1.3}px`, '--dy': `${size * 1.1}px`, animation: `gift-fly ${ms}ms cubic-bezier(.3,.1,.6,1) both${flower ? '' : `, gift-hide 1ms ${ms}ms forwards`}` } as CSSProperties}><GiftIcon what={what} size={flower ? s : icon} /></div>
      {flower ? null : <div style={{ ...place(s), animation: `gift-stick .22s ${ms - 40}ms ease-out both` }}><GiftSplat what={what} size={s} /></div>}
    </div>
  )
}
