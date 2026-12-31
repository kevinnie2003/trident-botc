// 玩家笔记里的魔典（player/SeatNotes.tsx）用的就是说书人的四种摆法，靠这里告诉那些部件“现在是玩家的笔记”：
// 昵称从玩家页的房间拿，点座位打开笔记的面板（没有换角色页、死活、私信、提名），圆桌能转，座位上写像善良还是邪恶。
// 说书人的魔典里 on 一直是 false
import { create } from 'zustand'

export type Side = 'good' | 'evil' | 'unsure'

interface NotesMode {
  on: boolean
  names: readonly string[]
  sides: readonly (Side | undefined)[]
  /** 一句备注 */
  lines: readonly string[]
  /** 圆桌转了几个座位（可以是小数）：0 是 1号在正上方 */
  turn: number
  open: (seat: number) => void
}

export const notesOff: NotesMode = { on: false, names: [], sides: [], lines: [], turn: 0, open: () => {} }
export const useNotesMode = create<NotesMode>(() => notesOff)
export const notesMode = () => useNotesMode.getState()
