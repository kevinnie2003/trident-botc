// 对局进行中的小镇：白天站在广场上（死了的是幽灵）、提名和投票的场面、入夜后睡觉。
// 只用公开的东西（座位、昵称、头像、死活、谁举了手），不按角色、阵营换样子
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Hand } from 'lucide-react'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { useGifts } from '../net/gifts'
import { useTalking } from '../remote/talking'
import { CLOCK_UP, crowdLayout, dressed, HORIZON, HOST_SEAT, HUNG, RING_TAG, stacks, tagOf, townRing, TALL, TOWN_K, type CrowdPerson, type TownRing } from './crowd'
import { Platform } from './DeathScene'
import { Accused, CALM, NOM_HIT, Strike } from './NominateFx'
import { COLORS, decodeLook, encodeLook, MOVE_ITEMS, type Look } from './look'
import { dollSvg, type Layer } from './lookArt'
import { crowdTag, NameTag, Person, scene, useBox } from './LookCrowd'
import { Spelled } from './GiftScenes'
import { LookScene } from './LookFigure'
import { pixelSvg } from './lookPixel'
import { MoveFigure } from './MoveFigure'
import './townStage.css'

export interface TownPerson extends CrowdPerson { dead?: boolean; /** 死了，死人票还在 */ ghost?: boolean; /** 旅行者的角色，大家都知道 */ role?: string }

/** 名字牌后面的小点：死人票还在 */
export const GhostDot = ({ p }: { p: TownPerson }) => (p.dead && p.ghost ? <span aria-label={t('还有死人票')} style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#fff', marginLeft: 4, verticalAlign: 1 }} /> : null)

/** 一个人站着：死了的是幽灵；move 是正在做的动作 */
export const Standing = memo(function Standing({ p, size, move, pets }: { p: TownPerson; size: number; move?: string; pets?: boolean }) {
  // 中了药水：样子变了，名字、死活照旧
  const spell = useGifts((s) => s.spells.get(p.seat))
  const man = spell ? <Spelled spell={spell} avatar={p.avatar} size={size} move={move} pets={pets} /> : dressed(p.avatar) && (move || pets) ? <MoveFigure code={p.avatar} move={move ?? 'none'} size={size} pets={pets} /> : <Person avatar={p.avatar} size={size} />
  return p.dead ? <div className="ts-ghost" style={{ '--i': p.seat % 5 } as CSSProperties}>{man}</div> : man
})

/** 说书人的脚和名字牌在地平线下面多少 */
const HUNG_FOOT = Math.ceil(HUNG * (0.25 + TALL) - CLOCK_UP + 20)
/** 上面有几条提示时画面往下挪：地平线跟着这一块的顶走，说书人不被提示和第一排的人挡住。AI 说书没有说书人，第一排往上站到房子前面。返回第一排上面要空多少 */
function useHorizon(hung: boolean) {
  const ref = useRef<HTMLDivElement>(null), [gap, setGap] = useState(0), [k, setK] = useState(1), [tall, setTall] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current, root = document.documentElement
    if (!el) return
    const run = () => {
      const { top, width, height } = el.getBoundingClientRect(), big = width < 600 ? 0.78 : Math.min(1.5, Math.max(0.9, height / 700))
      // 钟楼和说书人只占上面一小条，地方留给玩家（用户 2026-12-31 要的）
      const y = top + 128 * big
      root.style.setProperty('--town-k', big.toFixed(2)); setK(big)
      root.style.setProperty('--horizon', `${Math.round(y)}px`)
      const above = Math.max(0, Math.round(y + (hung ? HUNG_FOOT : -28) * big - top))
      setGap(above); setTall(height)
    }
    run()
    const seen = new ResizeObserver(run); seen.observe(el)
    return () => { seen.disconnect(); root.style.removeProperty('--horizon'); root.style.removeProperty('--town-k') }
  }, [hung])
  return { ref, gap, k, tall }
}

export const GLOW = 'drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 7px #fff)'
export const PICKED = 'drop-shadow(0 0 2px #fff) drop-shadow(0 0 5px #fff)'
/** 写在天上的那块最高多少 */
const SKY_MOST = 154
/** 底下那一条多高 */
const TRAY = 54

