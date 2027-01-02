// 玩家页几个文件共用的样式和小常量（2026-12-21 从 PlayerApp.tsx 拆出来）
import { t } from '../i18n'
import type { RoomMessage } from '../net/protocol'
import { rounded } from '../ui/kit'

export const teamColor: Record<string, string> = {
  townsfolk: 'var(--townsfolk)', outsider: 'var(--outsider)', minion: 'var(--minion)', demon: 'var(--demon)',
  traveler: 'var(--traveler)', fabled: 'var(--fabled)',
}
export const teamName: Record<string, string> = {
  townsfolk: t('镇民'), outsider: t('外来者'), minion: t('爪牙'), demon: t('恶魔'), traveler: t('旅行者'), fabled: t('传奇角色'),
}
export const page: React.CSSProperties = {
  position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: 'var(--mainbg)', color: 'var(--ink)',
  paddingTop: 'max(14px, env(safe-area-inset-top))', paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
  // 电脑版中间留一栏（index.css），别的屏幕是 16
  paddingLeft: 'var(--page-pad, 16px)', paddingRight: 'var(--page-pad, 16px)',
}
/** 玩家页电脑版右边那一栏多宽 */
export const DOCK_WIDTH = 'clamp(400px, 30vw, 500px)'
/** 电脑、iPad 上不铺满，中间留一栏 */
export const column: React.CSSProperties = { paddingLeft: 'max(16px, calc(50% - 320px))', paddingRight: 'max(16px, calc(50% - 320px))' }
export const bigButton = (filled = true, disabled = false): React.CSSProperties => ({
  ...rounded(19, 900), width: '100%', padding: '15px 0', borderRadius: 16, textAlign: 'center',
  background: filled ? 'var(--ink)' : 'var(--panel2)', color: filled ? 'var(--paper)' : 'var(--ink)',
  opacity: disabled ? 0.35 : 1, flexShrink: 0,
})
/** 说书人现在会发的几种（以前的“全员同步”“手机投票”不再显示） */
export const KINDS: string[] = ['text', 'choose', 'role', 'ask', 'grimoire']
export const shownKind = (m: RoomMessage) => KINDS.includes(m.kind)
/** 说书人发来的阶段名是中文数据（game/phase.ts 的 phaseLabel），显示时用 phaseText */
export const SETUP_PHASE = '配版' // i18n-ignore 阶段名是数据，界面写“配板”，这里不能改
/** 座位页顶上那排按钮：图标加字 */
export const tabButton: React.CSSProperties = {
  flex: 1, minWidth: 0, height: 34, borderRadius: 11, background: 'var(--panel2)', color: 'var(--ink)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, ...rounded(14, 800), whiteSpace: 'nowrap', overflow: 'hidden',
}
export const headerButton: React.CSSProperties = {
  width: 36, height: 36, borderRadius: '50%', background: 'var(--panel2)', color: 'var(--ink)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
}
export const field: React.CSSProperties = {
  ...rounded(17, 700), width: '100%', padding: '12px 14px', borderRadius: 14, border: '1px solid var(--line)',
  background: 'var(--paper)', color: 'var(--ink)', outline: 'none',
}
