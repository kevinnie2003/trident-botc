// 夜晚顺序一行下面的“接着唤醒 3号”：要告知另一名玩家的那一步，话先写好，发送、写进记事本、标成已唤醒都由说书人点
import { useState } from 'react'
import { useGame } from '../game/store'
import { followKey, isFollowed, isSkipped, type FollowStep } from '../game/nightFollow'
import { wakeFollow } from '../game/actions'
import { useHost } from '../net/host'
import { openNotepadWith } from '../overlays/Notepad'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { writeTo } from './drafts'
import { skipFollow } from './follow'
import { t } from '../i18n'

const chip: React.CSSProperties = { ...rounded(14, 800), padding: '5px 12px', borderRadius: 999, background: 'var(--paper)', color: 'var(--ink)', flexShrink: 0 }
const muted = 'color-mix(in srgb, var(--ink) 60%, transparent)'

export function FollowRow({ step, done, current }: { step: FollowStep; done: Set<string>; current: boolean }) {
  const [pick, setPick] = useState(-1)
  const players = useGame((s) => s.playersAssignedCharacters)
  const room = useHost((s) => s.room)
  const online = useHost((s) => s.status === 'online')
  const finished = isFollowed(step, done)
  // 自己选的：做过以后显示选了谁
  const was = finished && !step.seats.length ? players.map((_, i) => i).filter((i) => done.has(followKey(step.role, i))) : []
  const seats = step.seats.length ? step.seats : was.length ? was : step.from?.includes(pick) ? [pick] : []
  const who = seats.map((i) => `${t('{n}号', { n: i + 1 })} ${players[i]?.name ?? ''}`.trim()).join(t('、'))
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  return (
    <div
      data-tour="order.follow" data-follow={current ? '1' : undefined} onPointerDown={stop} onPointerUp={stop} onClick={stop}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '8px 0 2px', padding: '9px 11px', borderRadius: 12, background: 'var(--panel2)', color: finished ? muted : 'var(--ink)', cursor: 'default', boxShadow: current ? 'inset 4px 0 0 var(--accent)' : undefined }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ ...rounded(16, 900), flex: 1, minWidth: 0 }}>{who ? t('接着唤醒 {who}', { who }) : t('接着唤醒另一名玩家')}</span>
        {isSkipped(step, done) ? <span style={rounded(13.5, 700)}>{t('已跳过')}</span> : finished ? <SFIcon name="checkmark" size={16} weight="bold" /> : null}
      </div>
      {step.when && !finished ? <div style={{ ...rounded(13.5, 700), color: muted }}>{step.when}</div> : null}
      <div style={{ ...rounded(15, 600), lineHeight: 1.35 }}>{step.text}</div>
      {finished ? null : <>
        {step.seats.length ? null : (
          <div role="group" aria-label={t('选择玩家')} style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {step.from!.map((i) => (
              <button key={i} aria-pressed={pick === i} aria-label={`${t('{n}号', { n: i + 1 })} ${players[i]?.name ?? ''}`} onClick={() => setPick(pick === i ? -1 : i)} style={{
                ...rounded(15, 800), minWidth: 34, height: 34, borderRadius: 17, background: pick === i ? 'var(--ink)' : 'var(--paper)', color: pick === i ? 'var(--paper)' : 'var(--ink)',
              }}>{i + 1}</button>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {!room ? <button style={chip} onClick={() => openNotepadWith(step.text)}>{t('写进记事本')}</button>
            : (seats.length ? seats : [-1]).map((i) => {
              const can = i >= 0 && online && !!room.seats[i]?.taken
              return <button key={i} disabled={!can} style={{ ...chip, opacity: can ? 1 : 0.35 }} onClick={() => writeTo(i, step.text, step.role)}>{seats.length > 1 ? t('发信息给 {n}号', { n: i + 1 }) : t('发信息')}</button>
            })}
          <button disabled={!seats.length} style={{ ...chip, opacity: seats.length ? 1 : 0.35 }} onClick={() => wakeFollow(step.role, seats, step.text)}>{t('标为已唤醒')}</button>
          <button style={{ ...chip, background: 'none', padding: '5px 6px', color: muted }} onClick={() => skipFollow(step.role)}>{t('跳过')}</button>
        </div>
      </>}
    </div>
  )
}
