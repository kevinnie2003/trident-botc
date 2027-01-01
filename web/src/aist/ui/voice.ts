// 房主的手机把大家都看得到的事念出来：入夜、天亮、死亡、开始提名、轮到谁发言、投票、处决、胜负（用户 2027-01-01 要的）。
// 只念 view 里公开的那部分，轮到谁行动、发给房主本人的信息都不念
import { useEffect, useRef } from 'react'
import { t } from '../../i18n'
import { useSettings } from '../../settings/store'
import { hush, speakNext, wakeSpeech } from '../../ui/speak'
import { NOMS_GAP } from '../engine'
import type { PublicEntry, View } from '../view'
import { publicText, seatText, type Names } from './words'

/** 一件公开的事怎么念，和屏幕上写的差不多，票数不念是谁投的 */
function entryLine(e: PublicEntry, names: Names): string {
  switch (e.k) {
    case 'phase': return e.at[0] === 'N' ? t('入夜，第{n}夜', { n: e.at.slice(1) }) : t('天亮，第{n}天', { n: e.at.slice(1) })
    case 'vote': return e.secret ? publicText(e, names)!.text : t('{who} 得 {n} 票', { who: seatText(names, e.to), n: e.count })
    // 角色能力很长，屏幕上有
    case 'join': return t('{who} 中途加入，旅行者 {role}', { who: seatText(names, e.seat), role: e.role })
    default: return publicText(e, names)?.text ?? ''
  }
}

/** 记着念到哪了，每次给新的 view，返回要接着念的几句。fresh 是从开局就在场的，不然已经发生的不补念 */
export function narrator(fresh: boolean) {
  let last = -1, noms = 0, stage = '', started = fresh
  return (view: View, names: Names): string[] => {
    let news = view.log.filter((e) => e.i > last)
    last = Math.max(last, ...view.log.map((e) => e.i))
    // 手机锁屏、断线了一阵：中间隔了不止一次昼夜的，只从最近这次念起
    if (news.filter((e) => e.k === 'phase').length > 1) news = news.slice(news.findLastIndex((e) => e.k === 'phase'))
    const lines = news.map((e) => entryLine(e, names)), voted = news.findLast((e) => e.k === 'vote'), who = (i: number) => seatText(names, i)
    if (voted?.k === 'vote' && view.block !== 'secret' && view.block?.seat === voted.to && view.block.votes === voted.count) lines.push(t('登上处决台'))
    // 投完一次又回到等人提名，中间的几步没收到也要念
    if (voted) stage = ''
    // 现在到哪一步了，变了才念
    const { speech, vote } = view, turn = speech && (speech.spoken.includes(speech.from) ? speech.to : speech.from)
    const now = view.last ? 'last' : view.noms ? 'noms' : speech ? `speech${speech.from},${speech.to},${turn}` : vote ? `vote${vote.from},${vote.to}` : view.stage
    if (now !== stage) {
      if (view.last) lines.push(t('即将天亮'))
      else if (view.noms) { lines.push(noms === view.n ? t('继续提名') : `${t('开始提名##阶段')}${t('，')}${t('{n} 秒内无人提名则结束', { n: NOMS_GAP / 1000 })}`); noms = view.n }
      else if (turn !== undefined && turn >= 0) lines.push(t('请 {who} 发言', { who: who(turn) }))
      else if (vote) lines.push(t('开始投票，是否处决 {who}', { who: who(vote.to) }))
      stage = now
    } else if (view.noms) noms = view.n
    const say = started
    started = true
    return say ? lines.filter(Boolean) : []
  }
}

/** on 是这台手机该念（房主）；fresh 是还没开局。关掉时照样记着念到哪，再打开不补念 */
export function useVoice(room: string, on: boolean, waiting: boolean, view: View | null | undefined, names: Names) {
  const voice = useSettings((s) => s.aistVoice) && on
  const who = useRef<{ room: string; next: ReturnType<typeof narrator> } | null>(null), early = useRef('')
  useEffect(() => { if (waiting) { early.current = room; who.current = null } }, [waiting, room])
  useEffect(() => {
    if (!on || waiting || !view) return
    if (who.current?.room !== room) who.current = { room, next: narrator(early.current === room) }
    const lines = who.current.next(view, names)
    if (voice) for (const x of lines) speakNext(x)
  }, [on, voice, waiting, room, view, names])
  // 手机要人点过一下才肯出声：刷新以后点哪里都算
  useEffect(() => {
    if (!voice) return
    document.addEventListener('click', wakeSpeech, { once: true })
    return () => { document.removeEventListener('click', wakeSpeech); hush() }
  }, [voice])
}
