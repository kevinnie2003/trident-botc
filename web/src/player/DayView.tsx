// 对局中的主屏：白天的小镇广场（死了的是幽灵）、提名和投票的场面、夜里睡着的小镇。普通联机和 AI 说书都用这里的
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import { doAct, usePlayer } from '../net/player'
import { isPlayerDemo } from '../net/playerDemo'
import type { Trial } from '../net/protocol'
import { useActs } from '../net/acts'
import { LazyDayTown, LazyHungTeller, LazyMoves, LazyNightTown, LazyPlaceRoom, LazyRoundTown, LazyZoom } from '../account/LazyAvatar'
import { dressed, HOST_SEAT, type CrowdPerson } from '../account/crowd'
import type { TownPerson } from '../account/TownStage'
import { GiftRow } from './GiftRow'
import { useOwned } from './owned'
import { playerAvatar, playerLabel } from './RoomRules'
import { tellerOf, useTellerAvatar } from './teller'
import { GiftLayer } from '../ui/GiftLayer'
import { isDesktop } from '../ui/desktop'
import { mono, rounded } from '../ui/kit'
import type { Countdown } from './bars'
import { InviteButton, RemoteRow } from '../remote/RemoteBar'
import { FloorRow, Nominating, Polling } from '../remote/RemoteDay'
import { placeName } from '../remote/names'
import { useAway, useMyPlace, usePlayerClock } from '../remote/useRemote'
import { t } from '../i18n'

const verdict = (x: Trial) => {
  const n = x.count ?? x.votes?.length ?? 0
  if (x.exile) return x.result === 'up' ? t('{n} 票，流放', { n }) : t('{n} 票，票数不足（需 {need} 票）', { n, need: x.need ?? 0 })
  return x.result === 'up' ? t('{n} 票，登上处决台', { n }) : x.result === 'tie' ? t('{n} 票，平票，无人登上处决台', { n })
    : x.result === 'less' ? t('{n} 票，未超过最高票', { n }) : t('{n} 票，票数不足（需 {need} 票）', { n, need: x.need ?? 0 })
}
/** 投票结果摆多久，之后回到小镇 */
const RESULT_MS = 45_000
/** 正要画的提名：还没投票的一直在，投完的摆一会儿 */
function useTrial(): Trial | undefined {
  const trial = usePlayer((s) => s.room?.trial), offset = usePlayer((s) => s.clockOffset), [, again] = useState(0)
  const left = trial?.votes ? (trial.at ?? 0) + RESULT_MS - (Date.now() + offset) : Infinity
  useEffect(() => {
    if (left <= 0 || left === Infinity) return
    const timer = window.setTimeout(() => again((n) => n + 1), left + 50)
    return () => window.clearTimeout(timer)
  }, [trial, left])
  return trial && left > 0 ? trial : undefined
}

/** 镇上的人：座位、昵称、装扮、死活。who 按座位号找人，说书人是 21 号（AI 说书里是 -1） */
export function useTown() {
  const seats = usePlayer((s) => s.room?.seats), alive = usePlayer((s) => s.room?.alive), votes = usePlayer((s) => s.room?.deadVote), face = useTellerAvatar()
  const people = useMemo(() => (seats ?? []).flatMap((s, seat): TownPerson[] => (s.taken ? [{ seat, name: s.name, avatar: s.avatar, dead: alive?.[seat] === false, ghost: !!votes?.[seat] }] : [])), [seats, alive, votes])
  const teller = useMemo(() => tellerOf(face), [face])
  const who = (seat: number): TownPerson => (seat === HOST_SEAT || seat < 0 ? teller : people.find((p) => p.seat === seat) ?? { seat, name: '' })
  return { people, teller, who }
}

/** 小镇上面、下面的两行字 */
export function TownNote({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div style={{ textAlign: 'center', flexShrink: 0, lineHeight: 1.35, paddingTop: 4 }}>
      <div style={rounded(24, 900)}>{title}</div>
      {sub ? <div style={{ ...rounded(16, 600), color: 'var(--muted)', textWrap: 'balance' }}>{sub}</div> : null}
    </div>
  )
}

/** 夜里没有信息要看时：上面写在等什么，下面是睡着的小镇 */
/** 夜里等着的那句：电脑版不写“手机” */
export const atScreen = () => (isDesktop() ? t('请留意屏幕') : t('请看着手机'))

