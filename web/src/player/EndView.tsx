// 游戏结束：胜负、玩家评选 MVP、给说书人打分、我的表现和复盘、退出房间（2026-12-21 从 PlayerApp.tsx 拆出来）
import { useEffect, useState, Suspense } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { ConfirmButton } from '../online/MvpCard'
import { inkOf } from '../game/teams'
import { isEnglish, t } from '../i18n'
import { usePlayer, voteMvp, sendAchievements, leaveRoom, rateHost, voteCount } from '../net/player'
import { PLAYER_DEMO_CODE } from '../net/playerDemo'
import type { CountInfo } from '../net/protocol'
import { MvpCard } from '../online/MvpCard'
import { GiftTallyCard } from '../online/GiftTallyCard'
import { WinPhoto, winnersOf } from '../online/WinPhoto'
import { showAlert } from '../ui/Alert'
import { Confetti } from '../ui/Confetti'
import { rounded, STChoice } from '../ui/kit'
import { AccountLine } from './bars'
import { EndVote } from './EndVote'
import { sent } from './sent'
import { PerfFromFinal, PerfCard, RateScript, EndAchievements, FinalReview, PlayerRecapMaker, ShareEnd } from './lazyParts'

const winnerText = (w: string) => (w === 'evil' ? t('邪恶阵营胜利') : t('善良阵营胜利'))
/** AI 说书的结算和联机一样，再多几样：判定的分页、存图分享（没有说书人替大家存；owner 是房主，图里和说书人存的一样有全场成就；onReveal 是房主公布 MVP、赞踩）。试玩局不记战绩，自己生成复盘 */
export interface AIEnd { owner?: boolean; onReveal?: (what: 'mvp' | 'rating') => void; rulings: { label: string; view: React.ReactNode }; maker?: React.ReactNode; foot?: React.ReactNode; trial?: boolean }
/** 游戏结束：赢了放礼炮、显示胜利，输了显示失败；下面是复盘（时间线和 AI 复盘） */
export function EndView({ ai }: { ai?: AIEnd } = {}) {
  const ended = usePlayer((s) => s.room?.ended)
  // 按结束时坐的算：结束后换了座位的还是原来那个，结束后才坐下的没打这局，只看结果，不投票、不写输赢
  const seat = usePlayer((s) => (s.seat < 0 ? -1 : s.endSeat ?? s.seat))
  const final = usePlayer((s) => s.final)
  const code = usePlayer((s) => s.code)
  const linked = usePlayer((s) => s.accountName)
  const seats = usePlayer((s) => s.room?.seats)
  const mine = usePlayer((s) => s.mvpPick)
  // 录音转的文字：结束后中转发过来（公聊和玩家录的私聊）
  const talk = usePlayer((s) => s.talk)
  // AI 说书的局：结束后中转用房主的 AI 写复盘
  const recap = usePlayer((s) => s.room?.aist?.recap)
  const [replay, setReplay] = useState(0)
  const game = final?.game as { playName?: string; playableCharacters?: unknown[]; startedAt?: number; endedAt?: number } | null | undefined
  const characters = game?.playableCharacters

  if (!ended) return null
  // 和中转记战绩用的编号一样（relay 的 recordPlays）
  const gameID = (final?.game as { gameID?: unknown } | null | undefined)?.gameID
  // 手里的复盘是不是这一局的：断线时说书人开了新的一局又结束了，没收到中间那次“没结束”，旧复盘还在，新的还在路上。
  // 这时不按旧复盘算成就发给说书人（会把上一局的成就当成这局的）
  const fresh = !ended.gameId || ended.gameId === (typeof gameID === 'string' ? gameID.slice(0, 64) : '')
  const gameId = ended.playId || (typeof gameID === 'string' && gameID ? gameID.slice(0, 64) : `${code}-${ended.version}`)
  // 结束那一刻各座位的昵称：之后有人离座、换人，还是写这一局的人（以前的中转没发，按现在坐的）
  const frozen = ended.names ?? (fresh ? final?.names : undefined)
  const names = (seats ?? []).map((s, i) => frozen?.[i] || s.name)
  const avatars = ended.avatars ?? (seats ?? []).map((s) => s.avatar ?? '')
  const won = seat >= 0 && seat < ended.results.length ? ended.results[seat] : null
  // AI 说书的局：投票定了计入才有战绩和成就
  const held = !!ended.count && ended.count.result !== true
  const people = names.map((nick, i) => ({ nick, role: final?.roles?.[i], avatar: avatars[i] }))
  const color = ended.winner === 'evil' ? 'var(--demon)' : 'var(--townsfolk)'

  return (
    // 整页一起往下滑：输赢、MVP、我的表现、成就，下面是时间线和 AI 复盘
    <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 8 }}>
      {won ? <Confetti replay={replay} /> : null}
      <button
        onClick={() => { if (won) setReplay((r) => r + 1) }}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '18px 12px', borderRadius: 20, flexShrink: 0,
          // 2026-12-19 改版：赢了是浅浅的阵营色底、阵营色粗框和字，不再是整块饱和色
          background: won ? `color-mix(in srgb, ${inkOf(color)} 14%, var(--paper))` : 'transparent', color: won ? inkOf(color) : 'var(--ink)',
          border: won ? 'none' : '1px solid var(--line)', boxShadow: won ? `inset 0 0 0 2.5px ${inkOf(color)}` : undefined, animation: 'st-rise .4s cubic-bezier(.2,.8,.2,1)',
        }}
      >
        <span style={rounded(won === null ? 30 : 44, 900)}>{won === null ? winnerText(ended.winner) : won ? <HangingMark text={t('胜利！')} /> : t('失败')}</span>
        <span style={{ ...rounded(16, 800), color: 'color-mix(in srgb, currentColor 85%, transparent)' }}>{won === null ? t('游戏结束') : winnerText(ended.winner)}</span>
      </button>
      <WinPhoto winner={ended.winner} people={winnersOf(ended.winner, ended.results, final?.roles, names, avatars)} />
      {ai && final && game ? <Suspense fallback={null}><ShareEnd
        playName={game.playName ?? ''} winner={ended.winner} final={final} results={ended.results} names={names} avatars={avatars} startedAt={game.startedAt ?? 0} endedAt={game.endedAt ?? 0}
        mvp={ended.mvp?.winners ? ended.mvp : undefined} rating={ended.ratingClosed ? ended.rating : undefined}
        playId={ai.owner && !held ? gameId : undefined} note={ai.owner && ended.count && ended.count.result === undefined ? t('计入战绩后，图中会显示全场成就') : undefined}
      /></Suspense> : null}
      {ended.count ? <CountVote count={ended.count} canVote={seat >= 0} /> : null}
      {/* 玩家评选 MVP：入座的人投票，公布后显示结果；和给说书人打分一起放在最上面，结束后第一眼就看到 */}
      {ended.mvp && (ended.mvp.total > 0 || ended.mvp.winners) ? (<div data-tour="mvp">
        <MvpCard
          mvp={ended.mvp}
          seats={people}
          mine={mine}
          me={seat}
          onPick={seat >= 0 && !ended.mvp.winners ? (i) => sent(voteMvp(i)) : undefined}
          by={ai ? 'owner' : undefined}
          onReveal={ai?.onReveal && (() => ai.onReveal!('mvp'))}
        />
      </div>) : null}
      {/* 给说书人点赞、点踩（匿名）：入座的人才有 */}
      {seat >= 0 ? <RateHost onReveal={ai?.onReveal && (() => ai.onReveal!('rating'))} /> : null}
      {/* 给剧本打星：登录了、剧本库里有这份才显示 */}
      {seat >= 0 && fresh && characters && code !== PLAYER_DEMO_CODE && !ai?.trial ? <Suspense fallback={null}><RateScript characters={characters} /></Suspense> : null}
      {seat >= 0 && !ai?.trial && ended.count?.result !== false ? <AccountLine when="end" held={held} /> : null}
      <GiftTallyCard gifts={ended.gifts} names={names} avatars={avatars} />
      {/* 我的表现 / 全场表现：提名、投票、怎么死的（从复盘里算，和记战绩的算法一样）；旁观的人只有全场 */}
      {seat >= 0 && final?.game ? <Suspense fallback={null}><PerfFromFinal final={final} seat={seat} names={names} /></Suspense> : null}
      {seat < 0 && final?.game ? <Suspense fallback={null}><PerfCard final={final} seat={-1} names={names} /></Suspense> : null}
      {/* 这局达成的成就：游戏结束了、这个座位登录了账号、复盘到了才算；MVP 公布了再算一遍。算好了告诉说书人（他那边做成就统计） */}
      {seat >= 0 && linked && final?.game && fresh && !held ? <Suspense fallback={null}><EndAchievements gameId={gameId} version={ended.version * 2 + (ended.mvp?.winners ? 1 : 0)} onList={sendAchievements} /></Suspense> : null}
      {!final?.game ? (code === PLAYER_DEMO_CODE ? null :
        <div style={{ ...rounded(15, 600), opacity: 0.6, textAlign: 'center' }}>{t('正在读取复盘…')}</div>
      ) : <Suspense fallback={<div style={{ ...rounded(15, 600), opacity: 0.6, textAlign: 'center' }}>{t('正在读取复盘…')}</div>}><FinalReview final={final} talk={talk} noRecap={ai?.maker ? '' : recap === 'busy' ? t('正在生成 AI 复盘…') : recap ? t('AI 复盘生成失败') : ai ? t('该局暂无 AI 复盘') : undefined} extra={ai && [ai.rulings]} maker={ai?.maker ?? (seat >= 0 && recap !== 'busy' ? <Suspense fallback={null}><PlayerRecapMaker final={final} ai={!!ai} /></Suspense> : undefined)} /></Suspense>}
      {ai?.foot}
      {/* 教程里跟着说明卡片投，不弹 */}
      {code === PLAYER_DEMO_CODE ? null : <EndVote id={gameId} canVote={seat >= 0} seats={people} />}
    </div>
  )
}
/**
 * AI 说书的局结束后：这局计不计入战绩，打了这局的人投票（规则见 net/protocol.ts 的 CountInfo）。
 * 点一下就投出去，定下来以前可以改；定了只写结果
 */
