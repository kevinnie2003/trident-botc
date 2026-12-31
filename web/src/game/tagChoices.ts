// 选标签页列哪些标签：剧本里的标签对上场上的座位
import { isPseudoRole } from './roleNames'
import type { Character, Reminder } from './types'

/**
 * 全局标签照列；传奇角色的标签（playerId -2）只列已经加上的传奇角色的；
 * 角色的标签（playerId -1）场上谁拿着这个角色就给谁来一份（playerId 换成他的座位），没人拿着就不列；
 * 剧本自己写的传奇角色，标签读进来也是 -1，加上了这个传奇角色就照传奇角色的列；
 * loose：玩家的笔记里不知道谁是什么角色，没人拿着的也列，不写座位号；
 * 自定义时指定了座位的（playerId >= 0）列它自己，同一个角色在别的座位上也各来一份
 */
export function tagChoices(reminders: readonly Reminder[], seats: readonly Character[], fabled: readonly Character[], loose = false): Reminder[] {
  const added = new Set(fabled.map((c) => c.name))
  const holders = (name: string, except = -1) => seats.flatMap((c, seat) => (c.name === name && seat !== except ? [seat] : []))
  return reminders.flatMap((r) => {
    if (r.isGlobal) return [r]
    if (r.playerId === -2) return added.has(r.from) ? [r] : []
    if (r.playerId === -1) {
      const held = holders(r.from)
      if (loose && !held.length) return [{ ...r, playerId: -2 }]
      return held.length || !added.has(r.from) ? held.map((seat) => ({ ...r, playerId: seat })) : [{ ...r, playerId: -2 }]
    }
    if (r.playerId >= 0) return [r, ...holders(r.from, r.playerId).map((seat) => ({ ...r, playerId: seat }))]
    return []
  })
}

/** 每个角色的标记写什么（同样的只留一个），发给玩家在笔记里用。说书人自己加的、“善良”“邪恶”不算 */
export function tagTexts(reminders: readonly Reminder[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const r of reminders) {
    if (r.playerId >= 0 || isPseudoRole(r.from)) continue
    const list = (out[r.from] ??= [])
    if (list.length < 12 && !list.includes(r.effect)) list.push(r.effect)
  }
  return out
}