export function NightView({ title = atScreen(), sub = t('等待说书人发信息') }: { /** null 是不写字，旁观用 */ title?: ReactNode; sub?: ReactNode }) {
  const { people } = useTown(), living = useMemo(() => people.filter((p) => !p.dead), [people])
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {title === null ? null : <TownNote title={title} sub={sub} />}
      <LazyNightTown people={living} />
    </div>
  )
}

/** 提名、投票结果的场面：大家还围着圆桌，提名的两个人站到中间的处决台前面。投完了（有 votes）举手的人在座位上举着手，够票的站上处决台 */
export function TrialView({ from, to, on, even, votes, up = false, block, title, sub }: {
  from: number; to: number; on?: number; even?: boolean; votes?: readonly number[]; up?: boolean; /** 处决台上现在的人，null 是没有人，不给就不画台子 */ block?: number | null; title: ReactNode; sub?: ReactNode
}) {
  const { people, who } = useTown(), me = usePlayer((s) => s.seat), top = block === undefined ? undefined : block === null ? null : who(block)
  const said = (big: boolean) => (
    <div style={{ textAlign: 'center', flexShrink: 0, lineHeight: 1.3 }}>
      <div style={rounded(big ? 20 : 18, 900)}>{title}</div>
      {sub && !votes ? <div style={{ ...rounded(15, 800), color: 'var(--muted)', marginTop: 2, textWrap: 'balance', fontVariantNumeric: 'tabular-nums' }}>{sub}</div> : null}
    </div>
  )
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center', paddingTop: votes ? 14 : 0 }}>
      {votes ? (
        <LazyRoundTown people={people} me={me} result vote={{ hands: votes, counted: () => true, order: [], step: -1, to }} stage={up ? { to: who(to), up } : { block: top }}>
          <div style={{ ...rounded(15, 900), textWrap: 'balance', fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 }}>{sub}</div>
        </LazyRoundTown>
      ) : <LazyRoundTown people={people} me={me} stage={{ from: who(from), to: who(to), on, even, block: top }} />}
      {said(!votes)}
    </div>
  )
}

/** 提名选人、一个个计票：围着的圆桌，中间写 children。普通联机的投票在说书人那边，只有 AI 说书用 */
export function RoundTable({ roles, block, votes, to, ...rest }: Omit<ComponentProps<typeof LazyRoundTown>, 'people' | 'me' | 'stage'> & { roles?: readonly (string | undefined)[]; /** 处决台上的人，null 是空台子 */ block?: number | null; /** 他几票 */ votes?: number; /** 正在被投票的人，站到中间 */ to?: number }) {
  const me = usePlayer((s) => s.seat), { people, who } = useTown(), all = useMemo(() => (roles?.some(Boolean) ? people.map((p) => ({ ...p, role: roles[p.seat] })) : people), [people, roles])
  return <LazyRoundTown people={all} me={me} stage={to !== undefined ? { to: who(to) } : block === undefined ? undefined : { block: block === null ? null : who(block), votes }} {...rest} />
}

