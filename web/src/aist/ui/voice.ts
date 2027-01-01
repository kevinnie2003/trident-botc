// 房主的手机把大家都看得到的事念出来：入夜、天亮、死亡、开始提名、轮到谁发言、投票、处决、胜负（用户 2027-01-01 要的）。
// 只念 view 里公开的那部分，轮到谁行动、发给房主本人的信息都不念
import { useEffect, useRef } from 'react'
import { t } from '../../i18n'
import { useSettings } from '../../settings/store'
import { hush, speakNext, wakeSpeech } from '../../ui/speak'
import type { PublicEntry, View } from '../view'

/** 一件公开的事怎么念。录好了音，要短，只念座位号，昵称、角色、是谁投的都看屏幕；句子和 ui/voiceLines.ts 里的一样 */
function entryLines(e: PublicEntry): string[] {
  switch (e.k) {
    case 'phase': return [e.at[0] === 'N' ? t('入夜，第{n}夜', { n: e.at.slice(1) }) : t('天亮，第{n}天', { n: e.at.slice(1) })]
    case 'dawn': return [...e.dead.map((x, i) => (i ? t('{n}号死亡', { n: x + 1 }) : t('昨晚{n}号死亡', { n: x + 1 }))), ...(e.dead.length || e.at === 'D1' ? [] : [t('昨晚是平安夜')]), ...e.back.map((x) => t('{n}号复活', { n: x + 1 }))]
    case 'nominate': return [e.to < 0 ? t('{n}号提名说书人', { n: e.from + 1 }) : t('{a}号提名{b}号', { a: e.from + 1, b: e.to + 1 })]
    case 'vote': return [e.secret ? t('投票结束，票数保密') : t('一共{n}票', { n: e.count })]
    case 'executed': return [e.seat === null ? t('今天无人被处决') : e.seat < 0 ? t('说书人被处决') : e.lived ? t('{n}号被处决，没有死亡', { n: e.seat + 1 }) : t('{n}号被处决', { n: e.seat + 1 })]
    case 'act': return [t('{n}号发动能力', { n: e.seat + 1 })]
    case 'reply': return [t('{n}号已选择', { n: e.seat + 1 })]
    case 'say': return [t('说书人公告')]
    case 'sorry': return [t('说书人更正')]
    case 'join': return [t('{n}号中途加入', { n: e.seat + 1 })]
    case 'exile': return [t('是否流放{n}号', { n: e.to + 1 })]
    case 'exiled': return [e.ok ? t('{n}号被流放', { n: e.to + 1 }) : t('{n}号未被流放', { n: e.to + 1 })]
    case 'poll': return [t('是否启用小提琴手')]
    case 'polled': return [e.ok ? t('启用小提琴手') : t('未启用小提琴手')]
    case 'duel': return [t('小提琴手对决')]
    case 'over': return [e.side === 'evil' ? t('邪恶阵营获胜') : t('善良阵营获胜')]
    default: return []
  }
}

/** 记着念到哪了，每次给新的 view，返回要接着念的几句。fresh 是从开局就在场的，不然已经发生的不补念 */
export function narrator(fresh: boolean) {
  let last = -1, noms = 0, stage = '', started = fresh
  return (view: View): string[] => {
    let news = view.log.filter((e) => e.i > last)
    last = Math.max(last, ...view.log.map((e) => e.i))
    // 手机锁屏、断线了一阵：中间隔了不止一次昼夜的，只从最近这次念起
    if (news.filter((e) => e.k === 'phase').length > 1) news = news.slice(news.findLastIndex((e) => e.k === 'phase'))
    const lines = news.flatMap(entryLines), voted = news.findLast((e) => e.k === 'vote')
    if (voted?.k === 'vote' && view.block !== 'secret' && view.block?.seat === voted.to && view.block.votes === voted.count) lines.splice(lines.lastIndexOf(entryLines(voted)[0]) + 1, 0, t('登上处决台'))
    // 投完一次又回到等人提名，中间的几步没收到也要念
    if (voted) stage = ''
    // 现在到哪一步了，变了才念
    const { speech, vote } = view, turn = speech && (speech.spoken.includes(speech.from) ? speech.to : speech.from)
    const now = view.last ? 'last' : view.noms ? 'noms' : speech ? `speech${speech.from},${speech.to},${turn}` : vote ? `vote${vote.from},${vote.to}` : view.stage
    if (now !== stage) {
      if (view.last) lines.push(t('即将天亮'))
      else if (view.noms) { lines.push(noms === view.n ? t('继续提名') : t('开始提名##阶段')); noms = view.n }
      // 提名的人先说，念“谁提名谁”就够了，换人说时才念
      else if (speech && turn === speech.to && turn !== speech.from) lines.push(turn < 0 ? t('请说书人发言') : t('请{n}号发言', { n: turn + 1 }))
      else if (vote) lines.push(t('开始投票'))
      stage = now
    } else if (view.noms) noms = view.n
    const say = started
    started = true
    return say ? lines : []
  }
}

/** on 是这台手机该念（房主）；fresh 是还没开局。关掉时照样记着念到哪，再打开不补念 */
export function useVoice(room: string, on: boolean, waiting: boolean, view: View | null | undefined) {
  const voice = useSettings((s) => s.aistVoice) && on
  const who = useRef<{ room: string; next: ReturnType<typeof narrator> } | null>(null), early = useRef('')
  useEffect(() => { if (waiting) { early.current = room; who.current = null } }, [waiting, room])
  useEffect(() => {
    if (!on || waiting || !view) return
    if (who.current?.room !== room) who.current = { room, next: narrator(early.current === room) }
    const lines = who.current.next(view)
    if (voice) for (const x of lines) speakNext(x)
  }, [on, voice, waiting, room, view])
  // 手机要人点过一下才肯出声：刷新以后点哪里都算
  useEffect(() => {
    if (!voice) return
    document.addEventListener('click', wakeSpeech, { once: true })
    return () => { document.removeEventListener('click', wakeSpeech); hush() }
  }, [voice])
}
