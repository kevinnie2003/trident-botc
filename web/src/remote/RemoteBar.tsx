// 线上局，玩家页下面那一行（去私聊、返回广场、锁门）和上面的两条提示（召集、单独通话）。普通联机和 AI 说书共用
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Bell, DoorOpen, Hand, LockKeyhole, LockKeyholeOpen, MessageCircle, Mic, MicOff, Phone, Undo2, X } from 'lucide-react'
import { HOST_SEAT } from '../account/crowd'
import type { TownPerson } from '../account/TownStage'
import { askFloor, goTo, inviteTo, lockDoor, usePlayer } from '../net/player'
import { INVITE_MS, placeOf, quiet, roaming } from '../net/remote'
import { playerLabel } from '../player/RoomRules'
import { bigButton, SETUP_PHASE } from '../player/styles'
import { useBackLayer } from '../ui/backLayer'
import { useDesktop } from '../ui/desktop'
import { rounded } from '../ui/kit'
import { lazyPart } from '../ui/lazyPart'
import { t } from '../i18n'
import { showToast } from '../ui/Toasts'
import { placeName } from './names'
import type { PlaceGrid } from './PlaceRoom'
import { PlayerJoin } from './lazyVoice'
import { useClock, useMyPlace, usePlayerClock } from './useRemote'
import type { ComponentProps } from 'react'

const LazyGrid = lazyPart<ComponentProps<typeof PlaceGrid>>(() => import('./PlaceRoom').then((m) => m.PlaceGrid))
export const half: CSSProperties = { padding: '0 6px', height: 46, borderRadius: 14, ...rounded(16, 900), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 0, flex: 1, whiteSpace: 'nowrap' }

/** 从下面滑上来的一页：手机贴着底，宽屏在中间 */
function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBackLayer(true, onClose)
  const wide = useDesktop()
  return (
    <div onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: wide ? 'center' : 'flex-end', justifyContent: 'center', color: 'var(--ink)' }}>
      <div role="dialog" aria-label={title} className="st-raised" style={{ width: '100%', maxWidth: 720, maxHeight: '86%', boxSizing: 'border-box', background: 'var(--mainbg)', borderRadius: wide ? 24 : '24px 24px 0 0', padding: '16px 0 0', display: 'flex', flexDirection: 'column', animation: 'st-rise .25s cubic-bezier(.2,.8,.2,1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '0 16px 10px', flexShrink: 0 }}>
          <div style={{ ...rounded(22, 900), flex: 1 }}>{title}</div>
          <button data-close onClick={onClose} style={{ ...rounded(15, 800), padding: '8px 16px', borderRadius: 99, background: 'var(--ink)', color: 'var(--paper)' }}>{t('取消')}</button>
        </div>
        <div style={{ overflowY: 'auto', padding: '0 16px max(16px, env(safe-area-inset-bottom))' }}>{children}</div>
      </div>
    </div>
  )
}

/** 地点那一行 */
export function RemoteRow({ who }: { who: (seat: number) => TownPerson }) {
  const room = usePlayer((s) => s.room), me = usePlayer((s) => s.seat), place = useMyPlace(), now = usePlayerClock(room?.remote?.recall), [open, setOpen] = useState(false)
  const may = !!room && me >= 0 && roaming(room) && room.phase !== SETUP_PHASE && !!room.phase, recalled = !!room?.remote?.recall && now < room.remote.recall
  useEffect(() => { if (!may || recalled) setOpen(false) }, [may, recalled])
  if (!room?.remote || me < 0 || !may) return null
  const locked = !!place && !!room.remote.locked?.includes(place)
  return (
    <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
      {place ? (
        <>
          <button onClick={() => lockDoor(!locked)} aria-pressed={locked} style={{ ...bigButton(locked), ...half }}>{locked ? <LockKeyhole size={19} strokeWidth={2.5} /> : <LockKeyholeOpen size={19} strokeWidth={2.5} />}{locked ? t('已上锁') : t('锁门')}</button>
          <button onClick={() => goTo(null)} style={{ ...bigButton(recalled), ...half }}><Undo2 size={19} strokeWidth={2.5} />{t('返回广场')}</button>
        </>
      ) : <button disabled={recalled} onClick={() => setOpen(true)} style={{ ...bigButton(false, recalled), ...half }}><DoorOpen size={19} strokeWidth={2.5} />{t('去私聊')}</button>}
      {open ? (
        <BottomSheet title={t('去私聊')} onClose={() => setOpen(false)}>
          <LazyGrid room={room} now={now} mine={place} who={(i) => who(i < 0 ? HOST_SEAT : i)} onGo={(p) => { goTo(p); setOpen(false) }} />
        </BottomSheet>
      ) : null}
    </div>
  )
}

