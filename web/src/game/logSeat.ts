// 整局记录的筛选：只看提名、夜晚、消息，只看一个座位。座位从 0 数；记录里的座位号从 1 数，21 是说书人
import type { GameLogEntry } from './types'
import { sentInfo } from '../net/sentInfo'
import { isSkip, picksOf, rolePicksOf } from './picks'

/** 第几天、第几夜这类分段标题：筛选时照样留着，看得出是哪一晚 */
export const isPhaseHead = (e: GameLogEntry) => e.type >= 8 && e.type <= 11

/** 说书人让他选、发给他角色这类操作，不是说的话 */
export const isPrompt = (e: GameLogEntry) => e.type === 3 && e.messager === 21 && (/^(?:把角色发到了|Dealt characters to )/.test(String(e.message ?? '')) || sentInfo(e)?.info === false) // i18n-ignore 认记录里的文字
/** 玩家按说书人的要求选了人、选了角色、点了不发动、写了回复 */
export const isAnswer = (e: GameLogEntry) => e.type === 3 && e.messager > 0 && e.messager < 21
  && (isSkip(e) || picksOf(e).length > 0 || rolePicksOf(e).length > 0 || /^(?:发动能力：|Used ability: |这次不发动能力|Did not use ability)/.test(String(e.message ?? ''))) // i18n-ignore 同上

/**
 * noms：提名、投票、死亡；night：夜里谁选了谁、发了什么信息、放了什么标记、谁换了角色；msgs：来往的私信和发出的信息，白天发动的能力。
 * 私信和选择一多，昨天白天的提名就很难找（2026-12-29 用户提的）
 */
export type LogKind = 'noms' | 'night' | 'msgs'
export function logsOfKind(logs: GameLogEntry[], kind: LogKind): Set<number> {
  const keep = new Set<number>()
  let night = false
  logs.forEach((e, i) => {
    if (isPhaseHead(e)) { night = e.type === 9 || e.type === 11; keep.add(i); return }
    const said = e.type === 3 && !isPrompt(e) && !isAnswer(e)
    const hit = kind === 'noms' ? [4, 5, 6, 12].includes(e.type)
      : kind === 'msgs' ? said || (!night && isAnswer(e))
        : night && (e.type === 3 ? isAnswer(e) || !!sentInfo(e)?.info : e.type !== 2)
    if (hit) keep.add(i)
  })
  return dropEmptyHeads(logs, keep)
}

/** 和 seat 有关的记录在 logs 里的下标（分段标题都留着，空着的分段去掉） */
export function logsOfSeat(logs: GameLogEntry[], seat: number): Set<number> {
  const n = seat + 1
  const keep = new Set<number>()
  for (let i = 0; i < logs.length; i++) {
    const e = logs[i]
    const nums = e.playerNumbers ?? []
    let hit = false
    switch (e.type) {
      // 获得角色、被唤醒、移除和倒置标签：messager 是他
      case 0: case 2: case 14: case 15:
        hit = e.messager === n
        break
      // 加标签：加在他身上，或者是他的角色放的（记录里放的人的座位从 0 数）
      case 1:
        hit = e.messager === n || nums[0] === seat
        break
      // 发言：他说的，或者说书人发给他的
      case 3:
        hit = e.messager === n || sentInfo(e)?.seat === n
        break
      // 提名：他提名、被提名，或者他在紧接着的那次投票里举了手（不然只看得到投票，不知道投的是谁）
      case 4: {
        const vote = logs[i + 1]
        hit = nums.slice(0, 2).includes(n) || (vote?.type === 5 && (vote.playerNumbers ?? []).includes(n))
        break
      }
      // 投票：他投了票，或者紧挨着的那次提名和他有关
      case 5:
        hit = nums.includes(n) || (i > 0 && logs[i - 1].type === 4 && keep.has(i - 1))
        break
      // 死亡、复活、进入游戏
      case 6: case 7: case 12:
        hit = nums[0] === n
        break
    }
    if (hit || isPhaseHead(e)) keep.add(i)
  }
  return dropEmptyHeads(logs, keep)
}

/** 分段标题后面直到下一个标题都没有要显示的记录，就不显示这个标题 */
export function dropEmptyHeads(logs: GameLogEntry[], keep: Set<number>): Set<number> {
  const heads = [...keep].filter((i) => isPhaseHead(logs[i]))
  heads.forEach((h, k) => {
    const next = heads[k + 1] ?? logs.length
    let any = false
    for (const i of keep) if (i > h && i < next) { any = true; break }
    if (!any) keep.delete(h)
  })
  return keep
}
