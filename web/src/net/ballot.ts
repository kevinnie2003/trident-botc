// 几个人一起决定的（小怪宝由哪名玩家照看）：给他们同时发一个投票，互相看得到选了谁，说书人结束前可以改。
// 线下是几名爪牙一起睁眼比划，线上做不到；群聊用来商量，结果以投票为准（用户 2027-01-02 定的）。普通说书和 AI 说书共用
import { t } from '../i18n/core'

export interface BallotVote {
  seat: number
  /** 没投的三样都没有 */
  picks?: number[]
  roles?: string[]
  note?: string
  skipped?: boolean
}
export const hasVoted = (v: BallotVote) => !!v.picks || !!v.skipped
/** 选的先后不算，3号、5号 和 5号、3号 是同一票 */
export const choiceOf = (v: BallotVote): string => (v.skipped ? '-' : JSON.stringify([[...(v.picks ?? [])].sort((a, b) => a - b), [...(v.roles ?? [])].sort(), v.note ?? '']))

export interface Tally {
  /** 票数最多的选择，每种留一张做代表；不止一个就是平票 */
  top: BallotVote[]
  /** 它们各有几票 */
  count: number
  voted: number
  total: number
  /** 都投了，而且投的一样 */
  agreed: boolean
}
export function tally(votes: readonly BallotVote[]): Tally {
  const cast = votes.filter(hasVoted), groups = new Map<string, BallotVote[]>()
  for (const v of cast) { const k = choiceOf(v); groups.set(k, [...(groups.get(k) ?? []), v]) }
  const count = Math.max(0, ...[...groups.values()].map((g) => g.length))
  return { top: [...groups.values()].filter((g) => g.length === count).map((g) => g[0]), count, voted: cast.length, total: votes.length, agreed: votes.length > 0 && cast.length === votes.length && groups.size === 1 }
}

/** “5号”“5号、占卜师”“不发动” */
export const choiceText = (v: BallotVote): string => (v.skipped ? t('不发动') : [...(v.picks ?? []).map((p) => t('{n}号', { n: p + 1 })), ...(v.roles ?? []), ...(v.note ? [v.note] : [])].join(t('、')))
