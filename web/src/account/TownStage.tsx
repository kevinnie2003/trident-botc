// 对局进行中的小镇：白天站在广场上（死了的是幽灵）、提名和投票的场面、入夜后睡觉。
// 只用公开的东西（座位、昵称、头像、死活、谁举了手），不按角色、阵营换样子
import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Hand } from 'lucide-react'
import { rounded } from '../ui/kit'
import { CLOCK_UP, crowdLayout, dressed, HORIZON, HOST_SEAT, HUNG, tagOf, TALL, TOWN_K, type CrowdPerson } from './crowd'
import { Platform } from './DeathScene'
import { COLORS, decodeLook, encodeLook, MOVE_ITEMS, type Look } from './look'
import { dollSvg, type Layer } from './lookArt'
import { crowdTag, Person, scene, useBox } from './LookCrowd'
import { LookScene } from './LookFigure'
import { pixelSvg } from './lookPixel'
import { MoveFigure } from './MoveFigure'
import './townStage.css'

export interface TownPerson extends CrowdPerson { dead?: boolean }

/** 一个人站着：死了的是幽灵；move 是正在做的动作 */
const Standing = memo(function Standing({ p, size, move, pets }: { p: TownPerson; size: number; move?: string; pets?: boolean }) {
  const man = dressed(p.avatar) && (move || pets) ? <MoveFigure code={p.avatar} move={move ?? 'none'} size={size} pets={pets} /> : <Person avatar={p.avatar} size={size} />
  return p.dead ? <div className="ts-ghost" style={{ '--i': p.seat % 5 } as CSSProperties}>{man}</div> : man
})

/** 说书人的脚和名字牌在地平线下面多少 */
const HUNG_FOOT = Math.ceil(HUNG * (0.25 + TALL) - CLOCK_UP + 20)
/** 上面有几条提示时画面往下挪：地平线跟着这一块的顶走，说书人不被提示和第一排的人挡住。返回第一排上面要空多少 */
function useHorizon() {
  const ref = useRef<HTMLDivElement>(null), [gap, setGap] = useState(0), [k, setK] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current, root = document.documentElement
    if (!el) return
    const run = () => {
      const { top, width, height } = el.getBoundingClientRect(), big = width < 600 ? 0.78 : Math.min(1.5, Math.max(0.9, height / 700))
      // 钟楼和说书人只占上面一小条，地方留给玩家（用户 2026-12-31 要的）
      const y = top + 128 * big
      root.style.setProperty('--town-k', big.toFixed(2)); setK(big)
      root.style.setProperty('--horizon', `${Math.round(y)}px`)
      const above = Math.max(0, Math.round(y + HUNG_FOOT * big - top))
      setGap(above)
    }
    run()
    const seen = new ResizeObserver(run); seen.observe(el)
    return () => { seen.disconnect(); root.style.removeProperty('--horizon'); root.style.removeProperty('--town-k') }
  }, [])
  return { ref, gap, k }
}

const PICKED = 'drop-shadow(0 0 2px #fff) drop-shadow(0 0 5px #fff)'
/** 底下那一条多高 */
const TRAY = 54

