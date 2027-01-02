// 游戏结束后自动弹出的投票：先评选 MVP，再评价说书人，一页一件事（投完的、公布了的跳过）。结算页里的两张卡片还在，
// 但在输赢和合影下面，很多人滑不到就走了（2027-01 查过 36 局，MVP 平均只有六成的人投），所以单独弹出来
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Crown, ThumbsDown, ThumbsUp } from 'lucide-react'
import { LazyAvatar, LazyLook } from '../account/LazyAvatar'
import { dressed } from '../account/crowd'
import { inkOf } from '../game/teams'
import { t } from '../i18n'
import { rateHost, usePlayer, voteMvp } from '../net/player'
import { ConfirmButton, seatName, type MvpSeat } from '../online/MvpCard'
import { CloseButton } from '../ui/ActionSheet'
import { useBackLayer } from '../ui/backLayer'
import { CachedImage } from '../ui/CachedImage'
import { useScreenCompact } from '../ui/compact'
import { rounded } from '../ui/kit'
import { sent } from './sent'

type Step = 'mvp' | 'host'
/** 先看清输赢再弹 */
const WAIT = 2600
/** 这几局已经弹过（关掉了）：切到别的页再回来不重复弹，只留底部那条 */
const seen = new Set<string>()
const small: React.CSSProperties = { ...rounded(14, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)', lineHeight: 1.4 }

/** 还能投的。结束后才坐下的没打这局，不投 */
function useSteps(canVote: boolean): Step[] {
  const ended = usePlayer((s) => s.room?.ended)
  const mvp = usePlayer((s) => s.mvpPick), rate = usePlayer((s) => s.ratePick)
  if (!canVote || !ended) return []
  return [
    ...(ended.mvp && ended.mvp.total > 0 && !ended.mvp.winners && mvp === null ? ['mvp' as const] : []),
    ...(!ended.ratingClosed && rate === null ? ['host' as const] : []),
  ]
}

/** 放在结算页最后：到点自动弹出；关掉了没投完，底部一直留着一条 */
export function EndVote({ id, canVote, seats }: { /** 哪一局 */ id: string; canVote: boolean; seats: MvpSeat[] }) {
  const steps = useSteps(canVote), any = steps.length > 0
  const [open, setOpen] = useState(false)
  const [skip, setSkip] = useState<Step[]>([])
  const [shown, setShown] = useState(() => seen.has(id))
  useEffect(() => {
    if (!any || seen.has(id)) return
    const timer = window.setTimeout(() => { seen.add(id); setShown(true); setOpen(true) }, WAIT)
    return () => window.clearTimeout(timer)
  }, [any, id])
  const step = steps.find((s) => !skip.includes(s))
  // 投完、跳过最后一件就收起来
  useEffect(() => { if (open && !step) setOpen(false) }, [open, step])
  if (!any) return null
  return (
    <>
      {shown ? (
        <button data-end-vote="bar" onClick={() => { setSkip([]); setOpen(true) }} style={{
          position: 'sticky', bottom: 0, zIndex: 3, display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 54, padding: '10px 16px', borderRadius: 18, flexShrink: 0, textAlign: 'left',
          background: 'var(--ink)', color: 'var(--paper)', boxShadow: '0 6px 18px rgba(0,0,0,.28)',
        }}>
          {steps[0] === 'mvp' ? <Crown size={22} strokeWidth={2.4} /> : <ThumbsUp size={20} strokeWidth={2.4} />}
          <span style={{ ...rounded(17, 900), flex: 1 }}>{steps.length > 1 ? t('评选 MVP、评价说书人') : steps[0] === 'mvp' ? t('评选本局 MVP') : t('评价说书人')}</span>
          <ChevronRight size={20} strokeWidth={2.6} />
        </button>
      ) : null}
      {open && step ? <VoteSheet key={step} step={step} seats={seats} onSkip={() => setSkip([...skip, step])} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

/** 手机上铺满，大屏居中一张 */
function VoteSheet({ step, seats, onSkip, onClose }: { step: Step; seats: MvpSeat[]; onSkip: () => void; onClose: () => void }) {
  const compact = useScreenCompact()
  const ended = usePlayer((s) => s.room?.ended), host = usePlayer((s) => s.room?.host)
  const [seat, setSeat] = useState<number | null>(null)
  const [up, setUp] = useState<boolean | null>(null)
  useBackLayer(true, onClose)
  const mvp = step === 'mvp', title = mvp ? t('评选本局 MVP') : t('评价说书人')
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'var(--sheetdim)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'st-fade .18s ease-out' }}>
      <div role="dialog" aria-label={title} data-end-vote={step} style={{
        display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box', background: 'var(--mainbg)', color: 'var(--ink)', animation: 'st-rise .28s cubic-bezier(.2,.8,.2,1)',
        ...(compact ? { width: '100%', height: '100%', padding: 'max(14px, env(safe-area-inset-top)) 16px max(14px, env(safe-area-inset-bottom))' } : { width: 560, maxHeight: '88%', borderRadius: 28, padding: 20 }),
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={rounded(26, 900)}>{title}</div>
            <div style={small}>{mvp ? t('可以投自己，确认后不能再改') : t('匿名的，确认后不能再改')}</div>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        {mvp ? <MvpGrid seats={seats} pick={seat} onPick={setSeat} /> : <HostRate name={host?.name} avatar={host?.avatar} up={up} onPick={setUp} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
          {mvp
            ? <ConfirmButton disabled={seat === null} onClick={() => (seat !== null ? sent(voteMvp(seat)) : false)}>{seat === null ? t('先选一名玩家') : t('确认投给 {seat}', { seat: seatName(seat, seats[seat]) })}</ConfirmButton>
            : <ConfirmButton disabled={up === null} onClick={() => (up !== null ? sent(rateHost(up)) : false)}>{up === null ? t('先选赞或踩') : up ? t('确认点赞') : t('确认点踩')}</ConfirmButton>}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
            <span style={small}>{mvp && ended?.mvp ? t('已投 {voted}/{total}', { voted: ended.mvp.voted, total: ended.mvp.total }) : ''}</span>
            <button onClick={onSkip} style={{ ...rounded(15, 800), padding: '9px 4px', color: 'color-mix(in srgb, currentColor 65%, transparent)' }}>{t('跳过')}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const cut: React.CSSProperties = { maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }

/** 全桌的人：头像、角色、昵称 */
function MvpGrid({ seats, pick, onPick }: { seats: MvpSeat[]; pick: number | null; onPick: (seat: number | null) => void }) {
  // 人少头像就大一点；12 个人以上一排四个，小屏上也看得全
  const many = seats.length > 12, size = many ? 46 : seats.length > 9 ? 52 : 70
  return (
    <div className="scroll-hidden" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${many ? 78 : 100}px, 1fr))`, gridAutoRows: 'min-content', gap: 8 }}>
      {seats.map((s, i) => {
        const on = pick === i
        return (
          <button key={i} aria-pressed={on} onClick={() => onPick(on ? null : i)} style={{
            position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, minWidth: 0, padding: '12px 4px 9px', borderRadius: 18,
            background: on ? 'var(--ink)' : 'var(--paper)', color: on ? 'var(--paper)' : 'var(--ink)',
          }}>
            <span style={{ ...rounded(14, 900), position: 'absolute', left: many ? 7 : 10, top: 6 }}>{i + 1}</span>
            <span style={{ position: 'relative', display: 'flex', /* 头像框比头像大一圈 */ marginBottom: 11 }}>
              <LazyAvatar avatar={s.avatar} name={s.nick || String(i + 1)} size={size} />
              {s.role?.icon ? <span style={{ position: 'absolute', right: many ? -9 : -12, bottom: -5, display: 'flex', padding: 2, borderRadius: '50%', background: 'var(--panel2)' }}><CachedImage url={s.role.icon} size={26} /></span> : null}
            </span>
            <span style={{ ...rounded(many ? 13.5 : 15, 800), ...cut }}>{s.nick || t('{n}号', { n: i + 1 })}</span>
            {s.role?.name ? <span style={{ ...rounded(12.5, 800), ...cut, color: on ? 'inherit' : inkOf(s.role.evil ? 'var(--demon)' : 'var(--townsfolk)') }}>{s.role.name}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

/** 说书人本人和两个大按钮 */
function HostRate({ name, avatar, up, onPick }: { name?: string; avatar?: string; up: boolean | null; onPick: (up: boolean | null) => void }) {
  return (
    <div className="scroll-hidden" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'safe center', gap: 14 }}>
      {dressed(avatar) ? <LazyLook code={avatar} size={190} radius={24} live /> : <LazyAvatar avatar={avatar} name={name || t('说书人')} size={120} />}
      <div style={{ ...rounded(22, 900), ...cut }}>{name || t('说书人')}</div>
      <div style={{ display: 'flex', gap: 12, width: '100%' }}>
        {[true, false].map((v) => {
          const on = up === v, Icon = v ? ThumbsUp : ThumbsDown
          return (
            <button key={String(v)} aria-pressed={on} onClick={() => onPick(on ? null : v)} style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, height: 108, borderRadius: 22,
              background: on ? 'var(--ink)' : 'var(--paper)', color: on ? 'var(--paper)' : 'var(--ink)',
            }}><Icon size={36} strokeWidth={2.2} /><span style={rounded(18, 900)}>{v ? t('赞') : t('踩')}</span></button>
          )
        })}
      </div>
    </div>
  )
}
