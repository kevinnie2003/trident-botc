// 玩家笔记里的魔典存什么。只存在这台手机上（localStorage 的 RoomSeatNotes），按房间号存，进了别的房间就是新的一份，
// 每局开始游戏时清空（roleLock.ts 的 autoClearNotes）
import type { Reminder } from '../game/types'
import type { Side } from '../town/notesMode'

/** tags 是座位上的标记 */
export interface SeatNote { role?: string; icon?: string; team?: string; side?: Side; note?: string; tags?: Reminder[] }
/** bluffs 是恶魔伪装的角色名，最多三个 */
export interface Notes { seats: Record<number, SeatNote>; bluffs: string[] }

const KEY = 'RoomSeatNotes'
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** 读存下的笔记：不是这个房间的、读不懂的算没有。2026-12-31 以前存的没有标记和恶魔伪装，照样认 */
export function parseNotes(raw: string | null, code: string): Notes {
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    if (!isObj(v) || v.code !== code || !isObj(v.seats)) return { seats: {}, bluffs: [] }
    return { seats: v.seats as Notes['seats'], bluffs: Array.isArray(v.bluffs) ? v.bluffs.map(String).slice(0, 3) : [] }
  } catch { return { seats: {}, bluffs: [] } }
}
export const readNotes = (code: string) => { try { return parseNotes(localStorage.getItem(KEY), code) } catch { return parseNotes(null, code) } }
export function writeNotes(code: string, notes: Notes) {
  try { localStorage.setItem(KEY, JSON.stringify({ code, ...notes })) } catch { /* 存不了就算了 */ }
}

/** 改一个座位；什么都没写的去掉 */
export function withSeat(notes: Notes, seat: number, note: SeatNote | null): Notes {
  const seats = { ...notes.seats }
  if (note && (note.role || note.side || note.note || note.tags?.length)) seats[seat] = note
  else delete seats[seat]
  return { ...notes, seats }
}
export const isEmpty = (notes: Notes) => !Object.keys(notes.seats).length && !notes.bluffs.length
