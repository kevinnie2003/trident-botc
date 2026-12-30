// 遮挡魔典：手机、iPad 要给别人看或者放在桌上时，小镇上的角色和阵营全部盖住，只留公开的信息（顶栏、人数、提名投票）。
// 不存本机，刷新后是没遮挡的。放在 ui/ 里是因为通知条（Toasts.tsx）也要看它：遮挡着就不写私信的内容
import { create } from 'zustand'
import { clearUndo } from '../game/undo'

export const useCover = create(() => ({ on: false }))

export function toggleCover() {
  const on = !useCover.getState().on
  // 撤销条上可能写着角色名
  if (on) clearUndo()
  useCover.setState({ on })
}
