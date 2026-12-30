// 暗流涌动每个角色怎么处理。正式版开局前由 AI 读剧本写出来，试玩局用写好的这份，省一次等待
import type { RolePlan, Script } from '../types'
import { guessPlan } from '../table'
import { readPlans } from '../ops'

const one = (line: string, more = {}) => ({ seats: 1, line, ...more })
const ROLES = [
  { role: '洗衣妇', note: '两名玩家里有一名是所示的镇民。间谍可能被当作镇民。' },
  { role: '图书管理员', note: '两名玩家里有一名是所示的外来者，没有外来者时得知“没有外来者”。酒鬼会显示为酒鬼。' },
  { role: '调查员', note: '两名玩家里有一名是所示的爪牙。陌客可能被当作爪牙。' },
  { role: '厨师', note: '算座位相邻的邪恶玩家有几对，首尾相接。' },
  { role: '共情者', note: '跳过已死亡的玩家，看左右最近的两名存活玩家。' },
  { role: '占卜师', first: { seats: 2, line: '选择两名玩家，得知其中有没有恶魔' }, other: { seats: 2, line: '选择两名玩家，得知其中有没有恶魔' }, note: '开局定一名善良玩家为干扰项，整局不变。' },
  { role: '送葬者', on: [], note: '当天没有人被处决时不会被唤醒。' },
  { role: '僧侣', other: one('选择一名玩家（不能是自己），保护他今晚不被恶魔杀死', { notSelf: true }), note: '' },
  { role: '守鸦人', dead: 'only', other: one('你在夜里死亡了。选择一名玩家，得知他的角色'), note: '只在自己夜里死亡时被唤醒。' },
  { role: '贞洁者', on: ['nominate'], note: '只看第一次被提名。间谍提名时可能被当作镇民。' },
  { role: '猎手', day: 'public', note: '点“发动能力”，选猎手和一名玩家。假装猎手的玩家也可以发动，不会有事发生。' },
  { role: '士兵', note: '醉酒或中毒时会被恶魔杀死。' },
  { role: '镇长', dead: 'no', on: ['dusk'], note: '夜里被恶魔攻击时，可能由另一名玩家代替死亡。' },
  { role: '管家', first: one('选择一名玩家（不能是自己）作为主人', { notSelf: true }), other: one('选择一名玩家（不能是自己）作为主人', { notSelf: true }), on: ['vote'], note: '主人没有投票时，管家的票不计。' },
  { role: '酒鬼', note: '拿到的是一张镇民牌，得到的信息可能是错的。' },
  { role: '陌客', dead: 'no', note: '对侦测角色可能显示为邪恶、爪牙或恶魔，由说书人每次决定。' },
  { role: '圣徒', dead: 'no', on: ['execute'], note: '醉酒或中毒时被处决不会输。' },
  { role: '投毒者', first: one('选择一名玩家，他今晚和明天白天中毒'), other: one('选择一名玩家，他今晚和明天白天中毒'), note: '中毒的玩家不会得知自己中毒，信息可能是错的。' },
  { role: '间谍', dead: 'no', note: '每晚得知所有玩家的角色和标记。对侦测角色可能显示为善良、镇民或外来者。' },
  { role: '红唇女郎', first: 'no', other: 'no', on: ['execute'], note: '恶魔死亡时存活玩家不少于 5 名，立即变成恶魔。' },
  { role: '男爵', note: '外来者多两名，镇民少两名。' },
  { role: '小恶魔', other: one('选择一名玩家，他死亡'), note: '选择自己时死亡，由一名存活的爪牙变成小恶魔。' },
]
export const troublePlans = (s: Script): RolePlan[] => readPlans({ roles: ROLES }, s, s.characters.map(guessPlan))
