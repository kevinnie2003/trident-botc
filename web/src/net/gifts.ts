// 正在飞的道具：中转广播来一个就放进来，画完自己拿掉（ui/GiftLayer.tsx 画）。不存、不记进记录
import { create } from 'zustand'
import type { Gift } from './protocol'

/** 一个道具从飞出去到落下、消失一共多久 */
export const GIFT_MS = 3_200
/** 同时最多画几个，多的丢掉，免得一桌人一起扔时手机卡 */
const MAX_FLYING = 8

export const useGifts = create<{ list: Gift[] }>(() => ({ list: [] }))

export function showGift(gift: Gift) {
  if (document.visibilityState !== 'visible' || useGifts.getState().list.length >= MAX_FLYING) return
  useGifts.setState((s) => ({ list: [...s.list, gift] }))
  window.setTimeout(() => useGifts.setState((s) => ({ list: s.list.filter((x) => x.id !== gift.id) })), GIFT_MS)
}