/** 圆桌上第 i 个人的框。不能用 transform 和层级，不然名字牌没法画在所有人上面 */
const spot = (ring: TownRing, i: number): CSSProperties => ({ position: 'absolute', left: ring.at[i].x - ring.cell / 2, top: ring.at[i].y - (ring.at[i].size * TALL + RING_TAG) / 2, width: ring.cell })
const ON_TOP: CSSProperties = { zIndex: 2, pointerEvents: 'none' }

/** 白天的小镇。acts 是正在做动作的人；me 是自己；children 盖在画面底下（选动作的那一排） */
export function DayTown({ people, me = -1, away, picked, acts, onPick, block, hung = true, max = 118, sky, children, style }: { /** 站在处决台上的人 */ block?: TownPerson; /** 钟楼上吊着说书人 */ hung?: boolean; /** 写在天上的 */ sky?: ReactNode; people: TownPerson[]; me?: number; /** 线上局：不在广场的人在哪 */ away?: Readonly<Record<number, string>>; /** 点中的人描一圈白 */ picked?: number; acts?: ReadonlyMap<number, string>; onPick?: (p: TownPerson) => void; max?: number; children?: ReactNode; style?: CSSProperties }) {
  const top = useHorizon(hung), { ref, w, h } = useBox()
  // 写在天上的字多时往下长，人给它让地方；最多四行左右，再多就在里面滑
  const note = useRef<HTMLDivElement>(null), [said, setSaid] = useState(0), some = !!sky, skyMost = Math.max(top.gap - 8, Math.min(SKY_MOST, top.tall - TRAY - 228), 0)
  useLayoutEffect(() => {
    const el = note.current
    if (!some || !el) { setSaid(0); return }
    const run = () => setSaid(el.offsetHeight)
    run()
    const seen = new ResizeObserver(run); seen.observe(el)
    return () => seen.disconnect()
  }, [some])
  // 屏幕矮、人多时，房子前面空着的那段也站人：不然人小得画不出来，广场上一个人都没有
  const roomy = Math.max(top.gap, said ? said + 10 : 0), left = top.tall - roomy
  const cramped = !hung && top.tall > 0 && w > 0 && !townRing(people.length, w, left - TRAY, max * top.k) && crowdLayout(people.length, w, left, max * top.k).size < 36
  // 底下固定留一条放道具、动作，点开时人不重排；人多屏小留不出来就让那一条盖在人上面，也不重排
  const less = crowdLayout(people.length, w, h - TRAY, max * top.k, true), flat = less.size < 40, grid = flat ? crowdLayout(people.length, w, h, max * top.k) : less
  // 大家围成一圈，自己在最下面；人多屏小围不下才一排排站
  const mine = Math.max(0, people.findIndex((p) => p.seat === me)), most = block ? Math.min(max * top.k, (h - TRAY) * 0.17) : max * top.k, ring = useMemo(() => townRing(people.length, w, h - TRAY, most, mine), [people.length, w, h, most, mine])
  const over = flat && !ring, { rows } = grid, cell = w / (rows.at(-1) ?? 1) - 2, stack = stacks(people, ring?.tags ?? cell), size = stack ? grid.size - 6 : grid.size
  const one = (p: TownPerson, size: number, cell: number, left?: boolean) => (
    <>
      {onPick && !left ? <button data-seat={p.seat} aria-label={tagOf(p)} onClick={() => onPick(p)} style={{ position: 'absolute', inset: 0, padding: 0, background: 'none', pointerEvents: 'auto' }} /> : null}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none', filter: p.seat === picked && !left ? PICKED : undefined }}>
        <div style={left || away?.[p.seat] ? LEFT : say.has(p.seat) ? { filter: GLOW } : undefined}><Standing p={p} size={size} move={left ? undefined : acts?.get(p.seat)} pets={!left && !away?.[p.seat]} /></div>
        <NameTag p={p} width={cell} stack={stack} style={{ ...ON_TOP, marginTop: -4, marginBottom: ring ? 0 : 8, ...(p.seat === me ? { background: '#fff', color: '#1d1a22' } : p.dead ? { background: 'rgba(90,92,104,.72)' } : null) }}><GhostDot p={p} /></NameTag>
        {away?.[p.seat] && !left ? <span style={{ ...crowdTag, ...rounded(11, 800), ...ON_TOP, maxWidth: cell, lineHeight: '16px', background: 'rgba(255,255,255,.92)', color: '#1d1a22', marginTop: ring ? 1 : -7, marginBottom: ring ? 0 : 4 }}>{away[p.seat]}</span> : null}
        {!ring && p.seat === block?.seat ? <span style={{ ...crowdTag, ...rounded(11, 800), maxWidth: 'none', lineHeight: '16px', background: 'var(--ink)', color: 'var(--paper)', marginTop: -7, marginBottom: 4 }}>{t('处决台')}</span> : null}
        {p.role ? <span style={{ ...crowdTag, ...rounded(11, 800), maxWidth: cell, lineHeight: '16px', background: 'var(--ink)', color: 'var(--paper)', marginTop: ring ? 1 : -7, marginBottom: ring ? 0 : 4 }}>{p.role}</span> : null}
      </div>
    </>
  )
  let from = 0
  const say = useTalking((s) => s.say)
  return (
    <div ref={top.ref} data-gift-stage style={{ position: 'relative', paddingTop: cramped ? said && said + 2 : roomy, boxSizing: 'border-box', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', pointerEvents: 'none', ...style }}>
      {sky ? <div ref={note} style={{ position: 'absolute', left: 0, right: 0, top: 4, maxHeight: skyMost, display: 'flex', flexDirection: 'column' }}>{sky}</div> : null}
      <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, padding: `6px 0 ${over ? 0 : TRAY}px`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
        {ring ? ring.order.map((i) => <div key={people[i].seat} style={spot(ring, i)}>{one(people[i], ring.at[i].size, ring.tags[i], people[i].seat === block?.seat)}</div>) : size < 18 ? null : rows.map((n, k) => (
          <div key={k} style={{ display: 'flex' }}>
            {people.slice(from, from += n).map((p) => <div key={p.seat} style={{ position: 'relative', flex: 1, minWidth: 0, padding: '0 1px', boxSizing: 'border-box' }}>{one(p, size, cell)}</div>)}
          </div>
        ))}
        {ring && block ? <Centre stage={{ block }} box={middle(ring, w, h - TRAY)} picked={picked} onPick={onPick} /> : null}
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

/** 选一个动作当众做：免费的、自己换上的、解锁了的（own） */
export function MoveTray({ code, own, onPick }: { code: string; own?: readonly string[]; onPick: (move: string) => void }) {
  const mine = decodeLook(code)?.move, list = MOVE_ITEMS.filter((x) => x.id !== 'none' && (!x.unlock || x.id === mine || own?.includes(x.id)))
  // 自己换上的、解锁的排在前面，不用滑过免费的才看到
  list.sort((a, b) => Number(b.id === mine) - Number(a.id === mine) || Number(!!b.unlock) - Number(!!a.unlock))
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

/** 圆桌中间空出来多大一块：上下到最近的人，左右到两边的人 */
function middle(ring: TownRing, w: number, h: number) {
  const width = Math.min(440, Math.max(0, w - ring.cell * 2 - 12)), half = (p: TownRing['at'][number]) => (p.size * TALL + RING_TAG) / 2
  const near = ring.at.filter((p) => Math.abs(p.x - w / 2) < width / 2 + ring.cell * 0.3)
  const top = Math.max(0, ...near.filter((p) => p.y < h * 0.4).map((p) => p.y + half(p))), bottom = Math.min(h, ...near.filter((p) => p.y > h * 0.6).map((p) => p.y - half(p)))
  return { left: (w - width) / 2, width, top: top + 4, height: Math.max(0, bottom - top - 8) }
}

/** 离开座位站到中间的人，座位上留一个影子和名字牌 */
const LEFT: CSSProperties = { opacity: 0.2, filter: 'grayscale(1)' }

/** 圆桌中间：处决台靠上，提名的两个人站在台前。up 是被提名的人站上了处决台，block 是台上现在的人（null 是空台子，不给就不画台子） */
export interface CentreStage { from?: TownPerson; to?: TownPerson; on?: number; even?: boolean; up?: boolean; block?: TownPerson | null; /** 台上的人几票 */ votes?: number }
export const inCentre = (c?: CentreStage): number[] => [c?.from, c?.to, c?.block].flatMap((p) => (p ? [p.seat] : []))
/** 中间的人画多大：lower 是台前的人，upper 是台上的人 */
function centreSizes(stage: CentreStage | undefined, box: { width: number; height: number }, text: number) {
  const { from, to, up, block } = stage ?? {}, both = !!from && !!to && from.seat !== to.seat, top = up ? to : block ?? undefined, floor = up ? undefined : to, wide = box.width / (both ? 2 : 1)
  // 台上的人小一点，台前的两个人大；台子空着就在两个人身后，不占地方。上下摞着太挤时，台子摆到两个人中间
  const tall = box.height - text, fit = (h: number, w: number, max: number) => Math.floor(Math.min(max, h / TALL, w))
  const row = !!floor && !!top && both && fit(tall - 20, box.width / 3, 112) > fit((tall - 36) * 0.58 - 20, wide, 112) * 1.12
  const lower = row ? fit(tall - 20, box.width / 3, 112) : fit((tall - (top ? 36 : 0)) * (top ? 0.58 : 1) - 20, both ? wide : box.width * 0.7, 112)
  return { both, top, floor, wide, row, lower, upper: row ? Math.floor(lower * 0.76) : fit((tall - 30) * (floor ? 0.42 : 1), box.width * 0.6, up ? 104 : 74) }
}
/** 提名的两个人各自选的特效；自己提名自己只演被提名的 */
const nomFx = (c?: CentreStage) => ({ accuse: (c?.from && c.from.seat !== c.to?.seat && dressed(c.from.avatar) && decodeLook(c.from.avatar)?.accuse) || 'none', accused: (c?.to && dressed(c.to.avatar) && decodeLook(c.to.avatar)?.accused) || 'none' })
/** 上一次演的是谁提名谁：翻到别的页再回来不重演 */
let shown = { act: '', at: 0 }
const wasShown = (act: string) => shown.act === act && Date.now() - shown.at < 180_000
const show = (act: string) => { shown = { act, at: Date.now() } }
function Centre({ stage, box, picked, onPick, seatAt, old = false, text = 0, children }: { /** 刚才演过了：不再走过来、打过去，直接从持续的那段演 */ old?: boolean; /** 他的座位在哪、画多大：提名时从那里走过来 */ seatAt?: (seat: number) => { x: number; y: number; size: number } | undefined; /** 下面那块字留多高 */ text?: number; stage?: CentreStage; box: ReturnType<typeof middle>; picked?: number; onPick?: (p: TownPerson) => void; children?: ReactNode }) {
  const { from, on, even, up } = stage ?? {}, { top, floor, wide, row, lower, upper, ...rest } = centreSizes(stage, box, text), both = rest.both && !!from, stand = up || stage?.block !== undefined, base = Math.max(56, upper)
  // 提名的场面：两个人从座位上走过来，提名的人指过去，各自演自己选的特效。自己提名自己是走过来按着胸口，只演被提名的。小提琴手对决（even）不分谁提名谁
  const nom = !!floor && !!stage?.from && !even, self = nom && !both, act = nom ? `${stage?.from?.seat}-${floor?.seat}` : '', [hit, setHit] = useState(old), worn = nomFx(stage)
  useEffect(() => {
    if (!act) return
    setHit(old); show(act)
    const timer = window.setTimeout(() => setHit(true), NOM_HIT)
    return () => { window.clearTimeout(timer); show(act) }
  }, [act, old])
  const walk = (p: TownPerson, x: number) => { const q = nom ? seatAt?.(p.seat) : undefined; return q ? { '--from': `${Math.round(q.x - box.left - x)}px`, '--down': `${Math.round(q.y - box.top - box.height / 2)}px`, '--small': (q.size / lower).toFixed(2) } : undefined }
  const body = (p: TownPerson, flip: boolean, move?: string) => <div style={{ transform: flip ? 'scaleX(-1)' : undefined }}><Standing p={flip || !both || even ? p : { ...p, avatar: emptyHanded(p.avatar) }} size={lower} move={move} /></div>
  const one = (p: TownPerson, flip: boolean) => { /* 计票时只剩他一个人站在中间，特效接着演 */ const aimed = !!floor && !even && !up && p.seat === floor.seat; return (
    <div key={p.seat + act} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', width: row ? box.width / 3 : wide, filter: on === undefined || on === p.seat || !both ? undefined : 'brightness(.6)', transition: 'filter .3s' }}>
      <div className={!nom ? 'ts-walk' : old ? undefined : 'nm-walk'} style={{ position: 'relative', '--from': flip ? '30px' : '-30px', ...walk(p, box.width * (!both ? 0.5 : flip ? (row ? 5 / 6 : 0.75) : row ? 1 / 6 : 0.25)) } as CSSProperties}>{aimed ? <Accused id={worn.accused} size={lower} done={old || !nom}>{body(p, flip, !nom ? undefined : self || (CALM.has(worn.accused) && hit) ? (hit ? 'vow' : undefined) : hit ? 'gasp' : undefined)}</Accused> : body(p, flip, even ? undefined : flip || !both ? 'gasp' : 'point')}</div>
      <span style={{ ...crowdTag, maxWidth: row ? box.width / 3 : wide, position: 'relative', zIndex: 1, marginTop: -4 }}>{tagOf(p)}</span>
    </div>
  ) }
  const behind = stand && !top && !!floor, deck = stand ? (
    <div style={{ position: behind ? 'absolute' : 'relative', ...(behind ? self ? { bottom: 24 + lower * 0.1, left: 0, right: 0 } : { top: 0 } : null), display: 'flex', flexDirection: 'column', alignItems: 'center', filter: top && top.seat === picked ? PICKED : undefined }}>
      {top && upper > 20 ? <div className={up ? 'ts-up' : undefined} style={{ marginBottom: -upper * 0.05 }}><Standing p={top} size={upper} move={up ? 'gasp' : undefined} /></div> : null}
      <div className="ts-stand"><Platform size={behind ? (self ? Math.min(lower * 1.3, box.width / 1.25) : 84) : base} open={false} /></div>
      {top ? <span style={{ ...crowdTag, maxWidth: row ? box.width / 3 : box.width, position: 'relative', zIndex: 1, marginTop: -base * 0.24 }}>{tagOf(top)}{!up && stage?.votes ? <b style={{ marginLeft: 6 }}>{t('{n} 票', { n: stage.votes })}</b> : null}</span> : null}
      {top && onPick ? <button data-seat={top.seat} aria-label={tagOf(top)} onClick={() => onPick(top)} style={{ position: 'absolute', inset: 0, padding: 0, background: 'none', pointerEvents: 'auto' }} /> : null}
    </div>
  ) : null
  return (
    <div style={{ position: 'absolute', left: box.left, width: box.width, top: box.top, height: box.height, zIndex: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, pointerEvents: 'none', textAlign: 'center' }}>
      {row || (behind && self) ? null : deck}
      {floor && lower > 20 ? <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end' }}>{behind && self ? deck : null}{both ? one(from, false) : null}{row ? <div style={{ width: box.width / 3, display: 'flex', justifyContent: 'center', position: 'relative', zIndex: 3 }}>{deck}</div> : null}{one(floor, both)}{nom && both ? <Strike done={old} key={act} id={worn.accuse} size={lower} left={(row ? box.width / 6 : wide / 2) + lower * 0.3} width={(row ? box.width * 2 / 3 : wide) - lower * 0.5} /> : null}</div> : null}
      {children ? <div style={{ background: 'color-mix(in srgb, var(--mainbg) 88%, transparent)', borderRadius: 16, padding: '5px 12px', maxWidth: '100%', wordBreak: 'keep-all', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>{children}</div> : null}
    </div>
  )
}

/** 屏幕矮时在后面站成一两排围观的人：多大、每排几个、一共多高 */
function onlookers(n: number, w: number, h: number): { rows: number; each: number; cell: number; size: number; height: number } {
  const all = [1, 2].map((rows) => lineUp(n, w, rows)), fit = all.filter((x) => h - x.height > 104)
  return fit.sort((a, b) => b.size - a.size)[0] ?? { ...all[0], height: 0 }
}
function lineUp(n: number, w: number, rows: number) {
  const each = Math.ceil(n / rows), cell = w / (each + (rows - 1) / 2 || 1), size = Math.floor(Math.min(42, cell * 1.08))
  return { rows, each, cell, size, height: n ? Math.ceil(size * TALL + (rows - 1) * size * 0.62) : 0 }
}
/** 地平线挪到围观的人脚下，不然他们站在天上 */
function useFloor(ref: RefObject<HTMLDivElement | null>, down: number) {
  useLayoutEffect(() => {
    const el = ref.current, root = document.documentElement
    if (!el || !down) return
    const run = () => { root.style.setProperty('--horizon', `${Math.round(el.getBoundingClientRect().top + down)}px`); root.style.setProperty('--town-k', '0.78') }
    run()
    const seen = new ResizeObserver(run); seen.observe(el)
    return () => { seen.disconnect(); root.style.removeProperty('--horizon'); root.style.removeProperty('--town-k') }
  }, [ref, down])
}

/** 提名、投票的圆桌：大家围成一圈，中间是倒计时、票数。站位和白天的小镇一样，自己在最下面。
 *  提名时点人（off 是不能点的）；投票时 vote 里写谁举了手（投几票写几次）、谁算过了、指针按什么顺序走到第几个（-1 还没开始） */
export function RoundTown({ people, me = -1, picked, off, onPick, vote, stage, result, onSeated, children }: {
  people: TownPerson[]; me?: number; picked?: number | null; off?: (seat: number) => boolean; onPick?: (seat: number) => void
  vote?: { hands: readonly number[]; counted: (seat: number) => boolean; order: readonly number[]; step: number; /** 被提名的人 */ to: number; /** 闭眼投票：看不到谁举了手，指到的人都画成一样 */ secret?: boolean }
  /** 站在中间的人和处决台 */ stage?: CentreStage; /** 投完了：没有指针，字写在台子下面 */ result?: boolean; /** 屏幕矮，人都留在座位上，中间的字会被最下面的人挡住 */ onSeated?: (on: boolean) => void; children?: ReactNode
}) {
  const { ref, w, h } = useBox(), mine = Math.max(0, people.findIndex((p) => p.seat === me))
  const whole = useMemo(() => townRing(people.length, w, h, Math.min(104, w * 0.19, h * 0.17), mine, 26, true), [people.length, w, h, mine])
  // 屏幕矮，中间站不下人（用户 2027-01-01 说小屏看不到对峙的两个人）：提名时两个人站到前面放大，其他人在后面站成一两排围观（只剩两个人会像旧版）；投票、选提名对象时人留在座位上，结果写到圆桌下面
  const words = children ? 62 : 0, hole = whole ? middle(whole, w, h) : { left: 0, width: w, top: 0, height: h }, sizes = centreSizes(stage, hole, words)
  const alone = !vote && !!stage?.to && sizes.lower < 60, seated = !!vote && (!!sizes.floor && sizes.lower < 32 || !!sizes.top && sizes.upper < 32 || !!result && hole.height < words + 30) || !vote && !stage?.to && !!sizes.top && sizes.upper < 32
  const below = seated && result ? 38 : 0, low = useMemo(() => (below ? townRing(people.length, w, h - below, Math.min(104, w * 0.19, h * 0.17), mine, 26, true) : null), [below, people.length, w, h, mine])
  const ring = alone ? null : low ?? whole, centre = seated ? undefined : alone && stage?.block === null ? { ...stage, block: undefined } : stage
  const stack = stacks(people, ring?.tags ?? 0), now = vote && vote.step >= 0 ? vote.order[Math.min(vote.step, vote.order.length - 1)] : undefined
  // 从中心往每个人走多远会碰到他
  const reach = (i: number) => {
    const p = ring!.at[i], x = Math.abs(p.x - w / 2), y = Math.abs(p.y - h / 2), far = Math.hypot(x, y) || 1
    return far - Math.min(ring!.cell / 2 / (x / far || 1e-6), (ring!.size * TALL + RING_TAG) / 2 / (y / far || 1e-6))
  }
  const room = ring ? Math.min(...people.map((_, i) => reach(i))) : 0, hub = Math.max(38, Math.min(64, room - 30)), away = inCentre(centre)
  const fans = alone ? people.filter((p) => !inCentre(stage).includes(p.seat)) : [], rear = onlookers(fans.length, w, h), back = rear.height, mid = ring ? hole : { left: 0, width: w, top: back, height: h - back }
  const act = centre?.from && centre.to ? `${centre.from.seat}-${centre.to.seat}` : '', again = useMemo(() => wasShown(act), [act])
  useFloor(ref, back)
  useLayoutEffect(() => { if (w > 0) onSeated?.(seated) }, [seated, w, onSeated])
  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      {ring && vote && !result ? <Pointer aim={(seat) => { const i = Math.max(0, people.findIndex((p) => p.seat === seat)), q = ring.at[i]; return { deg: Math.atan2(q.y - h / 2, q.x - w / 2) * 180 / Math.PI, far: Math.max(hub + 22, reach(i) - 2) } }} order={vote.order} step={vote.step} /> : null}
      {ring ? ring.order.map((i) => {
        const p = people[i], { size } = ring.at[i], cell = ring.tags[i], hands = vote?.hands.filter((s) => s === p.seat).length ?? 0, done = !!vote?.counted(p.seat), on = now === p.seat || picked === p.seat, pass = now === p.seat && !hands && !vote?.secret, dim = off?.(p.seat) || (done && !hands && !on && !(seated && vote?.to === p.seat))
        const strong = picked === p.seat || (hands > 0 && done), left = away.includes(p.seat)
        return (
          <div key={p.seat} style={{ ...spot(ring, i), zIndex: on ? 3 : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {vote && (hands || now === p.seat) ? <i aria-hidden className={now !== p.seat ? 'ts-round' : pass ? 'ts-round ts-now ts-pass' : 'ts-round ts-now'} /> : null}
            <div style={{ position: 'relative', scale: on ? '1.16' : undefined, transformOrigin: '50% 90%', filter: pass ? undefined : on ? PICKED : dim ? 'brightness(.62) saturate(.35)' : undefined, opacity: dim ? 0.6 : 1, zIndex: 1, transition: 'scale .2s, opacity .2s', ...(left ? LEFT : null) }}>
              <Standing p={p} size={size} move={hands ? 'raise' : vote?.to === p.seat && !left ? 'gasp' : undefined} />
            </div>
            {hands ? <span className="ts-raised" style={{ top: now === p.seat ? -24 : -17, ...(size < 44 ? { scale: '.8' } : null), ...(strong ? { background: 'var(--ink)', color: 'var(--paper)' } : null) }}><Hand size={17} strokeWidth={2.6} />{hands > 1 ? <b style={{ ...rounded(14, 900), marginLeft: 2 }}>{hands}</b> : null}</span> : null}
            <NameTag p={p} width={cell} stack={stack} style={{ ...ON_TOP, marginTop: -4, ...(strong || (now === p.seat && !pass) ? { background: 'var(--ink)', color: 'var(--paper)' } : p.seat === me ? { background: '#fff', color: '#1d1a22' } : p.dead ? { background: 'rgba(90,92,104,.72)' } : null), ...(dim ? { opacity: 0.6 } : null) }}><GhostDot p={p} /></NameTag>
            {seated && !vote && stage?.block?.seat === p.seat ? <span style={{ ...crowdTag, ...rounded(11, 800), maxWidth: 'none', lineHeight: '15px', background: 'var(--ink)', color: 'var(--paper)', marginTop: 1, zIndex: 2 }}>{t('处决台')}{stage.votes ? ` ${t('{n} 票', { n: stage.votes })}` : ''}</span>
              : p.role ? <span style={{ ...crowdTag, ...rounded(11, 800), maxWidth: cell, lineHeight: '15px', background: 'var(--ink)', color: 'var(--paper)', marginTop: 1 }}>{p.role}</span> : null}
            {onPick && !off?.(p.seat) ? <button data-seat={p.seat} aria-label={tagOf(p)} aria-pressed={picked === p.seat} onClick={() => onPick(p.seat)} style={{ position: 'absolute', inset: 0, zIndex: 4, padding: 0, background: 'none' }} /> : null}
          </div>
        )
      }) : null}
      {back ? fans.map((p, i) => {
        const row = Math.floor(i / rear.each), col = i % rear.each, many = Math.min(rear.each, fans.length - row * rear.each), shift = rear.rows > 1 ? (row ? 0.25 : -0.25) : 0
        return <div key={p.seat} aria-label={tagOf(p)} style={{ position: 'absolute', left: w / 2 + (col - (many - 1) / 2 + shift) * rear.cell - rear.size / 2, top: row * rear.size * 0.62, filter: 'brightness(.94)', opacity: 0.9 }}><Standing p={p} size={rear.size} /></div>
      }) : null}
      {centre?.from && centre.to && !centre.even && (nomFx(centre).accuse !== 'none' || nomFx(centre).accused !== 'none') && !again ? <i key={`${centre.from.seat}-${centre.to.seat}`} aria-hidden className="nm-veil" /> : null}
      {below ? <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center' }}>{children}</div>
        : (centre || result) && w > 0 && (!vote || result || centre?.to) ? <Centre old={again} stage={centre} box={mid} text={words} seatAt={(seat) => { const i = people.findIndex((p) => p.seat === seat); return ring && i >= 0 ? ring.at[i] : undefined }}>{children}</Centre> : ring ? <div style={{
        position: 'absolute', left: w / 2, top: h / 2, transform: 'translate(-50%, -50%)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', pointerEvents: 'none', background: 'var(--mainbg)',
        ...(vote ? { width: hub * 2, height: hub * 2, borderRadius: '50%' } : { maxWidth: Math.max(120, w - ring.cell * 2 - 12), borderRadius: 18, padding: '8px 14px' }),
      }}>{children}</div> : null}
    </div>
  )
}

/** 投票的指针：一根粗针指着正在计票的人，换人时转过去。还没开始时淡淡地指着第一个 */
function Pointer({ aim, order, step }: { aim: (seat: number) => { deg: number; far: number }; order: readonly number[]; step: number }) {
  // 角度一路加上去，过了一圈的接缝不会倒着转回来
  let deg = 0
  const to = Math.max(0, Math.min(step, order.length - 1))
  for (let k = 0; k <= to; k++) { const a = aim(order[k]).deg; deg = k ? deg + (((a - deg) % 360) + 360) % 360 : a }
  const tip = aim(order[to]).far
  return (
    <div aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: tip, height: 34, marginTop: -17, transformOrigin: '0 50%', transform: `rotate(${deg}deg)`, opacity: step < 0 ? 0.35 : 1, transition: 'transform .35s cubic-bezier(.3,.9,.3,1), width .35s, opacity .3s', pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: 0, right: 18, top: 11, height: 12, background: 'var(--ink)' }} />
      <div style={{ position: 'absolute', right: 0, top: 0, width: 24, height: 34, background: 'var(--ink)', clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }} />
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
  // 挑一排几个人时床最大，宽屏上一样大就多排几个，不然两列隔得很远
  const most = w > 600 ? 150 : 112
  const [size, cols] = [2, 3, 4, 5].map((k) => [Math.floor(Math.min(w / k - 8, (h / Math.ceil(n / k) - 24) / 1.06, most)), k]).reduce((a, b) => (b[0] > a[0] || (b[0] === a[0] && w / b[1] > 150) ? b : a)), cell = w / cols - 2, stack = stacks(people, cell)
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'flex-end', filter: 'brightness(.5) saturate(.75)' }}>
      {size < 30 ? null : people.map((p) => (
        <div key={p.seat} style={{ width: `${100 / cols}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, marginTop: 6 }}>
          <Bed p={p} size={size} />
          <NameTag p={p} width={cell} stack={stack} style={{ marginTop: -2 }} />
        </div>
      ))}
    </div>
  )
}

/** 入夜后全镇睡觉，只画活着的人 */
export function SleepTown({ people }: { people: TownPerson[] }) {
  const n = people.length, cols = n <= 4 ? Math.max(n, 2) : n <= 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 12 ? 6 : 5, { ref, w } = useBox(), size = Math.min(96, Math.floor((w - 16) / cols) - 4), cell = (w - 16) / cols - 2, stack = stacks(people, cell)
  return (
    <div ref={ref} style={{ position: 'relative', alignSelf: 'stretch', flexShrink: 0, borderRadius: 18, overflow: 'hidden', background: '#141b33' }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.85 }}><LookScene code={scene('night')} part="bg" /></div>
      <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', padding: '14px 8px 10px', rowGap: 8 }}>
        {size > 0 ? people.map((p) => (
          <div key={p.seat} style={{ width: `${100 / cols}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}>
            <Bed p={p} size={size} />
            <NameTag p={p} width={cell} stack={stack} style={{ marginTop: -2 }} />
          </div>
        )) : null}
      </div>
    </div>
  )
}