/** 白天的小镇广场：点自己选动作，点别人扔道具、看装扮。hung 是钟楼上吊着说书人，AI 说书的局没有 */
export function TownDay({ sky, hung = true, roles, extra, block }: { /** 处决台上的人 */ block?: number; /** 点了一个人，道具前面另外放的 */ extra?: (seat: number) => ReactNode; sky?: ReactNode; hung?: boolean; /** 旅行者的角色 */ roles?: readonly (string | undefined)[] }) {
  const me = usePlayer((s) => s.seat), acts = useActs((s) => s.acts), { people, teller, who } = useTown()
  // 点了谁：自己是选动作，别人是扔道具、看装扮
  const [picked, setPicked] = useState(-1), [zoom, setZoom] = useState<CrowdPerson | null>(null)
  const all = useMemo(() => (roles?.some(Boolean) ? people.map((p) => ({ ...p, role: roles[p.seat] })) : people), [people, roles])
  const moves = useOwned('moves')
  // 线上局：我在哪、别人在哪
  const room = usePlayer((s) => s.room), place = useMyPlace(), now = usePlayerClock(room?.remote?.recall), away = useAway(room, now)
  const tags = useMemo(() => away && Object.fromEntries(Object.entries(away).map(([i, x]) => [i, placeName(x)])), [away])
  useEffect(() => setPicked(-1), [place])
  const p = picked < 0 ? undefined : who(picked), mine = p?.seat === me, demo = isPlayerDemo()
  const pick = (x: CrowdPerson) => {
    // 旁观的人不能扔道具，点了直接看装扮
    if (me < 0) { if (dressed(x.avatar)) setZoom(x) }
    else if (x.seat !== me || dressed(x.avatar)) setPicked(picked === x.seat ? -1 : x.seat)
  }
  const tray = mine && p?.avatar ? <LazyMoves code={p.avatar} own={moves} onPick={(move) => { if (doAct(move)) setPicked(-1) }} /> : p ? (
    <GiftRow to={p.seat} line none={demo}>
      {extra?.(p.seat)}
      <InviteButton to={p.seat} who={who} onDone={() => setPicked(-1)} />
      {dressed(p.avatar) ? <button onClick={() => setZoom(p)} style={{ ...rounded(14, 800), flexShrink: 0, height: 42, padding: '0 14px', borderRadius: 12, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap' }}>{t('查看装扮')}</button> : null}
    </GiftRow>
  ) : null
  return (
    <>
      {place ? (
        <LazyPlaceRoom place={place} people={all.filter((x) => away?.[x.seat] === place).concat(away?.[-1] === place ? [teller] : [])} me={me} locked={room?.remote?.locked?.includes(place)} picked={picked} acts={acts} onPick={pick} sky={sky}>{tray}</LazyPlaceRoom>
      ) : null}
      {hung && !place ? <LazyHungTeller p={teller} picked={picked === HOST_SEAT} onPick={() => pick(teller)} /> : null}
      {place ? null : <LazyDayTown away={tags} block={block === undefined ? undefined : who(block)} people={all} me={me} picked={picked} hung={hung} acts={acts} onPick={pick} sky={sky}>{tray}</LazyDayTown>}
      <RemoteRow who={who} />
      <GiftLayer me={me} avatarOf={playerAvatar} deadOf={(i) => usePlayer.getState().room?.alive?.[i] === false} />
      {zoom ? <LazyZoom avatar={zoom.avatar} name={zoom.name} onClose={() => setZoom(null)} /> : null}
    </>
  )
}

/** 限时讨论的倒计时写在天上，最后 30 秒变红 */
function SkyCountdown({ left, total, running }: Countdown) {
  const red = left <= Math.min(30, total / 4)
  return (
    <div role="timer" style={{ color: red ? 'var(--warningRed)' : 'var(--ink)' }}>
      <div style={{ ...(left > 0 ? mono(42, 800) : rounded(30, 900)), lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : t('时间到')}</div>
      {running || left <= 0 ? null : <div style={{ ...rounded(13, 800), color: 'var(--muted)' }}>{t('倒计时已暂停')}</div>}
    </div>
  )
}

export function DayView({ countdown }: { countdown: Countdown | null }) {
  const trial = useTrial(), offset = usePlayer((s) => s.clockOffset), block = usePlayer((s) => s.room?.block), hung = usePlayer((s) => !s.room?.aist)
  const remote = usePlayer((s) => s.room?.remote)
  if (remote?.noms && !(trial && !trial.votes)) { if (!trial || Date.now() + offset > (trial.at ?? 0) + 6000) return <Nominating key={remote.noms.to.length} /> }
  if (!trial) return <TownDay hung={hung} block={block ?? undefined} sky={countdown ? <SkyCountdown {...countdown} /> : undefined} />
  if (remote?.poll && !trial.votes) return <Polling poll={remote.poll} trial={trial} />
  const names = { a: playerLabel(trial.from), b: playerLabel(trial.to) }
  return <><TrialView block={trial.exile ? undefined : block} from={trial.from} to={trial.to} votes={trial.votes} up={trial.result === 'up' && !trial.exile} title={trial.exile ? t('{a} 提议流放 {b}', names) : trial.from === trial.to ? t('{a} 提名自己', names) : t('{a} 提名 {b}', names)} sub={trial.votes ? verdict(trial) : t('等待投票')} />{trial.votes ? null : <FloorRow trial={trial} />}</>
}
