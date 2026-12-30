// 旁观的人看到的魔典、夜晚顺序和记录，和普通房间里说书人发过来的一样（net/host.ts 的 liveStory），这里由中转照这一局现算
import { nightOrder, setInfoOrder } from '../game/nightOrder'
import { grimoireSnapshot } from '../net/grimoire'
import type { GrimoireInfo, LiveStory } from '../net/protocol'
import { saveOf } from './record'
import type { Game } from './types'

/** 夜里正在问谁，没有是 -666 */
function asked(g: Game): number {
  const w = g.phase === 'night' ? g.wait : null
  return w?.t === 'answer' ? w.asks.find((a) => !w.answers[a.seat])?.seat ?? -666 : w?.t === 'confirm' ? w.seat : -666
}

export function liveOf(g: Game): { grimoire: GrimoireInfo; story: LiveStory } {
  const s = saveOf(g, '')
  const first = g.phase === 'night' && g.n === 1
  setInfoOrder(g.script.infoOrder)
  const order = nightOrder(s.playersAssignedCharacters, s.playableCharacters, first)
  return {
    grimoire: grimoireSnapshot(s),
    story: {
      firstNight: first, awake: asked(g),
      night: order.night, idle: order.idle, unassigned: [...order.unassigned], alive: s.playersIsAlive,
      // 记录每次都是重放出来的，编号按第几条写，手机上才认得出是同一条
      logs: s.allLogs.map((e, i) => { const { audioURL, ...rest } = e; void audioURL; return { ...rest, id: String(i) } }),
    },
  }
}
