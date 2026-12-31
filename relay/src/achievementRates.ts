// 每个成就有多少玩家达成了、每件装扮有多少玩家解锁了（GET /me/achievement-rates）：把所有有战绩的账号按现在的规则算一遍，只存合计，六小时算一次（每次要问遍所有账号）。
// 只有人数，不说是谁；隐藏了战绩的人也算在里面
import type { AchievementRates } from '../../web/src/net/protocol'
import type { Env } from './index'

const KEEP_MS = 6 * 60 * 60 * 1000
/** 最多算多少个账号：一次调用能叫的 Durable Object 有上限，人再多取这些已经够准 */
const MAX_USERS = 500
const META = 'achievementRates'

export async function achievementRates(env: Env, tz: number | null, now = Date.now()): Promise<AchievementRates> {
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'))
  const kept = (await accounts.getMeta(META)) as (AchievementRates & { at: number }) | undefined
  // 以前存的没有装扮，重算一次
  if (kept?.looks && now - kept.at < KEEP_MS) return { players: kept.players, done: kept.done, looks: kept.looks }
  const out = { players: 0, done: {} as Record<string, number[]>, looks: {} as Record<string, number> }
  const lists = await Promise.all((await accounts.allUsers()).slice(0, MAX_USERS).map((u) =>
    env.USERDATA.get(env.USERDATA.idFromName(u.id)).achievementLevels(tz).catch(() => null)))
  for (const one of lists) {
    if (!one) continue
    out.players++
    for (const key of one.looks) out.looks[key] = (out.looks[key] ?? 0) + 1
    for (const [id, level] of Object.entries(one.levels)) {
      const n = (out.done[id] ??= [])
      for (let i = 0; i < level; i++) n[i] = (n[i] ?? 0) + 1
    }
  }
  await accounts.setMeta(META, { ...out, at: now })
  return out
}
