// 电脑上的快捷键（2026-12-30 用户要的）：数字键按顶栏的顺序打开页面，再按一下关掉，开着一个时按别的直接换过去。
// 正在打字、弹着确认框、配板、选角色时不管；新手教程里不开。Esc 等于点最上面那一页的关闭（带 data-close 的按钮）
import { useEffect } from 'react'
import { create } from 'zustand'
import { game, setGame, useGame } from '../game/store'
import { closeWhisperList, openWhisperList, useHost } from '../net/host'
import { settings } from '../settings/store'
import { addPlayer } from '../game/actions'
import { openSetup } from '../setup/setupDraft'
import { showLogTab } from '../game/logTab'
import { Page } from '../ui/Page'
import { mono, rounded } from '../ui/kit'
import { t } from '../i18n'
import { askGoDay, askGoNight } from './phaseSwitch'
import { resetTimer, timerElapsedNow, toggleTimer } from './timer'
import { NUDGE, nudgeTimer } from './nudgeTimer'
import { toggleCover } from '../ui/cover'
import { closeNightSheet, useNightSheet } from './NightSheet'

const useSheet = create(() => ({ open: false }))
export const openShortcuts = () => useSheet.setState({ open: true })
const closeSheet = () => useSheet.setState({ open: false })

const online = () => !!useHost.getState().code
/** 聊天开在小窗里：不算占着屏幕，按别的键不关它 */
const floating = () => { const h = useHost.getState(); return settings().chatFloat && h.showPanel && (h.chatList || !!h.openGroup || h.openWatch || (h.chatSeat >= 0 && !h.chatInPanel)) }

/** 数字键打开的页面：现在开着没有、打开、关掉 */
const SCREENS: Record<string, { on: () => boolean; open: () => void; close: () => void }> = {
  1: { on: () => game().showAIAdvisor, open: () => setGame({ showAIAdvisor: true }), close: () => setGame({ showAIAdvisor: false }) },
  2: { on: () => game().showAllCharacterInfos, open: () => setGame({ showAllCharacterInfos: true }), close: () => setGame({ showAllCharacterInfos: false }) },
  3: { on: () => game().showConversation, open: () => setGame({ showConversation: true }), close: () => setGame({ showConversation: false }) },
  4: {
    on: () => (online() ? useHost.getState().showPanel && useHost.getState().chatList : game().showNotepad),
    open: () => (online() ? openWhisperList() : setGame({ showNotepad: true })),
    close: () => { closeWhisperList(); setGame({ showNotepad: false }) },
  },
  5: { on: () => game().showMenu, open: () => setGame({ showMenu: true }), close: () => setGame({ showMenu: false }) },
  6: {
    on: () => useHost.getState().showPanel && !useHost.getState().chatList && !floating(),
    open: () => useHost.setState({ showPanel: true }),
    close: () => useHost.setState({ showPanel: false, chatList: false, chatSeat: -1, openGroup: '', openWatch: false }),
  },
  7: { on: () => game().showSettings, open: () => setGame({ showSettings: true }), close: () => setGame({ showSettings: false, predefinedTags: settings().notepadTags }) },
}

function closeAll() {
  closeSheet(); closeNightSheet()
  for (const [k, s] of Object.entries(SCREENS)) if (s.on() && !(k === '4' && floating())) s.close()
}

/** 配板、选角色、选标记这些页面开着：数字键不把它们换掉，免得选到一半丢了 */
const picking = () => {
  const s = game()
  return s.showSetup || s.selectNewCharacter || s.selectNewReminder || s.showBluffs || s.showFabledCharactersSelection || s.showEndReview || s.showArchive || s.showAIPostDraw
}

/** 点最上面那一页的关闭按钮：被别的页面盖住的不算 */
function pressClose(): boolean {
  for (const el of [...document.querySelectorAll<HTMLElement>('[data-close]')].reverse()) {
    const r = el.getBoundingClientRect(), hit = r.width ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null
    if (hit && el.contains(hit)) { el.click(); return true }
  }
  return false
}

