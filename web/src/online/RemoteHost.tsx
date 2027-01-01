// 线上局，说书人这边：房间设置里的开关、小镇（谁在哪、加入地点、召集、单独通话）、提名投票页上的一排按钮
import { useState, type CSSProperties } from 'react'
import { Bell, Hand, LockKeyhole, Map as MapIcon, MicOff, Phone, PhoneOff } from 'lucide-react'
import type { CrowdPerson } from '../account/crowd'
import { LazyAvatar } from '../account/LazyAvatar'
import { callSeat, giveFloor, hostGo, hushAll, openNoms, recallAll, setRemotePlay, startPoll, useHost } from '../net/host'
import { inside, placeOf, PLACES, quiet, roaming, TELLER } from '../net/remote'
import { VOTE_LATE, VOTE_STEP, passedBy } from '../game/pointer'
import type { ComponentProps } from 'react'
import { SETUP_PHASE } from '../player/styles'
import { lazyPart } from '../ui/lazyPart'
import { rounded, STChoice, STRow, STSection } from '../ui/kit'
import { Sheet } from '../ui/Sheet'
import { barButton } from '../setup/styles'
import { HostJoin, HostMic } from '../remote/lazyVoice'
import { placeName } from '../remote/names'
import type { PlaceScene } from '../remote/PlaceArt'
import { useClock } from '../remote/useRemote'
import { t } from '../i18n'

const LazyScene = lazyPart<ComponentProps<typeof PlaceScene>>(() => import('../remote/PlaceArt').then((m) => m.PlaceScene), { silent: true, fallback: ({ h }) => <div style={{ height: h, background: 'var(--panel2)' }} /> })
const big = (x: string) => <span style={rounded(16, 800)}>{x}</span>

/** 联机面板里的开关 */
export function RemoteSettings() {
  const m = useHost((s) => s.room?.remote), canVoice = useHost((s) => !!s.room?.canVoice)
  return (
    <STSection title={t('线上游玩')}>
      <STRow title={t('游玩方式')} hint={t('线上：玩家在手机上前往不同地点私聊，自行提名和举手投票。')}>
        <div style={{ display: 'flex', gap: 10 }}>
          <STChoice selected={!m} onClick={() => setRemotePlay(false, false)}>{big(t('线下'))}</STChoice>
          <STChoice selected={!!m} onClick={() => setRemotePlay(true, !!m?.voice)}>{big(t('线上'))}</STChoice>
        </div>
      </STRow>
      {m && canVoice ? <STRow title={t('内置语音')} hint={t('使用其他语音软件时请关闭。')}>
        <div style={{ display: 'flex', gap: 10 }}>
          <STChoice selected={!!m.voice} onClick={() => setRemotePlay(true, true)}>{big(t('开启'))}</STChoice>
          <STChoice selected={!m.voice} onClick={() => setRemotePlay(true, false)}>{big(t('关闭##语音'))}</STChoice>
        </div>
      </STRow> : null}
      {m ? <TownButton /> : null}
    </STSection>
  )
}

