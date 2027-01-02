// 电脑大屏（1240 宽以上）：左边一直放着导航（home/SideNav.tsx），剧本库、角色大全左边列表、右边详情。
// 窄一点的和 iPad（13 寸的横着有 1366 宽，用 hover 排除）是顶栏，手机是底部的标签栏
import { useSyncExternalStore } from 'react'

const mq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1240px) and (min-height: 560px) and (hover: hover)') : null
const subscribe = (cb: () => void) => { mq?.addEventListener('change', cb); return () => mq?.removeEventListener('change', cb) }
export const isDesktop = () => mq?.matches ?? false
export const useDesktop = () => useSyncExternalStore(subscribe, isDesktop, () => false)
