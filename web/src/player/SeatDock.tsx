// 玩家页电脑版（用户 2027-01-01 要的）：左边是小镇，右边一直放着一栏，私信、群聊、笔记、玩家、角色切换着看，不用一页页盖上来。
// 里面就是手机上点开的那几页，不给 onClose 就没有关闭按钮、不算盖了一层。新手教程照手机的排法
import { useState, type ReactNode } from 'react'
import { isPlayerDemo } from '../net/playerDemo'
import { NarrowBox } from '../ui/compact'
import { useDesktop } from '../ui/desktop'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { useGroupUnread } from './groups'
import { NewDot } from './SeatPage'
import { DOCK_WIDTH, tabButton } from './styles'

const TABS = { whisper: ['bubble.left.and.bubble.right', t('私信##标签')], group: ['person.2.crop.square.stack', t('群聊##标签')], notes: ['pencil', t('笔记')], players: ['person.2', t('玩家')], roles: ['doc.on.doc', t('角色')], log: ['list.bullet.clipboard', t('记录')] } as const
export type DockTab = keyof typeof TABS
/** 上次停在哪一页，记在这台电脑上 */
const KEY = 'RoomDockTab'
const saved = (): DockTab => { try { const v = localStorage.getItem(KEY) ?? ''; return v in TABS ? (v as DockTab) : 'notes' } catch { return 'notes' } }

/** off：结算页、还没看自己的角色时没有这一栏 */
export function useSeatDock(off: boolean) {
  const wide = useDesktop(), [tab, setTab] = useState(saved)
  const show = (v: DockTab) => { setTab(v); try { localStorage.setItem(KEY, v) } catch { /* 存不了就算了 */ } }
  return { on: wide && !off && !isPlayerDemo(), tab, show }
}

export function SeatDock({ tabs, tab, onTab, fresh, children }: { tabs: readonly DockTab[]; tab: DockTab; onTab: (v: DockTab) => void; /** 私信有新的 */ fresh?: boolean; children: ReactNode }) {
  const unread = Object.values(useGroupUnread(0)).some((n) => n > 0)
  return (
    <aside style={{ width: DOCK_WIDTH, flexShrink: 0, display: 'flex', flexDirection: 'column', background: 'var(--mainbg)', borderLeft: '1px solid var(--line)' }}>
      <div role="tablist" className="seat-dock-tabs" style={{ display: 'flex', gap: 6, padding: '14px 16px 0', flexShrink: 0 }}>
        {tabs.map((v) => {
          const on = tab === v, dot = !on && (v === 'whisper' ? fresh : v === 'group' && unread)
          return (
            <button key={v} role="tab" aria-selected={on} aria-label={dot ? `${TABS[v][1]} · ${t('有新消息')}` : undefined} onClick={() => onTab(v)} className="player-tab" style={{ ...tabButton, height: 38, position: 'relative', ...(on ? { background: 'var(--ink)', color: 'var(--paper)' } : null) }}>
              <SFIcon name={TABS[v][0]} size={17} /><span>{TABS[v][1]}</span>{dot ? <NewDot at={[5, 5]} /> : null}
            </button>
          )
        })}
      </div>
      {/* contain：里面的页面都是铺满屏幕的写法（position: fixed），在这里只铺满这一栏 */}
      <div role="tabpanel" style={{ position: 'relative', flex: 1, minHeight: 0, contain: 'strict' }}>
        <NarrowBox.Provider value={true}>{children}</NarrowBox.Provider>
      </div>
    </aside>
  )
}