/** 白天的小镇。acts 是正在做动作的人；me 是自己；children 盖在画面底下（选动作的那一排） */
export function DayTown({ people, me = -1, picked, acts, onPick, max = 118, sky, children, style }: { /** 写在钟楼左边天上的 */ sky?: ReactNode; people: TownPerson[]; me?: number; /** 点中的人描一圈白 */ picked?: number; acts?: ReadonlyMap<number, string>; onPick?: (p: TownPerson) => void; max?: number; children?: ReactNode; style?: CSSProperties }) {
  const top = useHorizon(), { ref, w, h } = useBox()
  // 底下固定留一条放道具、动作，点开时人不重排；人多屏小留不出来就让那一条盖在人上面，也不重排
  const less = crowdLayout(people.length, w, h - TRAY, max * top.k, true), over = less.size < 40, { size, rows } = over ? crowdLayout(people.length, w, h, max * top.k) : less
  let from = 0
  return (
    <div ref={top.ref} style={{ position: 'relative', paddingTop: top.gap, boxSizing: 'border-box', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', pointerEvents: 'none', ...style }}>
      {sky ? <div style={{ position: 'absolute', left: 0, top: 4 }}>{sky}</div> : null}
      <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, padding: `6px 0 ${over ? 0 : TRAY}px`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
        {size < 34 ? null : rows.map((n, k) => (
          <div key={k} style={{ display: 'flex' }}>
            {people.slice(from, from += n).map((p) => {
              const label = tagOf(p)
              return (
                <div key={p.seat} style={{ position: 'relative', flex: 1, minWidth: 0, padding: '0 1px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  {onPick ? <button data-seat={p.seat} aria-label={label} onClick={() => onPick(p)} style={{ position: 'absolute', inset: 0, padding: 0, background: 'none', pointerEvents: 'auto' }} /> : null}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '100%', pointerEvents: 'none', filter: p.seat === picked ? PICKED : undefined }}>
                    <Standing p={p} size={size} move={acts?.get(p.seat)} pets />
                    <span style={{ ...crowdTag, marginTop: -4, marginBottom: 8, ...(p.seat === me ? { background: '#fff', color: '#1d1a22' } : p.dead ? { background: 'rgba(90,92,104,.62)' } : null) }}>{label}</span>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {children ? <div style={{ position: 'absolute', left: -16, right: -16, bottom: 0, padding: '6px 16px', pointerEvents: 'auto', background: over ? 'color-mix(in srgb, var(--mainbg) 94%, transparent)' : undefined }}>{children}</div> : null}
    </div>
  )
}

/** 第 1 天起说书人就吊在钟楼上了（用户 2026-12-31 要的）：绳子拴在钟的指针上、绑着他的胸口，风一吹就晃。位置跟着底图上的钟楼，画在页面这一层 */
export function HungTeller({ p, picked, onPick }: { p: TownPerson; picked?: boolean; onPick?: () => void }) {
  const code = useMemo(() => { const l = decodeLook(p.avatar); return l ? encodeLook({ ...l, face: 'dizzy', hand: 'none', pet: 'none' }) : '' }, [p.avatar]), size = HUNG
  return (
    <button aria-label={tagOf(p)} data-seat={HOST_SEAT} disabled={!onPick} onClick={onPick} className="ts-hung" style={{ top: `calc(${HORIZON} - ${CLOCK_UP}px * ${TOWN_K})`, transform: `scale(${TOWN_K})`, transformOrigin: '50% 0', width: size, marginLeft: -size / 2, filter: picked ? PICKED : undefined }}>
      <span className="ts-swing">
        <svg viewBox="0 -76 200 336" width={size} height={size * 1.68} aria-hidden style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}><path d="M100 -76V-30L64 150M100 -30L136 150" stroke="#7d5a34" strokeWidth="9" fill="none" strokeLinejoin="round" /></svg>
        <span style={{ display: 'block', paddingTop: size * 0.25 }}><MoveFigure code={code} move="none" size={size} /></span>
        <svg viewBox="0 -76 200 336" width={size} height={size * 1.68} aria-hidden style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}><path d="M66 158Q100 172 134 158" stroke="#7d5a34" strokeWidth="10" fill="none" strokeLinecap="round" /><path d="M66 158Q100 172 134 158" stroke="#c79a5e" strokeWidth="5" strokeDasharray="7 6" fill="none" /></svg>
      </span>
      <span style={{ ...crowdTag, maxWidth: 'none', marginTop: -3, transform: `scale(calc(1 / ${TOWN_K}))`, transformOrigin: 'top' }}>{tagOf(p)}</span>
    </button>
  )
}

/** 空出手来指人 */
const emptyHanded = (avatar?: string) => { const l = dressed(avatar) ? decodeLook(avatar) : null; return l ? encodeLook({ ...l, hand: 'none' }) : avatar }

/** 选一个动作当众做 */
export function MoveTray({ code, onPick }: { code: string; onPick: (move: string) => void }) {
  const mine = decodeLook(code)?.move, list = MOVE_ITEMS.filter((x) => x.id !== 'none' && (!x.unlock || x.id === mine))
  return (
    <div className="scroll-hidden" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -16px', padding: '0 16px' }}>
      {list.map((x) => (
        <button key={x.id} onClick={() => onPick(x.id)} style={{ ...rounded(14, 800), flexShrink: 0, height: 42, padding: '0 14px 0 8px', borderRadius: 12, background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
          <MoveFigure code={code} move={x.id} size={27} />{x.name()}
        </button>
      ))}
    </div>
  )
}

/** 提名：提名的人指着被提名的人 */
export function TrialDuel({ from, to }: { from: TownPerson; to: TownPerson }) {
  const { ref, w, h } = useBox(), size = Math.floor(Math.min((h - 34) / TALL, w * 0.47)), self = from.seat === to.seat
  const one = (p: TownPerson, flip: boolean) => (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ transform: flip ? 'scaleX(-1)' : undefined }}><Standing p={flip || self ? p : { ...p, avatar: emptyHanded(p.avatar) }} size={size} move={flip || self ? 'gasp' : 'point'} /></div>
      <span style={{ ...crowdTag, marginTop: -4 }}>{tagOf(p)}</span>
    </div>
  )
  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      <div style={{ position: 'absolute', inset: 0, padding: '6px 6px 7%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>{size > 0 ? <>{one(from, false)}{self ? null : one(to, true)}</> : null}</div>
    </div>
  )
}

/** 投票结果：被提名的人在上面（够票的站上处决台），下面是全场，举手的人亮着、头上有一只手 */
export function TrialVotes({ people, to, votes, up, style }: { people: TownPerson[]; to: TownPerson; votes: ReadonlySet<number>; /** 上了处决台 */ up: boolean; style?: CSSProperties }) {
  const { ref, w, h } = useBox(), wide = w > 600, top = Math.min(wide ? 230 : 136, Math.max(64, (h - 190) * (wide ? 0.32 : 0.42))), stage = top * TALL + (up ? top * 0.33 : 0) + 30
  const { size, rows } = crowdLayout(people.length, w, h - stage, wide ? 118 : 74)
  let from = 0
  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, ...style }}>
      <div style={{ position: 'absolute', inset: 0, padding: '8px 6px 6px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className={up ? 'ts-up' : undefined} style={{ marginBottom: up ? -top * 0.04 : 0 }}><Standing p={to} size={top} move="gasp" /></div>
          {up ? <div className="ts-stand"><Platform size={top} open={false} /></div> : null}
          <span style={{ ...crowdTag, position: 'absolute', bottom: up ? top * 0.06 : -8 }}>{tagOf(to)}</span>
        </div>
        <div style={{ alignSelf: 'stretch' }}>
          {size < 26 ? null : rows.map((n, k) => (
            <div key={k} style={{ display: 'flex' }}>
              {people.slice(from, from += n).map((p) => {
                const hand = votes.has(p.seat)
                return (
                  <div key={p.seat} style={{ flex: 1, minWidth: 0, padding: '0 1px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ position: 'relative', filter: hand ? undefined : 'brightness(.62) saturate(.6)' }}>
                      <Standing p={p} size={size} move={hand ? 'raise' : undefined} />
                      {hand ? <span className="ts-hand" style={{ '--i': p.seat } as CSSProperties}><Hand size={15} strokeWidth={2.6} /></span> : null}
                    </div>
                    <span style={{ ...crowdTag, ...rounded(11, 800), lineHeight: '16px', padding: '0 4px', marginTop: -4, marginBottom: 6, ...(hand ? { background: '#fff', color: '#1d1a22' } : null) }}>{tagOf(p)}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const HEAD: Layer[] = ['hairBack', 'head', 'hair', 'hat']
/** 睡在床上：盖着自己衣服颜色的被子，宠物趴在脚边 */
const Bed = memo(function Bed({ p, size }: { p: TownPerson; size: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, ''), look = useMemo(() => (dressed(p.avatar) ? decodeLook(p.avatar) : null), [p.avatar])
  const art = useMemo(() => {
    if (!look) return null
    const l: Look = { ...look, face: 'asleep' }, draw = (layers: Layer[]) => (l.style === 'p' ? pixelSvg(l, layers) : dollSvg(l, uid, layers).replace(/^<ellipse[^>]*\/>/, ''))
    return { head: draw(HEAD), pet: look.pet === 'none' ? '' : draw(['pet']) }
  }, [look, uid])
  const quilt = look ? COLORS[look.wearColor] ?? '#5b6785' : '#8d898a'
  return (
    <svg width={size} height={size * 1.06} viewBox="-6 -14 212 225" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <path d="M14 200V84Q14 66 32 66H168Q186 66 186 84V200Z" fill="#7a5236" stroke="#4d321f" strokeWidth="4" />
      <rect x="24" y="78" width="152" height="122" rx="10" fill="#f1ece4" />
      <rect x="36" y="82" width="128" height="58" rx="24" fill="#fff" stroke="#d8d0c6" strokeWidth="3" />
      <g className="ts-breath">
        {art ? <g dangerouslySetInnerHTML={{ __html: art.head }} /> : <path d="M56 90C54 56 76 46 100 46s46 10 44 44c0 28-18 44-44 44S56 118 56 90Z" fill="#a9a5a6" stroke="#8d898a" strokeWidth="2.5" />}
      </g>
      <path d="M18 142Q58 128 100 134T182 142V200Q182 208 174 208H26Q18 208 18 200Z" fill={quilt} stroke="rgba(0,0,0,.38)" strokeWidth="4" />
      <path d="M18 142Q58 128 100 134T182 142V158Q140 148 100 150T18 158Z" fill="#fff" opacity=".88" />
      <path d="M60 158V206M100 153V208M140 158V206M20 182H180" stroke="#fff" strokeWidth="3" opacity=".2" />
      {art?.pet ? <g className="ts-breath" transform="translate(-14 -28) scale(.94)" dangerouslySetInnerHTML={{ __html: art.pet }} /> : null}
      {[0, 1, 2].map((i) => <path key={i} className="ts-z" style={{ '--i': i, '--k': p.seat % 4 } as CSSProperties} transform={`translate(${148 + i * 7} ${52 - i * 5})`} d="M0 0H17V4L6 15H17V20H-1V16L10 5H0Z" fill="#cfe0ff" />)}
    </svg>
  )
})

/** 夜里的主屏：活着的人全都在睡，谁醒着看不出来。压得很暗，免得手机一亮被旁边的人看出来（用户 2026-12-31 要的） */
export function NightTown({ people }: { people: TownPerson[] }) {
  const { ref, w, h } = useBox(), n = people.length
  // 挑一排几个人时床最大
  const [size, cols] = [2, 3, 4, 5].map((k) => [Math.floor(Math.min(w / k - 8, (h / Math.ceil(n / k) - 24) / 1.06, 112)), k]).reduce((a, b) => (b[0] > a[0] ? b : a))
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'flex-end', filter: 'brightness(.5) saturate(.75)' }}>
      {size < 30 ? null : people.map((p) => (
        <div key={p.seat} style={{ width: `${100 / cols}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, marginTop: 6 }}>
          <Bed p={p} size={size} />
          <span style={{ ...crowdTag, marginTop: -2 }}>{tagOf(p)}</span>
        </div>
      ))}
    </div>
  )
}

/** 入夜后全镇睡觉，只画活着的人 */
export function SleepTown({ people }: { people: TownPerson[] }) {
  const n = people.length, cols = n <= 4 ? Math.max(n, 2) : n <= 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 12 ? 6 : 5, { ref, w } = useBox(), size = Math.min(96, Math.floor((w - 16) / cols) - 4)
  return (
    <div ref={ref} style={{ position: 'relative', alignSelf: 'stretch', flexShrink: 0, borderRadius: 18, overflow: 'hidden', background: '#141b33' }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.85 }}><LookScene code={scene('night')} part="bg" /></div>
      <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', padding: '14px 8px 10px', rowGap: 8 }}>
        {size > 0 ? people.map((p) => (
          <div key={p.seat} style={{ width: `${100 / cols}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}>
            <Bed p={p} size={size} />
            <span style={{ ...crowdTag, ...rounded(11, 800), lineHeight: '16px', marginTop: -2 }}>{tagOf(p)}</span>
          </div>
        )) : null}
      </div>
    </div>
  )
}
