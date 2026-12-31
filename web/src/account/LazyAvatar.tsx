// 房间里（玩家列表、三叉戟联机面板、私信列表）和进房间页好友那里显示的头像（没挑的是名字第一个字）：头像的图用到时才下载，下载好之前留一块同样大的空位，免得名字跳来跳去
import type { ComponentProps, ReactNode } from 'react'
import { lazyPart } from '../ui/lazyPart'
import type { DeathScene } from './DeathScene'
import type { Duelists, GiftTarget, LookCrowd, MvpStage } from './LookCrowd'

export const LazyAvatar = lazyPart<{ avatar?: string; name: string; size: number }>(() => import('./avatars').then((m) => m.Avatar), {
  // 没下载下来就一直留着空位：不能因为一个头像刷新页面、换成出错页
  silent: true,
  fallback: ({ size }) => <span style={{ width: size, height: size, flexShrink: 0 }} />,
})
/** 头像放大到全屏 */
export const LazyZoom = lazyPart<{ avatar?: string | null; name: string; onClose: () => void }>(() => import('./AvatarZoom').then((m) => m.AvatarZoom), { silent: true })
/** 装扮的全身，同样用到才下载 */
export const LazyLook = lazyPart<{ code: string; size: number; radius?: number; live?: boolean }>(() => import('./LookFigure').then((m) => m.LookFigure), {
  silent: true,
  fallback: ({ size, radius }) => <span style={{ width: size, height: (size ?? 0) * 1.43, borderRadius: radius, background: 'var(--panel2)', flexShrink: 0 }} />,
})
/** 对局里穿着装扮出场的几处（LookCrowd.tsx）。没下载下来就不画 */
const crowd = () => import('./LookCrowd')
export const LazyCrowd = lazyPart<ComponentProps<typeof LookCrowd>>(() => crowd().then((m) => m.LookCrowd), { silent: true, fallback: ({ fill }) => <div style={fill ? { flex: 1 } : { height: 260, borderRadius: 20, background: 'var(--panel2)', flexShrink: 0 }} /> })
export const LazyMvpStage = lazyPart<ComponentProps<typeof MvpStage>>(() => crowd().then((m) => m.MvpStage), { silent: true, fallback: ({ children }) => <div style={{ minHeight: 330, borderRadius: 16, background: '#15131c', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 6, padding: '14px 16px', boxSizing: 'border-box' }}>{children}</div> })
export const LazyDuelists = lazyPart<ComponentProps<typeof Duelists>>(() => crowd().then((m) => m.Duelists), { silent: true, fallback: () => <div style={{ height: 176, borderRadius: 20, background: 'var(--panel2)', flexShrink: 0 }} /> })
export const LazyGiftTarget = lazyPart<ComponentProps<typeof GiftTarget>>(() => crowd().then((m) => m.GiftTarget), { silent: true })
export const loadDeathScene = () => import('./DeathScene')
/** 死亡动画。没下载下来就显示 fallback（卡片里的名单），不能因为图没到就不说谁死了 */
export const lazyDeathScene = (list: (p: ComponentProps<typeof DeathScene>) => ReactNode) => lazyPart<ComponentProps<typeof DeathScene>>(() => loadDeathScene().then((m) => m.DeathScene), { silent: true, fallback: list })
