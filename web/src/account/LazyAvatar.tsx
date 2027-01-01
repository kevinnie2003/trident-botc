// 房间里（玩家列表、三叉戟联机面板、私信列表）和进房间页好友那里显示的头像（没挑的是名字第一个字）：头像的图用到时才下载，下载好之前留一块同样大的空位，免得名字跳来跳去
import type { ComponentProps, ReactNode } from 'react'
import { lazyPart } from '../ui/lazyPart'
import type { DeathScene } from './DeathScene'
import type { Sticker, StickerGrid } from './Sticker'
import type { DayTown, HungTeller, MoveTray, NightTown, RoundTown, SleepTown } from './TownStage'
import type { LookCrowd, MvpStage } from './LookCrowd'
import type { PlaceRoom } from '../remote/PlaceRoom'
import type { Ducks, Fireworks, PairScene } from './GiftScenes'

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
const gifts = () => import('./GiftScenes')
export const LazyFireworks = lazyPart<ComponentProps<typeof Fireworks>>(() => gifts().then((m) => m.Fireworks), { silent: true })
export const LazyDucks = lazyPart<ComponentProps<typeof Ducks>>(() => gifts().then((m) => m.Ducks), { silent: true })
export const LazyPairScene = lazyPart<ComponentProps<typeof PairScene>>(() => gifts().then((m) => m.PairScene), { silent: true })
/** 白天的小镇、提名投票、入夜睡觉（TownStage.tsx），表情包（Sticker.tsx） */
const town = () => import('./TownStage')
const blank = <div style={{ flex: 1, borderRadius: 20, background: 'var(--panel2)' }} />
export const LazyDayTown = lazyPart<ComponentProps<typeof DayTown>>(() => town().then((m) => m.DayTown), { silent: true, fallback: () => blank })
export const LazyRoundTown = lazyPart<ComponentProps<typeof RoundTown>>(() => town().then((m) => m.RoundTown), { fallback: () => blank })
export const LazyNightTown = lazyPart<ComponentProps<typeof NightTown>>(() => town().then((m) => m.NightTown), { silent: true, fallback: () => blank })
export const LazySleepTown = lazyPart<ComponentProps<typeof SleepTown>>(() => town().then((m) => m.SleepTown), { silent: true })
/** 线上局的地点（remote/PlaceRoom.tsx） */
export const LazyPlaceRoom = lazyPart<ComponentProps<typeof PlaceRoom>>(() => import('../remote/PlaceRoom').then((m) => m.PlaceRoom), { fallback: () => blank })
export const LazyHungTeller = lazyPart<ComponentProps<typeof HungTeller>>(() => town().then((m) => m.HungTeller), { silent: true })
export const LazyMoves = lazyPart<ComponentProps<typeof MoveTray>>(() => town().then((m) => m.MoveTray), { silent: true })
export const LazySticker = lazyPart<ComponentProps<typeof Sticker>>(() => import('./Sticker').then((m) => m.Sticker), { silent: true, fallback: ({ size }) => <span style={{ width: size, height: size * 1.04, flexShrink: 0 }} /> })
export const LazyStickerGrid = lazyPart<ComponentProps<typeof StickerGrid>>(() => import('./Sticker').then((m) => m.StickerGrid), { silent: true, fallback: () => <div style={{ height: 250 }} /> })
export const loadDeathScene = () => import('./DeathScene')
/** 死亡动画。没下载下来就显示 fallback（卡片里的名单），不能因为图没到就不说谁死了 */
export const lazyDeathScene = (list: (p: ComponentProps<typeof DeathScene>) => ReactNode) => lazyPart<ComponentProps<typeof DeathScene>>(() => loadDeathScene().then((m) => m.DeathScene), { silent: true, fallback: list })