const useHostClock = (until?: number) => useClock(until, useHost((s) => s.clockOffset))
const pill = (on = false): CSSProperties => ({ ...rounded(14, 800), flexShrink: 0, height: 36, padding: '0 12px', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)', whiteSpace: 'nowrap' })
const label = (i: number, name: string) => (name ? `${i + 1} ${name}` : t('{n}号', { n: i + 1 }))

function TownButton() {
  const [open, setOpen] = useState(false)
  return <><button onClick={() => setOpen(true)} style={{ ...pill(), alignSelf: 'flex-start' }}><MapIcon size={17} strokeWidth={2.5} />{t('小镇')}</button><TellerTown open={open} onClose={() => setOpen(false)} /></>
}

/** 小镇：大家都在哪。说书人锁了的门也能进；夜里只有单独通话 */
function TellerTown({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} dismissOnBackdrop width="min(calc(100vw - 48px), 640px)">{open ? <Town onClose={onClose} /> : null}</Sheet>
}
function Town({ onClose }: { onClose: () => void }) {
  const room = useHost((s) => s.room), m = room?.remote, now = useHostClock(m?.recall)
  const title = (
    <div style={{ display: 'flex', alignItems: 'center', padding: '14px 16px 10px', flexShrink: 0 }}>
      <div style={{ ...rounded(22, 900), flex: 1 }}>{t('小镇')}</div>
      <button data-close onClick={onClose} style={{ ...rounded(15, 800), padding: '9px 18px', borderRadius: 99, background: 'var(--ink)', color: 'var(--paper)' }}>{t('完成')}</button>
    </div>
  )
  if (!room || !m) return title
  const free = roaming(room) && room.phase !== SETUP_PHASE, mine = placeOf(room, TELLER, now), left = m.recall ? Math.ceil((m.recall - now) / 1000) : 0
  const face = (i: number): CrowdPerson => ({ seat: i, name: room.seats[i].name, avatar: room.seats[i].avatar })
  const calls = !!m.voice && !room.ended, seats = room.seats.flatMap((s, i) => (s.taken ? [i] : []))
  const spots = free ? [null, ...PLACES].map((p) => ({ p, who: inside(room, p, now).filter((i) => i >= 0) })) : [], busy = spots.filter((x) => x.p === null || x.who.length || x.p === mine), empty = spots.filter((x) => !busy.includes(x))
  const row = ({ p, who }: (typeof spots)[number]) => (
          <div key={p ?? 'square'} style={{ background: 'var(--paper)', borderRadius: 16, padding: 8, display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ width: 86, borderRadius: 11, overflow: 'hidden', flexShrink: 0, position: 'relative' }}><LazyScene place={p} h={56} />{p && m.locked?.includes(p) ? <span style={{ position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: '50%', background: 'rgba(29,26,34,.82)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LockKeyhole size={13} strokeWidth={2.6} aria-label={t('已上锁')} /></span> : null}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={rounded(16, 900)}>{placeName(p)}{who.length ? <span style={{ ...rounded(13, 800), color: 'var(--muted)', marginLeft: 6 }}>{t('{n} 人', { n: who.length })}</span> : null}</div>
              <div style={{ ...rounded(13, 700), color: 'var(--muted)', lineHeight: 1.35 }}>{who.map((i) => label(i, room.seats[i].name)).join(t('、'))}</div>
            </div>
            <button disabled={p === mine || (!!p && !!m.recall)} onClick={() => hostGo(p)} style={{ ...pill(p === mine), opacity: p && m.recall && p !== mine ? 0.4 : 1 }}>{p === mine ? t('在此处') : t('加入##地点')}</button>
          </div>
  )
  /** 单独通话的一格。正在通话时放到最上面，不用翻到底下去挂断 */
  const callCell = (i: number) => {
    const on = m.call === i, p = face(i)
    return <button key={i} aria-pressed={on} onClick={() => callSeat(on ? null : i)} style={{ ...pill(on), height: 50, justifyContent: 'flex-start', padding: '0 12px 0 8px', background: on ? 'var(--ink)' : 'var(--paper)' }}>
      <LazyAvatar avatar={p.avatar} name={p.name} size={34} /><span style={{ flex: 1, minWidth: 0, paddingLeft: 5, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label(i, p.name)}</span>{on ? <PhoneOff size={17} strokeWidth={2.5} /> : <Phone size={17} strokeWidth={2.5} />}
    </button>
  }
  const two = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 } as const
  return (
    <>
      {title}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {calls ? <HostJoin /> : null}
        {calls && m.call !== undefined ? callCell(m.call) : null}
        {busy.map(row)}
        {empty.length ? <div style={{ ...rounded(14, 800), color: 'var(--muted)', padding: '8px 4px 0' }}>{t('其他地点')}</div> : null}
        {empty.length ? (
          <div style={two}>
            {empty.map(({ p }) => (
              <button key={p} disabled={!!m.recall} onClick={() => hostGo(p)} style={{ ...pill(), height: 56, justifyContent: 'flex-start', gap: 9, padding: '0 10px 0 7px', background: 'var(--paper)', opacity: m.recall ? 0.4 : 1 }}>
                <span style={{ width: 58, borderRadius: 9, overflow: 'hidden', flexShrink: 0, position: 'relative' }}><LazyScene place={p} h={42} />{p && m.locked?.includes(p) ? <span style={{ position: 'absolute', right: 3, top: 3, width: 18, height: 18, borderRadius: '50%', background: 'rgba(29,26,34,.82)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LockKeyhole size={11} strokeWidth={2.8} /></span> : null}</span>
                {placeName(p)}
              </button>
            ))}
          </div>
        ) : null}
        {calls ? (
          <>
            <div style={{ ...rounded(14, 800), color: 'var(--muted)', padding: '8px 4px 0' }}>{t('单独通话')}</div>
            <div style={two}>{seats.filter((i) => i !== m.call).map(callCell)}</div>
          </>
        ) : null}
        {!free && !calls ? <div style={{ ...rounded(16, 700), color: 'var(--muted)', textAlign: 'center', padding: '40px 0' }}>{t('所有人都在广场')}</div> : null}
      </div>
      {free ? (
        <div style={{ padding: '8px 16px max(14px, env(safe-area-inset-bottom))', flexShrink: 0, display: 'flex' }}>
          <button onClick={() => recallAll(!m.recall)} style={{ ...barButton(!m.recall), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontVariantNumeric: 'tabular-nums' }}><Bell size={19} strokeWidth={2.5} />{left > 0 ? t('取消召集 {n}', { n: left }) : t('召集回广场')}</button>
        </div>
      ) : null}
    </>
  )
}

/** 提名投票页最上面一排：小镇、召集、开放提名、全体静音，和谁在申请发言 */
export function RemoteStrip() {
  const room = useHost((s) => s.room), m = room?.remote, now = useHostClock(m?.recall)
  if (!room || !m || room.ended) return null
  const left = m.recall ? Math.ceil((m.recall - now) / 1000) : 0, hush = !!m.hush, still = quiet(room)
  return (
    <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: '0 6px 6px' }}>
      <div className="scroll-hidden" style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
        <HostJoin /><HostMic />
        <TownButton />
        {roaming(room) ? <button onClick={() => recallAll(!m.recall)} style={{ ...pill(left > 0), fontVariantNumeric: 'tabular-nums' }}><Bell size={16} strokeWidth={2.5} />{left > 0 ? t('取消召集 {n}', { n: left }) : t('召集回广场')}</button> : null}
        <button aria-pressed={!!m.noms} onClick={() => openNoms(!m.noms)} style={pill(!!m.noms)}><Hand size={16} strokeWidth={2.5} />{m.noms ? t('结束提名') : t('开放提名')}</button>
        {m.voice ? <button aria-pressed={hush} onClick={() => hushAll(!hush)} style={pill(hush)}><MicOff size={16} strokeWidth={2.5} />{t('全体静音')}</button> : null}
      </div>
      {m.voice && still && (m.asks?.length || m.floor?.length) ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {m.asks?.map((i) => <button key={i} onClick={() => giveFloor(i, true)} style={pill()}>{t('{who} 申请发言', { who: label(i, room.seats[i].name) })}<b style={{ marginLeft: 4, textDecoration: 'underline', textUnderlineOffset: 3 }}>{t('允许')}</b></button>)}
          {m.floor?.map((i) => <button key={`f${i}`} onClick={() => giveFloor(i, false)} style={pill(true)}>{t('{who} 发言中', { who: label(i, room.seats[i].name) })}<MicOff size={15} strokeWidth={2.5} /></button>)}
        </div>
      ) : null}
    </div>
  )
}

/** 记票那一步：开始计票，玩家自己举手。正在计票时写到第几个 */
export function PollButton({ goal }: { goal: number }) {
  const room = useHost((s) => s.room), poll = room?.remote?.poll, now = useHostClock(poll ? poll.start + poll.order.length * VOTE_STEP + VOTE_LATE : undefined)
  if (!room?.remote) return null
  if (!poll) return <button style={{ ...barButton(), flex: '1 1 0' }} onClick={() => startPoll(true, goal)}>{t('开始计票')}</button>
  const lead = Math.ceil((poll.start - now) / 1000), done = passedBy(poll.start, now), n = poll.order.length
  return <button style={{ ...barButton(), flex: '1 1 0', fontVariantNumeric: 'tabular-nums' }} onClick={() => startPoll(false)}>{lead > 0 ? t('{n} 秒后计票', { n: lead }) : done < n ? t('计票中 {a}/{b}', { a: done, b: n }) : t('重新计票')}</button>
}
/** 正在计票、还没走完 */
export function usePolling(): boolean {
  const poll = useHost((s) => s.room?.remote?.poll), end = poll ? poll.start + poll.order.length * VOTE_STEP + VOTE_LATE : 0, now = useHostClock(end || undefined)
  return now < end
}