function CountVote({ count, canVote }: { count: CountInfo; canVote: boolean }) {
  const pick = usePlayer((s) => s.countPick)
  // 点了、中转还没回的先显示选中；6 秒没回变回来，可以再点
  const [tap, setTap] = useState<boolean | null>(null)
  useEffect(() => {
    if (tap === null) return
    if (tap === pick) { setTap(null); return }
    const timer = window.setTimeout(() => setTap(null), 6000)
    return () => window.clearTimeout(timer)
  }, [tap, pick])
  const { result, yes = 0, no = 0 } = count, now = tap ?? pick
  const small: React.CSSProperties = { ...rounded(14, 700), color: 'color-mix(in srgb, currentColor 65%, transparent)', lineHeight: 1.4 }
  const button = (v: boolean) => (
    <button aria-pressed={now === v} onClick={() => { if (now !== v && sent(voteCount(v))) setTap(v) }} style={{
      flex: 1, height: 48, borderRadius: 14, background: now === v ? 'var(--ink)' : 'var(--panel2)', color: now === v ? 'var(--paper)' : 'var(--ink)', ...rounded(16, 800),
    }}>{v ? t('计入') : t('不计入')}</button>
  )
  return (
    <div data-tour="count" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--paper)', flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ ...rounded(18, 900), flex: 1, minWidth: 0 }}>{result === undefined ? t('本局是否计入战绩？') : result ? t('本局已计入战绩') : t('本局不计入战绩')}</div>
        {result === undefined ? <div style={{ ...rounded(14, 800), color: small.color, flexShrink: 0 }}>{t('已投 {voted}/{total}', { voted: count.voted, total: count.total })}</div> : null}
      </div>
      <div style={{ ...small, marginTop: -4 }}>{result === undefined ? t('不计入则不记录胜负与成就，平票按计入处理。') : yes + no ? t('计入 {yes} 票，不计入 {no} 票', { yes, no }) : t('没有人投票，默认计入')}</div>
      {result === undefined && canVote ? <div style={{ display: 'flex', gap: 10 }}>{button(true)}{button(false)}</div> : null}
    </div>
  )
}
/** 退出房间，先问一句；note 是另外要说的 */
export function askExit(note = '') {
  showAlert({
    title: t('退出房间？'), message: (usePlayer.getState().seat >= 0 ? t('座位会空出来，回到首页。') : t('会回到首页。')) + (note && isEnglish ? ' ' : '') + note,
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('退出'), role: 'destructive', action: () => leaveRoom(true) }],
  })
}
/** 游戏结束后右上角一个“退出房间”，平时在右上角的“设置”里 */
export function ExitRoomButton() {
  return (
    <button style={{ ...rounded(15, 900), padding: '9px 14px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)', border: '1px solid var(--line)', flexShrink: 0, whiteSpace: 'nowrap' }} onClick={() => askExit()}>{t('退出房间')}</button>
  )
}
/** 结尾的感叹号挂在外面，不占居中的宽度：“胜利！”的“胜利”和下面一行对齐（全角“！”右边还空着半个字） */
function HangingMark({ text }: { text: string }) {
  const m = /^(.*?)([！!]+)$/.exec(text)
  if (!m) return <>{text}</>
  return <span style={{ position: 'relative' }}>{m[1]}<span style={{ position: 'absolute', left: '100%' }}>{m[2]}</span></span>
}

