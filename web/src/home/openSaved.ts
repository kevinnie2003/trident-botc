// 打开说书的存档：记成最近的一局，到魔典里接着带、看复盘。这台设备还没有的先从账号同步
import { archiveLoad, saveLastGame } from '../game/persistence'
import { resumeGame } from './launch'

export async function openSaved(id: string): Promise<boolean> {
  let data = await archiveLoad(id).catch(() => null)
  if (!data) {
    const { syncNow } = await import('../game/cloudSync')
    await syncNow().catch(() => {})
    data = await archiveLoad(id).catch(() => null)
  }
  if (!data) return false
  saveLastGame(data)
  resumeGame()
  return true
}
