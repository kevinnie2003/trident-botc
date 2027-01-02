// 入座以后的页面外框：座位号和昵称、上面一排按钮、铺满的小镇、我的角色、私信群聊笔记。普通联机和 AI 说书用同一个，改一处两边都变，
// 各自只给中间的内容和自己多出来的按钮
import type { ReactNode } from 'react'
import { defaultSetup } from '../game/defaultSetup'
import { teamInk, teamShortName } from '../game/teams'
import { usePlayer } from '../net/player'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { PushButton, StatusDot, StatusText } from './bars'
import { GroupButton } from './groups'
import { bigButton, DOCK_WIDTH, page, SETUP_PHASE, tabButton, teamName } from './styles'
import { TownBackdrop } from './TownBackdrop'
import { useMyPlace } from '../remote/useRemote'

export type Quick = 'whisper' | 'group' | 'notes'

/** 按钮右上角的小点：有没看过的 */
export const NewDot = ({ at = [8, 9] }: { at?: [number, number] }) => <span style={{ position: 'absolute', top: at[0], right: at[1], width: 7, height: 7, borderRadius: '50%', background: 'var(--ink)', opacity: 0.75 }} />

/** 上面那排的一个按钮：图标加字 */
export function SeatTab({ icon, label, aria, dot, tour, onClick }: { icon: string; label: string; aria?: string; dot?: boolean; tour?: string; onClick: () => void }) {
  return (
    <button data-tour={tour} aria-label={aria} onClick={onClick} className="player-tab" style={{ ...tabButton, position: 'relative' }}>
      <SFIcon name={icon} size={18} /><span>{label}</span>{dot ? <NewDot /> : null}
    </button>
  )
}

