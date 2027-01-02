// 线上局，玩家页下面那一行（去私聊、返回广场、锁门）和上面的两条提示（召集、单独通话）。普通联机和 AI 说书共用
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Bell, DoorOpen, LockKeyhole, LockKeyholeOpen, Phone, Undo2 } from 'lucide-react'
import { HOST_SEAT } from '../account/crowd'
import type { TownPerson } from '../account/TownStage'
import { goTo, lockDoor, usePlayer } from '../net/player'
import { roaming } from '../net/remote'
import { bigButton, SETUP_PHASE } from '../player/styles'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { lazyPart } from '../ui/lazyPart'
import { t } from '../i18n'
import type { PlaceGrid } from './PlaceRoom'
import { PlayerJoin } from './lazyVoice'
import { useMyPlace, usePlayerClock } from './useRemote'
import type { ComponentProps } from 'react'

const LazyGrid = lazyPart<ComponentProps<typeof PlaceGrid>>(() => import('./PlaceRoom').then((m) => m.PlaceGrid))
export const half: CSSProperties = { padding: '0 6px', height: 46, borderRadius: 14, ...rounded(16, 900), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 0, flex: 1, whiteSpace: 'nowrap' }

/** 从下面滑上来的一页：手机贴着底，宽屏在中间 */
function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBackLayer(true, onClose)
  return (
    <div onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', color: 'var(--ink)' }}>
      <div role="dialog" aria-label={title} className="st-raised" style={{ width: '100%', maxWidth: 720, maxHeight: '86%', boxSizing: 'border-box', background: 'var(--mainbg)', borderRadius: '24px 24px 0 0', padding: '16px 0 0', display: 'flex', flexDirection: 'column', animation: 'st-rise .25s cubic-bezier(.2,.8,.2,1)' }}>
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

const strip: CSSProperties = { background: 'var(--ink)', color: 'var(--paper)', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }
/** 说书人召集、单独通话 */
export function RemoteNotice({ bare }: { /** 开局前、结算页：没有计时那一行，麦克风按钮放在这里 */ bare?: boolean }) {
  const recall = usePlayer((s) => s.room?.remote?.recall), call = usePlayer((s) => s.call && !!s.room?.remote?.voice), now = usePlayerClock(recall), left = recall ? Math.ceil((recall - now) / 1000) : 0
  return (
    <>
      <PlayerJoin bare={bare} />
      {call ? <div role="status" style={strip}><Phone size={20} strokeWidth={2.5} /><span style={{ ...rounded(16, 900), flex: 1 }}>{t('说书人正在与你通话')}</span></div> : null}
      {left > 0 ? <div role="timer" style={strip}><Bell size={20} strokeWidth={2.5} /><span style={{ ...rounded(16, 900), flex: 1 }}>{t('说书人召集回广场')}</span><span style={{ ...rounded(20, 900), fontVariantNumeric: 'tabular-nums' }}>0:{String(left).padStart(2, '0')}</span></div> : null}
    </>
  )
}