/**
 * 游戏结束后给说书人点赞、点踩：先点一个，再点“确认”，评了就不能改（2026-12-12 用户定的）。
 * onReveal 有就显示“公布”（AI 说书的房主）。
 * 匿名，只有几个赞、几个踩：说书人公布以后大家都看得到数量，在按钮下面写一行小字，不放大（2026-12-12 用户要的）
 */
function RateHost({ onReveal }: { onReveal?: () => void }) {
  const pick = usePlayer((s) => s.ratePick)
  const closed = usePlayer((s) => !!s.room?.ended?.ratingClosed)
  const rating = usePlayer((s) => (s.room?.ended?.ratingClosed ? s.room.ended.rating : undefined))
  const host = usePlayer((s) => s.room?.host?.name)
  const [draft, setDraft] = useState<boolean | null>(null)
  const done = pick !== null
  const button = (up: boolean) => {
    const on = (done ? pick : draft) === up
    const Icon = up ? ThumbsUp : ThumbsDown
    return (
      <button
        aria-label={up ? t('点赞') : t('点踩')}
        disabled={closed || done}
        onClick={() => { setDraft(on ? null : up) }}
        style={{
          opacity: (closed || done) && !on ? 0.4 : 1,
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14,
          background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)',
        }}
      >
        <Icon size={20} strokeWidth={2.4} /><span style={rounded(16, 800)}>{up ? t('赞') : t('踩')}</span>
      </button>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--paper)', flexShrink: 0 }}>
      <div style={rounded(18, 900)}>{host ? t('给说书人 {name} 点赞或点踩', { name: host }) : t('给说书人点赞或点踩')}</div>
      {closed ? (done ? <div style={{ ...rounded(14, 700), opacity: 0.7, marginTop: -4 }}>{pick ? t('你匿名给说书人点了赞') : t('你匿名给说书人点了踩')}</div> : null)
        : done ? <div style={{ ...rounded(14, 700), opacity: 0.7, marginTop: -4 }}>{pick ? t('你匿名给说书人点了赞') : t('你匿名给说书人点了踩')}</div>
        : <div style={{ ...rounded(14, 700), opacity: 0.65, marginTop: -4 }}>{t('匿名的，确认后不能再改')}</div>}
      <div style={{ display: 'flex', gap: 10 }}>{button(true)}{button(false)}</div>
      {!closed && !done ? (
        <ConfirmButton disabled={draft === null} onClick={() => (draft !== null ? sent(rateHost(draft)) : false)}>
          {draft === null ? t('先选赞或踩') : draft ? t('确认点赞') : t('确认点踩')}
        </ConfirmButton>
      ) : null}
      {onReveal && !closed ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)', flex: 1 }}>{t('都评完，或者结束 10 分钟后自动公布')}</span>
          <STChoice selected onClick={onReveal}><span style={rounded(15, 800)}>{t('公布')}</span></STChoice>
        </div>
      ) : null}
      {rating ? <div style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{rating.up + rating.down ? t('说书人这局得到 {up} 个赞、{down} 个踩', { up: rating.up, down: rating.down }) : t('没有人评价')}</div> : null}
    </div>
  )
}