/** 点了一名玩家：邀请去私聊。我在地点里就请到这里来，在广场就先选一个地点，自己也过去 */
export function InviteButton({ to, who, onDone }: { to: number; who: (seat: number) => TownPerson; onDone: () => void }) {
  const room = usePlayer((s) => s.room), me = usePlayer((s) => s.seat), place = useMyPlace(), now = usePlayerClock(room?.remote?.recall), [open, setOpen] = useState(false)
  if (!room?.remote || me < 0 || to < 0 || to === HOST_SEAT || to === me || !roaming(room) || room.phase === SETUP_PHASE || (room.remote.recall && now < room.remote.recall) || (place && placeOf(room, to, now) === place)) return null
  const ask = () => { if (inviteTo(to)) showToast({ id: 'remote-invite', group: 'remote', title: t('已邀请 {who}', { who: playerLabel(to) }) }); onDone() }
  return (
    <>
      <button onClick={() => (place ? ask() : setOpen(true))} style={{ ...rounded(14, 800), flexShrink: 0, height: 42, padding: '0 14px', borderRadius: 12, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}><MessageCircle size={17} strokeWidth={2.5} />{t('邀请私聊')}</button>
      {open ? (
        <BottomSheet title={t('邀请 {who} 私聊', { who: playerLabel(to) })} onClose={() => setOpen(false)}>
          <LazyGrid room={room} now={now} mine={place} who={(i) => who(i < 0 ? HOST_SEAT : i)} onGo={(p) => { if (!p) return; goTo(p); ask(); setOpen(false) }} />
        </BottomSheet>
      ) : null}
    </>
  )
}

/** 有人邀请我去私聊：过一会儿自己消失 */
function InviteStrip() {
  const invite = usePlayer((s) => s.invite), room = usePlayer((s) => s.room), place = useMyPlace(), until = (invite?.at ?? 0) + INVITE_MS, now = useClock(invite ? until : undefined)
  const on = !!invite && !!room && now < until && roaming(room) && place !== invite.place && placeOf(room, invite.from, now) === invite.place
  if (!on) return null
  const close = () => usePlayer.setState({ invite: null })
  return (
    <div role="status" style={{ ...strip, padding: '7px 7px 7px 14px' }}>
      <MessageCircle size={20} strokeWidth={2.5} style={{ flexShrink: 0 }} />
      <span style={{ ...rounded(16, 900), flex: 1, minWidth: 0, lineHeight: 1.25 }}>{t('{who} 邀请你去{place}私聊', { who: playerLabel(invite.from), place: placeName(invite.place) })}</span>
      <button onClick={() => { goTo(invite.place); close() }} style={{ ...rounded(15, 900), flexShrink: 0, height: 36, padding: '0 16px', borderRadius: 11, background: 'var(--paper)', color: 'var(--ink)' }}>{t('前往')}</button>
      <button aria-label={t('关闭')} onClick={close} style={{ width: 32, height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={19} strokeWidth={2.6} /></button>
    </div>
  )
}

/** 说书人开了全体静音：写明原因，能申请发言。在地点里私聊不受影响；提名发言、计票时另有一行（RemoteDay 的 FloorRow） */
function HushStrip() {
  const room = usePlayer((s) => s.room), me = usePlayer((s) => s.seat), place = useMyPlace(), m = room?.remote
  if (!room || !m?.hush || !m.voice || me < 0 || place || !quiet(room) || m.poll || (room.trial && !room.trial.votes)) return null
  const got = !!m.floor?.includes(me), asked = !!m.asks?.includes(me)
  return (
    <div role="status" style={{ ...strip, padding: '7px 7px 7px 14px' }}>
      {got ? <Mic size={20} strokeWidth={2.5} style={{ flexShrink: 0 }} /> : <MicOff size={20} strokeWidth={2.5} style={{ flexShrink: 0 }} />}
      <span style={{ ...rounded(16, 900), flex: 1, minWidth: 0, lineHeight: 1.25 }}>{got ? t('说书人已允许你发言') : t('说书人已开启全体静音')}</span>
      <button aria-pressed={asked} onClick={() => askFloor(got ? false : !asked)} style={{ ...rounded(15, 900), flexShrink: 0, height: 36, padding: '0 14px', borderRadius: 11, background: 'var(--paper)', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 5, opacity: asked ? 0.7 : 1 }}>{got ? null : <Hand size={16} strokeWidth={2.5} />}{got ? t('发言完毕') : asked ? t('已申请发言') : t('申请发言')}</button>
    </div>
  )
}

const strip: CSSProperties = { background: 'var(--ink)', color: 'var(--paper)', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }
/** 说书人召集、单独通话 */
export function RemoteNotice({ bare }: { /** 开局前、结算页：没有计时那一行，麦克风按钮放在这里 */ bare?: boolean }) {
  const recall = usePlayer((s) => s.room?.remote?.recall), call = usePlayer((s) => s.call && !!s.room?.remote?.voice), now = usePlayerClock(recall), left = recall ? Math.ceil((recall - now) / 1000) : 0
  return (
    <>
      <PlayerJoin bare={bare} />
      {call ? <div role="status" style={strip}><Phone size={20} strokeWidth={2.5} /><span style={{ ...rounded(16, 900), flex: 1 }}>{t('说书人正在与你通话')}</span></div> : null}
      <HushStrip />
      <InviteStrip />
      {left > 0 ? <div role="timer" style={strip}><Bell size={20} strokeWidth={2.5} /><span style={{ ...rounded(16, 900), flex: 1 }}>{t('说书人召集回广场')}</span><span style={{ ...rounded(20, 900), fontVariantNumeric: 'tabular-nums' }}>0:{String(left).padStart(2, '0')}</span></div> : null}
    </>
  )
}
