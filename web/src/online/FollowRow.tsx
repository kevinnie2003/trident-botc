// 夜晚顺序一行下面的“接着唤醒 3号”：要告知另一名玩家的那一步，话先写好，发送、写进记事本、标成已唤醒都由说书人点
import { useState } from 'react'
import { useGame } from '../game/store'
import { followKey, isFollowed, isSkipped, type FollowStep } from '../game/nightFollow'
import { wakeFollow } from '../game/actions'
import { closeBallot, followTag, messageStatus, sendBallot, sendText, useHost } from '../net/host'
import { choiceText, tally } from '../net/ballot'
import { nightDuty } from '../net/duty'
import type { OrderInfo } from '../game/types'
import { ChooseSheet } from './ChooseSheet'
import { InfoSheet } from './InfoSheet'
import { MarkButtons } from './MarkButtons'
import { openNotepadWith } from '../overlays/Notepad'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { writeTo } from './drafts'
import { skipFollow } from './follow'
import { t } from '../i18n'

const chip: React.CSSProperties = { ...rounded(14, 800), padding: '5px 12px', borderRadius: 999, background: 'var(--paper)', color: 'var(--ink)', flexShrink: 0 }
const muted = 'color-mix(in srgb, var(--ink) 60%, transparent)'

export function FollowRow({ row, step, done, current }: { /** 是哪一行后面的 */ row: OrderInfo; step: FollowStep; done: Set<string>; current: boolean }) {
  const [pick, setPick] = useState(-1)
  const players = useGame((s) => s.playersAssignedCharacters)
  const room = useHost((s) => s.room)
  const online = useHost((s) => s.status === 'online')
  const messages = useHost((s) => s.messages)
  const characters = useGame((s) => s.characters)
  const card = players[row.playerID] ?? characters.find((c) => c.name === row.characterName)
  const firstNight = useGame((s) => s.firstNightOrder)
  /** 正在设置让谁选、给谁填信息 */
  const [asking, setAsking] = useState(-1)
  const [telling, setTelling] = useState(-1)
  const tag = followTag(row.playerID)
  const mine = messages.findLast((m) => m.seat === row.playerID && m.kind === 'choose' && !m.cancelled && !m.step?.startsWith('f-') && m.phase === room?.phase && (m.picks || m.skipped))
  const answers = step.ask ? messages.filter((m) => m.step?.startsWith(tag) && !m.cancelled && m.phase === room?.phase) : []
  const finished = isFollowed(step, done)
  // 一起投票的：最后一次发的那几条
  const ballot = answers.findLast((m) => m.ballot)?.ballot
  const votes = ballot ? answers.filter((m) => m.ballot === ballot) : []
  const result = votes.length ? tally(votes.map((m) => ({ seat: m.seat, picks: m.picks, roles: m.rolePicks, note: m.reply, skipped: m.skipped }))) : undefined
  const open = votes.some((m) => !m.done)
  const voters = step.together ? step.seats.filter((i) => room?.seats[i]?.taken) : []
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
        <span style={{ ...rounded(16, 900), flex: 1, minWidth: 0 }}>{step.together ? t('由 {who} 一起决定', { who }) : who ? t('接着唤醒 {who}', { who }) : t('接着唤醒另一名玩家')}</span>
        {isSkipped(step, done) ? <span style={rounded(13.5, 700)}>{t('已跳过')}</span> : finished ? <SFIcon name="checkmark" size={16} weight="bold" /> : null}
      </div>
      {step.when && !finished ? <div style={{ ...rounded(13.5, 700), color: muted }}>{step.when}</div> : null}
      <div style={{ ...rounded(15, 600), lineHeight: 1.35 }}>{step.text}</div>
      {answers.map((m) => (
        <div key={m.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, color: 'var(--ink)' }}>
          <span style={rounded(14.5, 800)}>{`${t('{n}号', { n: m.seat + 1 })} ${messageStatus(m)}`}</span>
          {m.picks?.length && !m.ballot ? <MarkButtons seat={row.playerID} info={row} picks={m.picks} steps={nightDuty(card, firstNight)} /> : null}
        </div>
      ))}
      {result?.voted ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, color: 'var(--ink)' }}>
          <span style={rounded(14.5, 900)}>{result.top.length > 1 ? t('平票：{list}', { list: result.top.map(choiceText).join(' / ') }) : t('多数选 {what}（{n}/{total}）', { what: choiceText(result.top[0]), n: result.count, total: result.total })}</span>
          {result.top.map((v) => (v.picks?.length ? <MarkButtons key={v.seat} seat={row.playerID} info={row} picks={v.picks} steps={nightDuty(card, firstNight)} /> : null))}
          {open ? <button style={chip} onClick={() => closeBallot(ballot!)}>{t('结束投票')}</button> : null}
        </div>
      ) : null}
      {finished && !open ? null : step.together ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {room ? <button disabled={!online || !voters.length} style={{ ...chip, ...(votes.length ? {} : { background: 'var(--ink)', color: 'var(--paper)' }), opacity: online && voters.length ? 1 : 0.35 }} onClick={() => { wakeFollow(step.role, step.seats, step.text); sendBallot(voters, row.characterName, step.ask!, tag) }}>{votes.length ? t('重新投票') : t('发起投票')}</button> : null}
          {finished ? null : <button style={chip} onClick={() => wakeFollow(step.role, step.seats, step.text)}>{t('标为已唤醒')}</button>}
          {finished ? null : <button style={{ ...chip, background: 'none', padding: '5px 6px', color: muted }} onClick={() => skipFollow(step.role)}>{t('跳过')}</button>}
        </div>
      ) : finished ? null : <>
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
          {!room ? step.ask ? null : <button style={chip} onClick={() => openNotepadWith(step.text)}>{t('写进记事本')}</button>
            : (seats.length ? seats : [-1]).map((i) => {
              const can = i >= 0 && online && !!room.seats[i]?.taken
              return <button key={i} disabled={!can} style={{ ...chip, opacity: can ? 1 : 0.35 }} onClick={() => (step.ask ? setAsking(i) : step.template ? setTelling(i) : writeTo(i, step.text, step.role))}>{step.ask ? (seats.length > 1 ? t('让 {n}号选', { n: i + 1 }) : t('让他选')) : seats.length > 1 ? t('发信息给 {n}号', { n: i + 1 }) : t('发信息')}</button>
            })}
          <button disabled={!seats.length} style={{ ...chip, opacity: seats.length ? 1 : 0.35 }} onClick={() => wakeFollow(step.role, seats, step.text)}>{t('标为已唤醒')}</button>
          <button style={{ ...chip, background: 'none', padding: '5px 6px', color: muted }} onClick={() => skipFollow(step.role)}>{t('跳过')}</button>
        </div>
      </>}
      {asking >= 0 && step.ask ? <ChooseSheet seat={asking} name={players[asking]?.name ?? ''} guess={step.ask} tag={tag} onSend={() => wakeFollow(step.role, [asking], step.text)} onClose={() => setAsking(-1)} /> : null}
      {telling >= 0 && step.template ? (
        <InfoSheet
          title={t('发给 {n}号 {name}', { n: telling + 1, name: players[telling]?.name ?? '' })} templates={[step.template]} known={{ me: row.playerID, ...(mine ? { picked: mine.picks ?? [], roles: mine.rolePicks ?? [] } : {}) }} onClose={() => setTelling(-1)}
          onType={(text) => { writeTo(telling, text || step.text, step.role); setTelling(-1) }}
          onSend={(text) => { wakeFollow(step.role, [telling], text); if (sendText(telling, text)) setTelling(-1) }}
        />
      ) : null}
    </div>
  )
}