const FOUR = ['townsfolk', 'outsider', 'minion', 'demon']
/** 顶栏中间：场上活着几个（用户 2026-12-31 要的），开局后一直看得到。说书人还没同步死活时算全活 */
function AliveCount() {
  const total = usePlayer((s) => (s.room?.ended || !s.room?.phase || s.room.phase === SETUP_PHASE ? 0 : s.room.seats.length))
  const dead = usePlayer((s) => s.room?.seats.filter((_, i) => s.room?.alive?.[i] === false).length ?? 0)
  return total ? (
    <div role="group" className="seat-alive" aria-label={t('存活 {n} 人', { n: total - dead })} style={{ flexShrink: 0, textAlign: 'center', lineHeight: 1.1 }}>
      <div style={{ ...rounded(17, 900), fontVariantNumeric: 'tabular-nums' }}>{total - dead}<span style={{ fontSize: 13, color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>/{total}</span></div>
      <div style={{ ...rounded(11, 700), whiteSpace: 'nowrap' }}>{t('存活')}</div>
    </div>
  ) : null
}

/** 顶栏中间：这个人数的默认配置，几个镇民、外来者、爪牙、恶魔（用户 2026-12-31 要的，不用点进“玩家”看）。窄的手机上类型只写一个字 */
function SetupCounts() {
  const total = usePlayer((s) => (s.room?.ended ? 0 : s.room?.seats.length ?? 0)), travelers = usePlayer((s) => s.script?.travelerSeats ?? 0)
  const setup = defaultSetup(total - travelers)
  return setup ? (
    <div role="group" aria-label={t('默认配置')} className="seat-setup" style={{ display: 'flex', flexShrink: 0, textAlign: 'center', lineHeight: 1.1 }}>
      {FOUR.map((team, i) => (
        <div key={team} style={{ color: teamInk(team) }}>
          <div style={{ ...rounded(17, 900), fontVariantNumeric: 'tabular-nums' }}>{setup[i]}</div>
          <div style={{ ...rounded(11, 700), whiteSpace: 'nowrap' }}><span className="long">{teamName[team]}</span><span className="short" aria-hidden>{teamShortName(team)}</span></div>
        </div>
      ))}
    </div>
  ) : null
}

export function SeatPage({ town, seat, name, line, corner, tabs, quick, fresh, mark, onOpen, role, layers, dock, children }: {
  /** 底下铺小镇：没有要看、要答的时候 */ town: boolean
  seat: number; name: string
  /** 名字下面那一行 */ line: ReactNode; /** 右上角 */ corner?: ReactNode; tabs: ReactNode
  /** 私信、群聊、笔记放哪：正在看信息、回答时放到上面 */ quick: 'top' | 'bottom' | null
  /** 私信有新的 */ fresh?: boolean; /** 私信按钮上另外画的 */ mark?: ReactNode; onOpen: (what: Quick) => void
  /** 我的角色那一条 */ role?: ReactNode; /** 盖在上面的页面 */ layers?: ReactNode; /** 电脑版右边一直放着的那一栏（SeatDock），有它就没有下面那排按钮 */ dock?: ReactNode; children: ReactNode
}) {
  const night = usePlayer((s) => !!s.room?.night), place = useMyPlace()
  const top = <>{tabs}<PushButton /></>
  const body = (
    <>
      {/* 线上局：在地点里就不画小镇 */}
      {town && !place ? <TownBackdrop night={night} /> : null}
      <div className={town && !place ? 'on-town' : undefined} style={{ display: 'contents' }}>
        <div className="seat-head" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {seat >= 0 ? <div style={{
            width: 36, height: 36, borderRadius: '50%', background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center', ...rounded(19, 900),
          }}>{seat + 1}</div> : null}
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.15 }}>
            {/* 座位号已经在左边圆圈里，这里只写昵称；没填昵称才写几号 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ ...rounded(17, 900), minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name || t('{n}号', { n: seat + 1 })}</span>
              <StatusDot short />
            </div>
            {/* 阶段、房间号放第二行；放不下就换行，不截成“…”。连接状态的点跟在昵称后面，出了问题才在这一行写字 */}
            <div style={{ ...rounded(13, 700), display: 'flex', gap: '0 8px', alignItems: 'center', flexWrap: 'wrap', whiteSpace: 'nowrap' }}>{line}<StatusText /></div>
          </div>
          <AliveCount />
          <SetupCounts />
          {dock ? <div className="seat-tabs-inline">{top}</div> : null}
          {corner}
        </div>
        {dock ? null : <div data-tour="player-tabs" style={{ display: 'flex', gap: 6, flexShrink: 0 }}>{top}</div>}
        {quick === 'top' && !dock ? (
          <div style={{ display: 'flex', gap: 6, flexShrink: 0, marginTop: -2 }}>
            <SeatTab icon="bubble.left.and.bubble.right" label={t('私信')} aria={fresh ? t('私信说书人，有新消息') : t('私信说书人')} dot={fresh} onClick={() => onOpen('whisper')} />
            <GroupButton tab onClick={() => onOpen('group')} />
            <SeatTab icon="pencil" label={t('笔记')} onClick={() => onOpen('notes')} />
          </div>
        ) : null}
        {children}
        {role}
        {/* 群聊按钮人人都有，没被拉群的点进去是空的：免得有群聊按钮的人（比如邪恶阵营）被人看出来 */}
        {quick === 'bottom' && !dock ? (
          <div data-tour="player-actions" style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button data-tour="whisper-button" style={{ ...bigButton(false), flex: 1.5, position: 'relative', padding: '15px 4px' }} onClick={() => onOpen('whisper')}>{t('私信说书人')}{mark}{fresh ? <NewDot /> : null}</button>
            <GroupButton onClick={() => onOpen('group')} />
            <button data-tour="notes-button" style={{ ...bigButton(false), flex: 1, padding: '15px 4px' }} onClick={() => onOpen('notes')}>{t('笔记')}</button>
          </div>
        ) : null}
      </div>
    </>
  )
  // 留空的百分比按整个窗口的宽度算，有右边那栏时要先减掉它
  const side = dock ? `max(16px, calc((100% - ${DOCK_WIDTH}) / 2 - 390px))` : page.paddingLeft
  // 有没有右边那栏，外面的结构都一样：拖窗口大小时选了一半的不会丢。
  // 有的时候左边单独一层（zIndex 1）：长按看角色、去私聊这些铺满屏幕的从里面弹出来，要盖得住右边那栏
  return (
    <div style={{ ...page, paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0, flexDirection: 'row' }}>
      <div style={{
        position: 'relative', zIndex: dock ? 1 : undefined, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8,
        paddingTop: dock ? 14 : 'max(10px, env(safe-area-inset-top))', paddingBottom: page.paddingBottom, paddingLeft: side, paddingRight: side,
      }}>{body}</div>
      {dock}
      {layers}
    </div>
  )
}

/** 名字下面那一行里的阶段、房间号 */
export function SeatLine({ phase, code, children }: { phase?: string; code: string; children?: ReactNode }) {
  return (
    <>
      {phase ? <span style={{ ...rounded(13, 800), color: 'color-mix(in srgb, currentColor 80%, transparent)' }}>{phase}</span> : null}
      <span style={{ color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('房间 {code}', { code })}</span>
      {children}
    </>
  )
}