const typing = (el: Element | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

/** 按了一个键：用上了返回 true */
export function pressKey(key: string): boolean {
  if (key === 'Escape') {
    if (typing(document.activeElement)) { (document.activeElement as HTMLElement).blur(); return true }
    if (game().showMenu) { setGame({ showMenu: false }); return true }
    return pressClose()
  }
  if (typing(document.activeElement) || document.querySelector('[data-alert-host]')) return false
  if (key === '?' || key === '？') { useSheet.setState((s) => ({ open: !s.open })); return true }
  const screen = Object.hasOwn(SCREENS, key) ? SCREENS[key] : undefined
  if (screen) {
    if (picking()) return false
    const on = screen.on()
    closeAll()
    if (!on) screen.open(); else if (screen.on()) screen.close()
    return true
  }
  const s = game()
  if (picking()) return false
  // 字母键和官方魔典一样（2026-12-30 用户要的，四种摆法都一样）：H 隐藏、R 能力表、N 夜晚顺序表、V 投票记录、L 传奇角色、C 房间、I 发角色、Q 昼夜、A 加座位，配板时 O 分配角色。
  // 官方的 J（玩家加入）、P（选剧本）这里没有对应的
  if (key === 'h') { toggleCover(); return true }
  if (key === 'r') return pressKey('2')
  if (key === 'c') return pressKey('6')
  if (key === 'n') {
    const open = !useNightSheet.getState().open
    closeAll()
    useNightSheet.setState({ open })
    return true
  }
  if (key === 'l') { closeAll(); setGame({ showFabledCharactersSelection: true }); return true }
  if (key === 'v') {
    const on = game().showConversation
    closeAll()
    if (!on) { showLogTab('noms'); setGame({ showConversation: true }) }
    return true
  }
  // 只打开发角色的页面，发不发还要点
  if (key === 'i' && online()) { closeAll(); useHost.setState({ showPanel: true, openDeal: true }); return true }
  // 开局后加的是中途来的旅行者，点新座位选角色；加错了有“撤销”
  if (key === 'a' && !s.gameWinner) { addPlayer(); return true }
  if (key === 'o' && s.gameState === 0) { closeAll(); openSetup(); return true }
  if (s.gameState === 0 || s.gameWinner) return false
  if (key === ' ') {
    // 倒计时到点了和点计时器一样，归零
    const { countdownSeconds } = settings()
    if (countdownSeconds > 0 && timerElapsedNow() >= countdownSeconds) resetTimer(); else toggleTimer()
  } else if (key === '+' || key === '=') nudgeTimer(NUDGE)
  else if (key === '-' || key === '_') nudgeTimer(-NUDGE)
  else if (key === 'q') { if (s.gameState === 2) askGoNight(); else askGoDay() } else return false
  return true
}

export function TownShortcuts() {
  const open = useSheet((s) => s.open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      // 用 Tab 键选中了按钮的，空格是按那个按钮
      if (e.key === ' ' && document.activeElement?.matches('button:focus-visible, a:focus-visible')) return
      if (pressKey(e.key.length === 1 ? e.key.toLowerCase() : e.key)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); closeSheet() }
  }, [])
  return open ? <ShortcutSheet /> : null
}

function ShortcutSheet() {
  const room = useHost((s) => !!s.code)
  const setup = useGame((s) => s.gameState === 0)
  const groups: [string, string][][] = [
    [
      ['H', t('遮挡、显示魔典')], ['R', t('角色能力')], ['N', t('夜晚顺序')], ['Q', t('入夜、天亮')], ['V', t('提名和投票记录')], ['L', t('加入传奇角色')], ['C', t('联机房间')],
      ...(room ? [['I', t('发角色')]] as [string, string][] : []),
      ['A', t('增加一人')], ...(setup ? [['O', t('配板')]] as [string, string][] : []),
    ],
    [
      ['1', t('AI 助手')], ['2', t('角色能力')], ['3', t('记录')], ['4', room ? t('私信') : t('记事本')], ['5', t('更多')], ['6', t('联机房间')], ['7', t('设置')],
      [t('空格'), t('计时器开始、暂停')], ['+ −', t('倒计时加减 {n} 秒', { n: NUDGE })], ['Esc', t('关闭当前页面')],
    ],
  ]
  return (
    <Page title={t('快捷键')} zIndex={1100} width={620} height="auto" onClose={closeSheet} bodyStyle={{ padding: '8px 20px 12px' }}>
      <div style={{ display: 'flex', gap: 28 }}>
        {groups.map((rows, i) => (
          <div key={i} style={{ flex: '1 1 0', minWidth: 0 }}>
            {rows.map(([key, name]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '7px 0' }}>
                <kbd style={{ ...mono(15, 700), minWidth: 32, height: 32, boxSizing: 'border-box', padding: '0 9px', borderRadius: 9, background: 'var(--panel2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{key}</kbd>
                <span style={rounded(16, 700)}>{name}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Page>
  )
}
