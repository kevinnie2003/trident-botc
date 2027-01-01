// 线上局，正常说书的提名和投票：玩家自己提名、举手，说书人那边同步（net/hostRemote.ts）。画面和 AI 说书的一样
import { useState, type CSSProperties } from 'react'
import { Hand } from 'lucide-react'
import { VOTE_LATE, VOTE_LEAD, VOTE_STEP, passedBy } from '../game/pointer'
import { askFloor, nominate, raiseHand, usePlayer } from '../net/player'
import type { Poll } from '../net/remote'
import type { Trial } from '../net/protocol'
import { RoundTable } from '../player/DayView'
import { playerLabel } from '../player/RoomRules'
import { bigButton } from '../player/styles'
import { rounded } from '../ui/kit'
import { isEnglish, t } from '../i18n'
import { half } from './RemoteBar'
import { usePlayerClock } from './useRemote'

const faint: CSSProperties = { ...rounded(13, 800), color: 'var(--muted)' }

/** 说书人开放了提名：点座位选人 */
export function Nominating() {
  const room = usePlayer((s) => s.room)!, me = usePlayer((s) => s.seat), { from, to } = room.remote!.noms!, [picked, setPicked] = useState<number | null>(null)
  const why = me < 0 ? t('旁观') : room.alive?.[me] === false ? t('死亡玩家不能提名') : from.includes(me) ? t('今天已提名过') : ''
  const who = picked !== null && !to.includes(picked) ? picked : null
  return (
    <>
      <RoundTable block={room.block ?? null} picked={who} off={(i) => to.includes(i)} onPick={why ? undefined : (i) => setPicked(who === i ? null : i)}><span style={rounded(18, 900)}>{t('提名阶段')}</span></RoundTable>
      {me < 0 ? null : (
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button style={{ ...bigButton(true, !!why || who === null), ...half, flex: 1.6 }} disabled={!!why || who === null} onClick={() => { if (who !== null && nominate(who)) setPicked(null) }}>
            {why || (who === null ? t('点座位选择提名对象') : t('提名 {who}', { who: playerLabel(who) }))}
          </button>
        </div>
      )}
    </>
  )
}

/** 提名发言：用内置语音时别人要申请 */
export function FloorRow({ trial }: { trial: Trial }) {
  const me = usePlayer((s) => s.seat), m = usePlayer((s) => s.room?.remote)
  if (me < 0 || !m?.voice) return null
  if (me === trial.from || me === trial.to) return null
  const got = m.floor?.includes(me), asked = !!m.asks?.includes(me)
  return (
    <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
      {got ? <button style={{ ...bigButton(), ...half }} onClick={() => askFloor(false)}>{t('发言完毕')}</button>
        : <button style={{ ...bigButton(asked), ...half }} aria-pressed={asked} onClick={() => askFloor(!asked)}><Hand size={19} strokeWidth={2.5} />{asked ? t('已申请发言') : t('申请发言')}</button>}
    </div>
  )
}

/** 计票：指针离开才锁定 */
export function Polling({ poll, trial }: { poll: Poll; trial: Trial }) {
  const room = usePlayer((s) => s.room)!, me = usePlayer((s) => s.seat), now = usePlayerClock(poll.start + poll.order.length * VOTE_STEP + VOTE_LATE), [tight, setTight] = useState(false)
  const step = Math.floor((now - poll.start) / VOTE_STEP), gone = passedBy(poll.start, now), place = (i: number) => poll.order.indexOf(i), passed = (i: number) => place(i) < gone
  const count = poll.hands.filter(passed).length, up = poll.hands.includes(me), alive = room.alive?.[me] !== false
  const no = me < 0 ? t('旁观') : !trial.exile && !alive && !room.deadVote?.[me] ? t('死人票已使用') : passed(me) ? (up ? t('已投票') : poll.secret ? t('已锁定') : t('未投票')) : ''
  const lead = Math.min(VOTE_LEAD / 1000, Math.ceil((poll.start - now) / 1000)), mine = Math.ceil((poll.start + place(me) * VOTE_STEP - now) / 1000)
  const notes = [...(poll.secret ? [t('闭眼投票')] : []), ...(no ? [] : [mine > 0 ? t('{n} 秒后轮到你', { n: mine }) : t('轮到你，{n} 秒后锁定', { n: Math.max(1, mine + VOTE_STEP / 1000) }), ...(!alive && !trial.exile ? [t('投票将使用死人票')] : [])])]
  const need = lead > 0 ? (tight ? t('{n} 秒后计票', { n: lead }) : t('秒后计票')) : poll.secret || !poll.goal ? '' : count >= poll.goal ? t('票数够了##圆盘') : t('还差 {n} 票##圆盘', { n: poll.goal - count })
  const small: CSSProperties = { ...rounded(12.5, 800), color: 'var(--muted)', whiteSpace: 'nowrap' }, name = { who: playerLabel(poll.to) }
  return (
    <>
      <div style={{ ...rounded(20, 900), alignSelf: 'center', textAlign: 'center', flexShrink: 0, padding: '3px 16px', borderRadius: 14, background: 'color-mix(in srgb, var(--mainbg) 88%, transparent)' }}>{trial.exile ? t('流放 {who}？', name) : t('处决 {who}？', name)}{tight && need ? <span style={{ ...small, fontSize: 15, marginLeft: 8 }}>{need}</span> : null}</div>
      <RoundTable to={poll.to} onSeated={setTight} vote={{ hands: poll.secret && up ? [me] : poll.hands, counted: passed, order: poll.order, step: Math.max(-1, step), to: poll.to, secret: poll.secret }}>
        <span style={{ ...rounded(lead <= 0 && poll.secret ? 22 : 32, 900), fontVariantNumeric: 'tabular-nums', lineHeight: 1, marginBottom: tight ? 16 : 0 }}>{lead > 0 ? lead : poll.secret ? t('保密') : count}</span>
        {need && !tight ? <span style={small}>{need}</span> : null}
      </RoundTable>
      <div style={{ ...faint, fontSize: 15, textAlign: 'center', fontVariantNumeric: 'tabular-nums', minHeight: 22, flexShrink: 0 }}>{notes.join(isEnglish ? '. ' : '，')}</div>
      <button style={bigButton(!up, !!no)} disabled={!!no} onClick={() => raiseHand(!up)}>{no || (up ? t('放下手') : t('举手投票'))}</button>
    </>
  )
}
