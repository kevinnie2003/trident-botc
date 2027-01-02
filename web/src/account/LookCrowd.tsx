// 对局里的人穿着装扮出场：开局前站在一起、获胜方合影、MVP 登场、被扔道具。没装扮的画一个灰色小人。
// 只用公开的东西（座位、昵称、头像），不按角色、阵营换样子，夜里不画，看不出谁是谁
import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MicOff } from 'lucide-react'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { crowdLayout, dressed, HOST_SEAT, nameSize, stacks, tagOf, TALL, type CrowdPerson } from './crowd'
import { decodeLook, DEFAULT_LOOK, encodeLook } from './look'
import { Entrance } from './lookEffects'
import { LookFigure, LookScene } from './LookFigure'
import { MoveFigure } from './MoveFigure'
import { useTalking } from '../remote/talking'
import { hasMvpArt, MvpArt } from './MvpArt'
import { PlateFrame, plateStyle } from './Plate'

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

/** 空位子：地上一个虚线圈 */
const Spot = ({ size }: { size: number }) => (
  <svg width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden style={{ display: 'block', flexShrink: 0 }}><ellipse cx="100" cy="226" rx="78" ry="26" fill="rgba(255,255,255,.35)" stroke="rgba(0,0,0,.45)" strokeWidth="5" strokeDasharray="14 10" /></svg>
)

/** 他选的登场特效 */
const enterOf = (avatar?: string) => (dressed(avatar) && decodeLook(avatar)?.enter) || 'none'

/** 名字牌 */
export const crowdTag: CSSProperties = { ...rounded(12, 800), lineHeight: '18px', color: '#fff', background: 'rgba(0,0,0,.58)', borderRadius: 99, padding: '0 5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', boxSizing: 'border-box', position: 'relative' }

/** 内置语音：正在说话的绿色音量条，关着麦克风的划掉 */
export function TalkMark({ seat }: { seat: number }) {
  const say = useTalking((s) => s.say.has(seat)), muted = useTalking((s) => s.muted.has(seat))
  return say ? <span aria-label={t('正在说话')} style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 10, marginRight: 4, verticalAlign: -1 }}>{[0.5, 1, 0.7].map((h, i) => <i key={i} style={{ width: 2.5, height: `${h * 100}%`, borderRadius: 2, background: '#4bd07a' }} />)}</span>
    : muted ? <MicOff aria-label={t('已静音')} size={11} strokeWidth={3} color="#ff9d94" style={{ marginRight: 3, verticalAlign: -1 }} /> : null
}

/** 站成一群时的名字牌，昵称要写全：stack 是一行写不下，座位号和昵称分两行，字按长度缩小 */
export function NameTag({ p, width, stack, style: given, children }: { p: CrowdPerson; /** 最多多宽 */ width: number; stack: boolean; style?: CSSProperties; children?: ReactNode }) {
  const plate = useMemo(() => (dressed(p.avatar) ? decodeLook(p.avatar)?.plate : undefined) ?? 'none', [p.avatar]), own = plateStyle(plate)
  // 有名牌的外面套一层，位置给外面那层；自己、死人、投票时的底色盖过名牌的，边框留着
  const { marginTop, marginBottom, zIndex, ...look } = given ?? {}, style = own ? { ...own, ...(look.background ? { color: '#fff' } : null), ...look } : given
  const framed = (tag: ReactNode) => (own ? <PlateFrame id={plate} narrow={stack} style={{ marginTop, marginBottom, zIndex }}>{tag}</PlateFrame> : tag)
  if (!stack) return framed(<span style={{ ...crowdTag, maxWidth: width, flexShrink: 0, ...(own ? { padding: '0 8px' } : null), ...style }}><TalkMark seat={p.seat} />{tagOf(p)}{children}</span>)
  const size = nameSize(p.name, width)
  return framed(
    <span style={{ ...crowdTag, width: 'max-content', maxWidth: width, flexShrink: 0, borderRadius: 9, padding: '1px 2px 2px', minWidth: 26, textAlign: 'center', ...rounded(size, 800), lineHeight: 1.15, whiteSpace: 'normal', overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, ...style }}>
      <span style={{ display: 'block', ...rounded(11, 900), lineHeight: 1.1 }}><TalkMark seat={p.seat} />{p.seat === HOST_SEAT ? null : p.seat + 1}{children}</span>{p.name}
    </span>,
  )
}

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

