// 正在飞的道具：中转广播来一个就放进来，画完自己拿掉（ui/GiftLayer.tsx 画）。不存、不记进记录
import { create } from 'zustand'
import { settings } from '../settings/store'
import { type Gift, type GiftKind, INVITE_MS, INVITES } from './protocol'

/** 一个道具从飞出去到落下、消失一共多久 */
export const GIFT_MS = 2_400
/** 从飞出去到砸中 */
export const GIFT_FLY = 620
const LONG: Partial<Record<GiftKind, number>> = { fireworks: 5_600, meteor: 3_600, ducks: 6_400, ball: 3_600, highfive: 3_200, cheers: 3_400, duel: 4_600 }
export const giftMs = (what: GiftKind) => LONG[what] ?? GIFT_MS
/** 药水把人变成什么样，变多久（用户 2026-12-31 定的 30 秒左右） */
export const SPELLS: readonly GiftKind[] = ['frog', 'shrink', 'bighead']
export const SPELL_MS = 30_000
/** 同时最多画几个，多的丢掉，免得一桌人一起扔时手机卡 */
const MAX_FLYING = 3

export const useGifts = create<{ list: Gift[]; /** 等着对方回应的 */ asks: Gift[]; /** 谁现在被药水变了样子 */ spells: ReadonlyMap<number, GiftKind> }>(() => ({ list: [], asks: [], spells: new Map() }))

const timers = new Map<number, number>()
const setSpell = (seat: number, what?: GiftKind) => useGifts.setState((s) => { const m = new Map(s.spells); if (what) m.set(seat, what); else m.delete(seat); return { spells: m } })
/** 变样子，后来的盖掉前面的 */
function cast(seat: number, what: GiftKind) {
  window.clearTimeout(timers.get(seat))
  timers.set(seat, window.setTimeout(() => {
    setSpell(seat, what)
    timers.set(seat, window.setTimeout(() => setSpell(seat), SPELL_MS))
  }, GIFT_FLY))
}

export const dropAsk = (id: string) => useGifts.setState((s) => ({ asks: s.asks.filter((x) => x.id !== id) }))

/** 屏蔽道具：只管这台设备看不看得到，别人照样看得到。开的时候把正在演的也收掉 */
export function muteGifts(on: boolean) {
  settings().set('muteGifts', on)
  if (!on) return
  timers.forEach((x) => window.clearTimeout(x))
  timers.clear()
  useGifts.setState({ list: [], asks: [], spells: new Map() })
}

export function showGift(gift: Gift) {
  if (settings().muteGifts) return
  if (SPELLS.includes(gift.what)) cast(gift.to, gift.what)
  if (INVITES.includes(gift.what)) {
    // 一个人同时只有一个邀请：又发了一个、对方回应了，前面那个就拿掉，画着的气泡也收掉
    const old = (x: Gift) => x.from === gift.from && !x.met && INVITES.includes(x.what)
    useGifts.setState((s) => ({ list: s.list.filter((x) => !old(x)), asks: [...s.asks.filter((x) => x.from !== gift.from), ...(gift.met ? [] : [gift])] }))
    if (!gift.met) window.setTimeout(() => dropAsk(gift.id), INVITE_MS)
  }
  if (document.visibilityState !== 'visible' || useGifts.getState().list.length >= MAX_FLYING) return
  useGifts.setState((s) => ({ list: [...s.list, gift] }))
  window.setTimeout(() => useGifts.setState((s) => ({ list: s.list.filter((x) => x.id !== gift.id) })), giftMs(gift.what))
}
