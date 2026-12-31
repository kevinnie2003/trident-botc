// 白天的主屏：小镇广场（死了的是幽灵），能当众做动作；说书人记下提名后换成提名、投票的场面
import { useEffect, useMemo, useState } from 'react'
import { doAct, usePlayer } from '../net/player'
import { isPlayerDemo } from '../net/playerDemo'
import type { Trial } from '../net/protocol'
import { useActs } from '../net/acts'
import { LazyDayTown, LazyHungTeller, LazyMoves, LazyNightTown, LazyTrialDuel, LazyTrialVotes, LazyZoom } from '../account/LazyAvatar'
import { dressed, HOST_SEAT, type CrowdPerson } from '../account/crowd'
import { GiftRow } from './GiftRow'
import { playerLabel } from './RoomRules'
import { tellerOf, useTellerAvatar } from './teller'
import { mono, rounded } from '../ui/kit'
import type { Countdown } from './bars'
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

/** 夜里没有信息要看时：上面写在等什么，下面是睡着的小镇 */
export function NightView() {
  const seats = usePlayer((s) => s.room?.seats), alive = usePlayer((s) => s.room?.alive)
  const people = useMemo(() => (seats ?? []).flatMap((s, seat) => (s.taken && alive?.[seat] !== false ? [{ seat, name: s.name, avatar: s.avatar }] : [])), [seats, alive])
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ textAlign: 'center', flexShrink: 0, lineHeight: 1.35, paddingTop: 4 }}>
        <div style={rounded(24, 900)}>{t('请看着手机')}</div>
        <div style={{ ...rounded(16, 600), color: 'var(--muted)' }}>{t('等待说书人发信息')}</div>
      </div>
      <LazyNightTown people={people} />
    </div>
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
  const seats = usePlayer((s) => s.room?.seats), alive = usePlayer((s) => s.room?.alive), me = usePlayer((s) => s.seat), trial = useTrial(), face = useTellerAvatar()
  const acts = useActs((s) => s.acts)
  // 点了谁：自己是选动作，别人是扔道具、看装扮
  const [picked, setPicked] = useState(-1), [zoom, setZoom] = useState<CrowdPerson | null>(null)
  const people = useMemo(() => (seats ?? []).flatMap((s, seat) => (s.taken ? [{ seat, name: s.name, avatar: s.avatar, dead: alive?.[seat] === false }] : [])), [seats, alive])
  const teller = useMemo(() => tellerOf(face), [face])
  const who = (seat: number) => (seat === HOST_SEAT ? teller : people.find((p) => p.seat === seat) ?? { seat, name: '' })
  if (trial) {
    const names = { a: playerLabel(trial.from), b: playerLabel(trial.to) }
    return (
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
        {trial.votes ? <LazyTrialVotes people={people} to={who(trial.to)} votes={new Set(trial.votes)} up={trial.result === 'up' && !trial.exile} /> : <LazyTrialDuel from={who(trial.from)} to={who(trial.to)} />}
        <div style={{ textAlign: 'center', flexShrink: 0, lineHeight: 1.3 }}>
          <div style={rounded(20, 900)}>{trial.exile ? t('{a} 提议流放 {b}', names) : t('{a} 提名 {b}', names)}</div>
          <div style={{ ...rounded(15, 800), color: 'var(--muted)', marginTop: 2 }}>{trial.votes ? verdict(trial) : t('等待投票')}</div>
        </div>
      </div>
    )
  }
  const p = picked < 0 ? undefined : who(picked), mine = p?.seat === me, demo = isPlayerDemo()
  const pick = (x: CrowdPerson) => { if (x.seat !== me || dressed(x.avatar)) setPicked(picked === x.seat ? -1 : x.seat) }
  return (
    <>
      <LazyHungTeller p={teller} picked={picked === HOST_SEAT} onPick={() => pick(teller)} />
      <LazyDayTown people={people} me={me} picked={picked} acts={acts} onPick={pick} sky={countdown ? <SkyCountdown {...countdown} /> : undefined}>
        {mine && p?.avatar ? <LazyMoves code={p.avatar} onPick={(move) => { if (doAct(move)) setPicked(-1) }} /> : p ? (
          <GiftRow to={p.seat} line none={demo}>
            {dressed(p.avatar) ? <button onClick={() => setZoom(p)} style={{ ...rounded(14, 800), flexShrink: 0, height: 42, padding: '0 14px', borderRadius: 12, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap' }}>{t('查看装扮')}</button> : null}
          </GiftRow>
        ) : null}
      </LazyDayTown>
      {zoom ? <LazyZoom avatar={zoom.avatar} name={zoom.name} onClose={() => setZoom(null)} /> : null}
    </>
  )
}