/** 站在同一个背景前。fill 占满外面剩下的高度，不然按人数要多高给多高；width 给了就不量（画成图片时）；onPick 点一个人，默认只有穿了装扮的能点，pickable 自己定；live 特效会动、做动作；arrived 是刚来的座位，演他选的登场特效 */
export function LookCrowd({ people, bg, fill, width, max = 150, live, stage, onPick, pickable = (p) => dressed(p.avatar), arrived, style }: {
  people: CrowdPerson[]; /** 不给就没有底，人直接站在页面上 */ bg?: string; fill?: boolean; width?: number; max?: number; live?: boolean; /** 道具会扔在这些人身上（ui/GiftLayer.tsx） */ stage?: boolean; onPick?: (p: CrowdPerson) => void; pickable?: (p: CrowdPerson) => boolean; arrived?: ReadonlySet<number>; style?: CSSProperties
}) {
  const { ref, w, h } = useBox()
  const { size: full, rows, height } = crowdLayout(people.length, width ?? w, fill ? h : undefined, max), cell = ((width ?? w) - 12) / (rows.at(-1) ?? 1) - 2, stack = stacks(people, cell), size = stack ? full - 6 : full
  let from = 0
  // 从前排排起，座位号小的在后排
  return (
    <div ref={ref} data-gift-stage={stage || undefined} style={{ position: 'relative', ...(bg ? { borderRadius: 20, overflow: 'hidden', background: '#2b2733' } : null), width, ...(fill ? { flex: 1, minHeight: 0 } : { height, flexShrink: 0 }), ...style }}>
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
                  const pick = onPick && pickable(p) ? onPick : undefined
                  const man = p.empty ? <Spot size={size} /> : <Person avatar={p.avatar} size={size} live={live} moves={live} />
                  const body = <>{live ? <Entrance id={arrived?.has(p.seat) ? enterOf(p.avatar) : 'none'} size={size}>{man}</Entrance> : man}<NameTag p={p} width={cell} stack={stack} style={{ marginTop: -4, marginBottom: 8 }} /></>
                  // 占满分到的那一格，名字比人宽也写得下
                  const box: CSSProperties = { position: 'relative', flex: 1, minWidth: 0, padding: '0 1px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', animation: width ? undefined : 'st-pop .3s ease-out' }
                  // 点人的按钮垫在下面、铺满一格，宠物的按钮在它上面
                  return (
                    <div key={p.seat} data-seat={stage ? p.seat : undefined} style={box}>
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
  const { ref, w, h } = useBox(), uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const size = Math.floor(Math.min(230, (w - 16) / people.length))
  // 并列的，用第一个换过舞台的人的；脚踩在哪按人多高算
  const art = people.map((p) => (dressed(p.avatar) ? decodeLook(p.avatar)?.mvp : undefined) ?? 'none').find(hasMvpArt), floor = Math.max(200, 14 + size * TALL) - size * TALL * (16 / 286)
  return (
    <div ref={ref} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#15131c', color: '#fff' }}>
      {art ? <MvpArt id={art} uid={uid} w={w} h={h} floor={floor} /> : <div style={{ position: 'absolute', inset: 0 }}><LookScene code={scene('stage')} part="bg" /></div>}
      {/* 人站在字上面，脚被压暗的那一截盖住一点 */}
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', minHeight: 200, paddingTop: 14, animation: people.some((p) => enterOf(p.avatar) !== 'none') ? undefined : 'st-rise .6s cubic-bezier(.2,.8,.2,1) both' }}>
        {size > 0 ? people.map((p) => <Entrance key={p.seat} id={enterOf(p.avatar)} size={size}><Person avatar={p.avatar} size={size} live moves /></Entrance>) : null}
      </div>
      {art ? <MvpArt id={art} uid={uid} w={w} h={h} floor={floor} front /> : null}
      <div style={{ position: 'relative', marginTop: -46, padding: '46px 16px 14px', background: 'linear-gradient(to top, rgba(0,0,0,.92) 60%, rgba(0,0,0,0))', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ ...rounded(14, 900), color: '#ffd36b' }}>{title}</div>
        {children}
      </div>
    </div>
  )
}
