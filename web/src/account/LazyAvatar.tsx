// 房间里（玩家列表、三叉戟联机面板、私信列表）和进房间页好友那里显示的头像（没挑的是名字第一个字）：头像的图用到时才下载，下载好之前留一块同样大的空位，免得名字跳来跳去
import { lazyPart } from '../ui/lazyPart'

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
